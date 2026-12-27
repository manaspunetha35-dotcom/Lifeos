import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  FileAudio,
  Info,
  Plus,
  Square,
  Trash2,
  Upload,
  Volume2,
  Zap,
} from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import {
  CLASSIC_SOUNDS,
  deleteCustomAlarmSound,
  formatAudioSize,
  listCustomAlarmSounds,
  LOUD_SOUNDS,
  saveCustomAlarmSound,
  startAlarmPlayback,
  type ActiveAlarmController,
  type CustomAlarmSound,
} from '../lib/alarmAudioStore';

interface RingingState {
  alarmId: string;
  title: string;
  soundLabel: string;
  snoozeMinutes: number;
  boost: boolean;
  usedFallback: boolean;
}

export const AlarmsView: React.FC = () => {
  const { alarms, addRecord, updateRecord, deleteRecord, showToast } = useLifeOS();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Study');
  const [time, setTime] = useState('07:00');
  const [sound, setSound] = useState<string>(LOUD_SOUNDS[0]);
  const [volume, setVolume] = useState(1.0);
  const [loudBoost, setLoudBoost] = useState(true);
  const [snoozeMinutes, setSnoozeMinutes] = useState(10);
  const [permStatus, setPermStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const [customSounds, setCustomSounds] = useState<CustomAlarmSound[]>([]);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [ringing, setRinging] = useState<RingingState | null>(null);

  const activeAlarmRef = useRef<ActiveAlarmController | null>(null);
  const previewCtrlRef = useRef<ActiveAlarmController | null>(null);
  const snoozeTimersRef = useRef<number[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshCustomSounds = async () => {
    const list = await listCustomAlarmSounds();
    setCustomSounds(list);
  };

  useEffect(() => {
    void refreshCustomSounds();
    return () => {
      activeAlarmRef.current?.stop();
      previewCtrlRef.current?.stop();
      snoozeTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const stopPreview = () => {
    previewCtrlRef.current?.stop();
    previewCtrlRef.current = null;
    setPreviewingId(null);
  };

  const stopRinging = () => {
    activeAlarmRef.current?.stop();
    activeAlarmRef.current = null;
    setRinging(null);
  };

  const triggerAlarm = async (alarm: {
    id: string;
    title: string;
    sound?: string;
    volume?: number;
    snoozeMinutes?: number;
    notes?: string;
  }) => {
    stopPreview();
    stopRinging();
    const isBoost = alarm.notes?.includes('[MAX_BOOST]') ?? true;
    const chosenSound = alarm.sound || LOUD_SOUNDS[0];
    const ctrl = await startAlarmPlayback({
      sound: chosenSound,
      volume: alarm.volume ?? 1.0,
      boost: isBoost,
      loop: true,
    });
    activeAlarmRef.current = ctrl;
    setRinging({
      alarmId: alarm.id,
      title: alarm.title,
      soundLabel: ctrl.label,
      snoozeMinutes: alarm.snoozeMinutes ?? 10,
      boost: isBoost,
      usedFallback: ctrl.usedFallback,
    });
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('LifeOS LOUD Alarm', { body: alarm.title, requireInteraction: true });
    }
  };

  const requestPermission = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Browser notifications are not supported in this browser.', 'error');
      return;
    }
    const result = await Notification.requestPermission();
    setPermStatus(result);
    showToast(`Notification permission: ${result}`, result === 'granted' ? 'success' : 'info');
  };

  // In-app clock watcher for active alarms (checks every 5 seconds for crisp triggering)
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const stamp = `${now.toISOString().slice(0, 10)} ${hhmm}`;
      for (const a of alarms) {
        if (a.enabled && a.time === hhmm && a.lastFiredAt !== stamp) {
          void updateRecord('alarms', a.id, { lastFiredAt: stamp });
          void triggerAlarm(a);
        }
      }
    }, 5000);
    return () => clearInterval(id);
  }, [alarms, updateRecord]);

  const handleUploadSound = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAudio(true);
    try {
      const saved = await saveCustomAlarmSound(file);
      await refreshCustomSounds();
      setSound(`custom:${saved.id}`);
      showToast(`Added "${saved.name}" from device storage and selected it!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save audio file.', 'error');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleDeleteCustomSound = async (item: CustomAlarmSound) => {
    stopPreview();
    await deleteCustomAlarmSound(item.id);
    if (sound === `custom:${item.id}`) setSound(LOUD_SOUNDS[0]);
    await refreshCustomSounds();
    showToast(`Removed "${item.name}" from device storage.`, 'info');
  };

  const handleTogglePreview = async (soundKey: string, previewKey: string) => {
    if (previewingId === previewKey) {
      stopPreview();
      return;
    }
    stopPreview();
    stopRinging();
    try {
      const ctrl = await startAlarmPlayback({
        sound: soundKey,
        volume,
        boost: loudBoost,
        loop: true,
      });
      previewCtrlRef.current = ctrl;
      setPreviewingId(previewKey);
      if (ctrl.usedFallback) {
        showToast('Custom sound not found on this device — previewing Extreme Siren instead.', 'info');
      }
    } catch {
      showToast('Unable to play audio preview. Interact with the page and try again.', 'error');
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await addRecord('alarms', {
        title: title.trim().slice(0, 140),
        category,
        time,
        enabled: true,
        sound: sound.slice(0, 60),
        volume: Math.max(0.1, Math.min(1, volume)),
        snoozeMinutes,
        notes: loudBoost ? '[MAX_BOOST]' : '[STANDARD]',
      });
      setTitle('');
      showToast(loudBoost ? 'Very loud alarm saved with 2.5× boost!' : 'Smart alarm saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create alarm.', 'error');
    }
  };

  const resolveSoundLabel = (soundKey?: string) => {
    if (!soundKey) return LOUD_SOUNDS[0];
    if (soundKey.startsWith('custom:')) {
      const id = soundKey.slice('custom:'.length);
      const found = customSounds.find((c) => c.id === id);
      return found ? `Device: ${found.name}` : 'Device sound (missing locally)';
    }
    return soundKey;
  };

  const handleSnooze = () => {
    if (!ringing) return;
    const saved = alarms.find((a) => a.id === ringing.alarmId);
    const mins = ringing.snoozeMinutes;
    stopRinging();
    showToast(`Snoozed for ${mins} minute(s). Alarm will ring again automatically.`, 'info');
    const timerId = window.setTimeout(() => {
      void triggerAlarm(
        saved ?? {
          id: ringing.alarmId,
          title: ringing.title,
          snoozeMinutes: mins,
          volume: 1,
          sound: LOUD_SOUNDS[0],
          notes: ringing.boost ? '[MAX_BOOST]' : '[STANDARD]',
        }
      );
    }, mins * 60 * 1000);
    snoozeTimersRef.current.push(timerId);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Loud Alarms & Device Sounds</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Add your own loud MP3/WAV/M4A ringtones from device storage with 2.5× Web Audio loudness boost and looping sirens.
          </p>
        </div>
        <button
          type="button"
          onClick={requestPermission}
          className="rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3.5 py-2 text-xs font-medium text-cyan-200"
        >
          Notifications: {permStatus}
        </button>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-sky-500/25 bg-sky-500/10 p-3.5 text-xs text-sky-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
        <p>
          <strong>Device storage & browser note:</strong> Custom audio files (up to 20 MB) are saved privately
          on <em>this device</em> for instant, full-length looping playback. Keep LifeOS open and raise your
          device&apos;s media volume to maximum for best loudness. Full lock-screen / killed-app alarm ringing
          requires a future native Android app.
        </p>
      </div>

      {/* ACTIVE RINGING BANNER */}
      {ringing && (
        <div className="glass-elevated flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-rose-400 bg-rose-500/15 p-5 shadow-[0_0_40px_rgba(244,63,94,0.35)]">
          <div className="flex items-center gap-3">
            <Bell className="h-7 w-7 animate-bounce text-rose-300" />
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-200">
                ALARM RINGING · {ringing.boost ? 'MAX LOUD 2.5× BOOST' : 'STANDARD'}
              </p>
              <p className="font-display text-xl font-bold text-white">{ringing.title}</p>
              <p className="text-xs text-rose-100/90">{ringing.soundLabel}</p>
              {ringing.usedFallback && (
                <p className="text-[11px] text-amber-200">
                  Fallback siren active because the custom sound file was unavailable or blocked by autoplay.
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSnooze}
              className="rounded-xl border border-white/25 bg-slate-900/70 px-4 py-2 text-xs font-semibold text-white"
            >
              Snooze {ringing.snoozeMinutes}m
            </button>
            <button
              type="button"
              onClick={stopRinging}
              className="rounded-xl bg-rose-500 px-5 py-2 text-xs font-bold text-white shadow-lg hover:bg-rose-400"
            >
              STOP / DISMISS
            </button>
          </div>
        </div>
      )}

      {/* CREATE ALARM FORM */}
      <form onSubmit={handleAdd} className="glass-elevated rounded-2xl p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Alarm title (e.g. Wake Up Loud!)"
            className="glass-input rounded-xl px-3.5 py-2.5 text-sm sm:col-span-2"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="glass-input rounded-xl px-3 py-2.5 text-sm"
          >
            {['Wake Up', 'Study', 'Task', 'Workout', 'Habit', 'Routine', 'Break', 'Custom'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="glass-input rounded-xl px-3 py-2.5 text-sm tabular-nums"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              value={sound}
              onChange={(e) => setSound(e.target.value)}
              className="glass-input rounded-xl px-3 py-2 text-xs"
            >
              <optgroup label="Very Loud Built-In Alarms">
                {LOUD_SOUNDS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </optgroup>
              {customSounds.length > 0 && (
                <optgroup label="Your Device Sounds">
                  {customSounds.map((c) => (
                    <option key={c.id} value={`custom:${c.id}`}>
                      {c.name} ({formatAudioSize(c.size)})
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Classic Chimes">
                {CLASSIC_SOUNDS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </optgroup>
            </select>

            <button
              type="button"
              onClick={() => void handleTogglePreview(sound, 'composer')}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                previewingId === 'composer'
                  ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                  : 'border-[var(--border-hairline)] hover:text-cyan-300'
              }`}
            >
              {previewingId === 'composer' ? (
                <>
                  <Square className="h-3.5 w-3.5" /> Stop Test
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" /> Test Loud
                </>
              )}
            </button>

            <label className="flex items-center gap-1.5 text-[var(--text-muted)]">
              Vol {Math.round(volume * 100)}%
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
              />
            </label>

            <button
              type="button"
              onClick={() => setLoudBoost((b) => !b)}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                loudBoost
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-white/15 bg-slate-900/40 text-[var(--text-muted)]'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              {loudBoost ? 'MAX Boost 2.5× ON' : 'Boost Off'}
            </button>

            <select
              value={snoozeMinutes}
              onChange={(e) => setSnoozeMinutes(Number(e.target.value))}
              className="glass-input rounded-xl px-2.5 py-2 text-xs"
            >
              {[5, 10, 15, 20].map((m) => (
                <option key={m} value={m}>Snooze {m}m</option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Add Alarm
          </button>
        </div>
      </form>

      {/* DEVICE STORAGE CUSTOM AUDIO LIBRARY */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FileAudio className="h-4 w-4 text-cyan-400" />
              <h2 className="font-display text-base font-semibold">Your Device Audio Library</h2>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Upload any ringtone, siren, or song from your phone/PC storage (MP3, WAV, OGG, M4A, AAC, FLAC, up to 20 MB).
            </p>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm"
              onChange={handleUploadSound}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAudio}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {uploadingAudio ? 'Saving...' : 'Add Sound from Device Storage'}
            </button>
          </div>
        </div>

        {customSounds.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-slate-950/30 p-5 text-center text-xs text-[var(--text-muted)]">
            No custom device sounds added yet. Click <strong>Add Sound from Device Storage</strong> above to pick your own loud ringtone or alarm audio.
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {customSounds.map((item) => {
              const soundKey = `custom:${item.id}`;
              const isSelected = sound === soundKey;
              const isPreviewing = previewingId === item.id;
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                    isSelected
                      ? 'border-cyan-400/60 bg-cyan-500/10'
                      : 'border-[var(--border-hairline)] bg-slate-950/35'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-100">{item.name}</p>
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">
                      {formatAudioSize(item.size)} · Local device
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleTogglePreview(soundKey, item.id)}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-medium ${
                        isPreviewing
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-white/15 text-cyan-200 hover:bg-white/5'
                      }`}
                    >
                      {isPreviewing ? 'Stop' : 'Play'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSound(soundKey)}
                      className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${
                        isSelected
                          ? 'bg-cyan-500 text-slate-950'
                          : 'border border-cyan-400/35 text-cyan-200'
                      }`}
                    >
                      {isSelected ? 'Selected' : 'Use'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCustomSound(item)}
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
                      title="Remove from device storage"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SAVED ALARMS LIST */}
      {alarms.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center">
          <BellOff className="mx-auto mb-2 h-7 w-7 text-cyan-400/60" />
          <p className="text-sm font-medium">No smart alarms configured</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {alarms.map((a) => {
            const isBoosted = a.notes?.includes('[MAX_BOOST]') ?? false;
            return (
              <div key={a.id} className="glass-panel flex items-center justify-between gap-3 rounded-2xl p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-mono text-xl font-semibold text-cyan-300 tabular-nums">{a.time}</p>
                    {isBoosted && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-200">
                        <Zap className="h-2.5 w-2.5" /> 2.5× LOUD
                      </span>
                    )}
                  </div>
                  <p className="truncate text-sm font-medium">{a.title}</p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {a.category} · {resolveSoundLabel(a.sound)} · {Math.round((a.volume ?? 1) * 100)}%
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void triggerAlarm(a)}
                    className="rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] text-cyan-200 hover:bg-cyan-500/20"
                    title="Ring now to test"
                  >
                    Ring
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateRecord('alarms', a.id, { enabled: !a.enabled })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      a.enabled
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                        : 'bg-slate-800/60 text-[var(--text-muted)] border border-[var(--border-hairline)]'
                    }`}
                  >
                    {a.enabled ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteRecord('alarms', a.id)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
