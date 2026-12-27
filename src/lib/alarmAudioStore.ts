export interface CustomAlarmSound {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  addedAt: string;
  blob: Blob;
}

const DB_NAME = 'lifeos_alarm_audio_v1';
const STORE_NAME = 'sounds';
const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB per audio file
const ALLOWED_EXT_RE = /\.(mp3|wav|ogg|m4a|aac|flac|webm|opus)$/i;

export const LOUD_SOUNDS = [
  'Extreme Siren (Loud)',
  'Heavy Horn Alert (Loud)',
  'Rapid Pulse Alarm (Loud)',
] as const;

export const CLASSIC_SOUNDS = [
  'Aurora Chime',
  'Pulse Beacon',
  'Soft Bell',
  'Digital Rise',
] as const;

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Device audio storage (IndexedDB) is not supported in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open device audio storage.'));
  });
}

export async function saveCustomAlarmSound(file: File): Promise<CustomAlarmSound> {
  const isAudioType = file.type.startsWith('audio/') || ALLOWED_EXT_RE.test(file.name);
  if (!isAudioType) {
    throw new Error('Please choose a valid audio file (MP3, WAV, OGG, M4A, AAC, FLAC, or WebM).');
  }
  if (file.size <= 0) {
    throw new Error('Selected audio file is empty.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('Audio file must be 20 MB or smaller.');
  }

  // Keep ID compact so `custom:<id>` stays well under Firestore's 60-char sound field limit
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const record: CustomAlarmSound = {
    id,
    name: file.name.replace(/\.[^/.]+$/, '').slice(0, 60) || 'Custom Sound',
    mimeType: file.type || 'audio/mpeg',
    size: file.size,
    addedAt: new Date().toISOString(),
    blob: file,
  };

  const db = await openAudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save audio file to device storage.'));
  });
  db.close();
  return record;
}

export async function listCustomAlarmSounds(): Promise<CustomAlarmSound[]> {
  try {
    const db = await openAudioDb();
    const list = await new Promise<CustomAlarmSound[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as CustomAlarmSound[]) || []);
      req.onerror = () => reject(req.error || new Error('Failed to read saved sounds.'));
    });
    db.close();
    return list.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  } catch {
    return [];
  }
}

export async function getCustomAlarmSound(id: string): Promise<CustomAlarmSound | null> {
  try {
    const db = await openAudioDb();
    const item = await new Promise<CustomAlarmSound | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as CustomAlarmSound) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return item;
  } catch {
    return null;
  }
}

export async function deleteCustomAlarmSound(id: string): Promise<void> {
  const db = await openAudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete sound.'));
  });
  db.close();
}

export interface ActiveAlarmController {
  stop: () => void;
  usedFallback: boolean;
  label: string;
}

function createBoostedChain(ctx: AudioContext, volume: number, boost: boolean): GainNode {
  const safeVol = Math.max(0.05, Math.min(1, volume));
  // Up to 2.5x loudness gain when Max Loud Boost is enabled
  const targetGain = boost ? safeVol * 2.5 : safeVol;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(targetGain, ctx.currentTime);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-12, ctx.currentTime);
  compressor.knee.setValueAtTime(10, ctx.currentTime);
  compressor.ratio.setValueAtTime(8, ctx.currentTime);
  compressor.attack.setValueAtTime(0.003, ctx.currentTime);
  compressor.release.setValueAtTime(0.15, ctx.currentTime);

  gain.connect(compressor);
  compressor.connect(ctx.destination);
  return gain;
}

function startBuiltInLoop(soundName: string, volume: number, boost: boolean): () => void {
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  const dest = createBoostedChain(ctx, volume, boost);

  let stopped = false;
  let timer: number | null = null;
  let activeOscs: OscillatorNode[] = [];

  const clearOscs = () => {
    for (const o of activeOscs) {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // already stopped
      }
    }
    activeOscs = [];
  };

  const triggerBurst = () => {
    if (stopped) return;
    const now = ctx.currentTime;

    if (soundName === 'Extreme Siren (Loud)') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'square';
      osc1.frequency.setValueAtTime(620, now);
      osc1.frequency.linearRampToValueAtTime(1480, now + 0.45);
      osc1.frequency.linearRampToValueAtTime(620, now + 0.9);
      osc2.frequency.setValueAtTime(310, now);
      osc2.frequency.linearRampToValueAtTime(740, now + 0.45);
      osc2.frequency.linearRampToValueAtTime(310, now + 0.9);
      const localGain = ctx.createGain();
      localGain.gain.setValueAtTime(0.55, now);
      osc1.connect(localGain);
      osc2.connect(localGain);
      localGain.connect(dest);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.92);
      osc2.stop(now + 0.92);
      activeOscs.push(osc1, osc2);
      return;
    }

    if (soundName === 'Heavy Horn Alert (Loud)') {
      for (const freq of [220, 277, 330, 440]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.01, now);
        env.gain.linearRampToValueAtTime(0.32, now + 0.04);
        env.gain.setValueAtTime(0.32, now + 0.55);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
        osc.connect(env);
        env.connect(dest);
        osc.start(now);
        osc.stop(now + 0.75);
        activeOscs.push(osc);
      }
      return;
    }

    if (soundName === 'Rapid Pulse Alarm (Loud)') {
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.2;
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(i % 2 === 0 ? 1180 : 940, t);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.45, t);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(env);
        env.connect(dest);
        osc.start(t);
        osc.stop(t + 0.15);
        activeOscs.push(osc);
      }
      return;
    }

    // Classic chimes (looping gently unless boosted)
    const osc = ctx.createOscillator();
    osc.type = soundName === 'Pulse Beacon' ? 'triangle' : 'sine';
    const baseFreq = soundName === 'Soft Bell' ? 528 : soundName === 'Digital Rise' ? 440 : 660;
    osc.frequency.setValueAtTime(baseFreq, now);
    if (soundName === 'Digital Rise') {
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.65);
    }
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.45, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + 0.9);
    activeOscs.push(osc);
  };

  const intervalMs = soundName === 'Rapid Pulse Alarm (Loud)' ? 900 : 1000;
  triggerBurst();
  timer = window.setInterval(() => {
    clearOscs();
    triggerBurst();
  }, intervalMs);

  return () => {
    stopped = true;
    if (timer !== null) window.clearInterval(timer);
    clearOscs();
    void ctx.close().catch(() => {});
  };
}

export async function startAlarmPlayback(options: {
  sound: string;
  volume: number;
  boost: boolean;
  loop?: boolean;
}): Promise<ActiveAlarmController> {
  const { sound, volume, boost, loop = true } = options;

  let vibTimer: number | null = null;
  if (loop && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    const pulse = () => {
      try {
        navigator.vibrate([500, 200, 500, 200, 800]);
      } catch {
        // unsupported
      }
    };
    pulse();
    vibTimer = window.setInterval(pulse, 2600);
  }

  const stopVibration = () => {
    if (vibTimer !== null) window.clearInterval(vibTimer);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
  };

  // Custom device audio from IndexedDB
  if (sound.startsWith('custom:')) {
    const id = sound.slice('custom:'.length);
    const saved = await getCustomAlarmSound(id);
    if (saved) {
      const objectUrl = URL.createObjectURL(saved.blob);
      const audio = new Audio(objectUrl);
      audio.loop = loop;
      audio.crossOrigin = 'anonymous';

      let ctx: AudioContext | null = null;
      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaElementSource(audio);
        const dest = createBoostedChain(ctx, volume, boost);
        source.connect(dest);
        audio.volume = 1; // let GainNode control loudness including >100% boost!
      } catch {
        audio.volume = Math.max(0.05, Math.min(1, volume));
      }

      try {
        await audio.play();
      } catch {
        // If browser blocked autoplay, fall back to built-in siren note
        URL.revokeObjectURL(objectUrl);
        if (ctx) void ctx.close().catch(() => {});
        const stopFallback = startBuiltInLoop('Extreme Siren (Loud)', volume, boost);
        return {
          usedFallback: true,
          label: `${saved.name} (autoplay fallback siren)`,
          stop: () => {
            stopVibration();
            stopFallback();
          },
        };
      }

      return {
        usedFallback: false,
        label: saved.name,
        stop: () => {
          stopVibration();
          audio.pause();
          audio.src = '';
          URL.revokeObjectURL(objectUrl);
          if (ctx) void ctx.close().catch(() => {});
        },
      };
    }

    // Custom file missing on this device → honestly fall back to Extreme Siren (Loud)
    const stopFallback = startBuiltInLoop('Extreme Siren (Loud)', volume, true);
    return {
      usedFallback: true,
      label: 'Extreme Siren (Fallback — custom sound not found on this device)',
      stop: () => {
        stopVibration();
        stopFallback();
      },
    };
  }

  const stopSynth = startBuiltInLoop(sound || 'Extreme Siren (Loud)', volume, boost);
  return {
    usedFallback: false,
    label: sound || 'Extreme Siren (Loud)',
    stop: () => {
      stopVibration();
      stopSynth();
    },
  };
}

export function formatAudioSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
