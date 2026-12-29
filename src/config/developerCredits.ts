export interface DeveloperSocialLink {
  id: 'github' | 'linkedin' | 'x' | 'website' | 'email';
  label: string;
  /** Leave empty until a real verified URL is added. Empty links are hidden cleanly. */
  url: string;
}

export interface DeveloperCreditEntry {
  id: string;
  name: string;
  role: string;
}

export interface DevelopmentMilestone {
  version: string;
  title: string;
  description: string;
}

/**
 * Editable developer credits displayed during Scene 4 of the cinematic intro.
 * Add only genuine contributors here as the project grows.
 */
export const DEVELOPER_CREDITS: DeveloperCreditEntry[] = [
  {
    id: 'founder',
    name: 'MANAS PUNETHA',
    role: 'Founder & Developer of LifeOS',
  },
];

/**
 * Editable developer profile rendered in the "ABOUT THE DEVELOPER" section
 * inside the existing About LifeOS page.
 */
export const DEVELOPER_PROFILE = {
  name: 'Manas Punetha',
  initials: 'MP',
  role: 'Founder & Developer of LifeOS',
  /** Verified developer photo stored in /public/assets/aistudio/image_6cfa1f7a.png. */
  photoUrl: '/assets/aistudio/image_6cfa1f7a.png',
  contactEmail: 'punethamanas23@gmail.com',
  biography:
    'An aspiring technology creator passionate about artificial intelligence, software development, futuristic interfaces and building innovative digital products.',
  vision:
    'Building technology that makes everyday life smarter, simpler and more organized.',
  inspiration:
    'Modern productivity often gets split across separate apps for tasks, notes, routines, study plans, wellness, and finances. LifeOS was created to bring those everyday workflows together into one cohesive, intelligent personal operating system designed around clarity, privacy, and practical daily progress.',
  /** Add only real, verified profile links. Empty URLs are omitted from public rendering. */
  socialLinks: [
    { id: 'github', label: 'GitHub', url: '' },
    { id: 'linkedin', label: 'LinkedIn', url: '' },
    { id: 'x', label: 'X / Twitter', url: '' },
    { id: 'website', label: 'Website', url: '' },
    { id: 'email', label: 'Email', url: 'mailto:punethamanas23@gmail.com' },
  ] as DeveloperSocialLink[],
};

/**
 * Verified project milestones present in this LifeOS codebase.
 * No speculative or fabricated dates are listed.
 */
export const DEVELOPMENT_TIMELINE: DevelopmentMilestone[] = [
  {
    version: 'v1.0',
    title: 'Core Personal OS Foundation',
    description:
      'Built the glassmorphic workspace with Firebase Authentication, owner-isolated Cloud Firestore persistence, Tasks, Routine, Habits, Goals, Study OS, Notes, Calendar, and Analytics.',
  },
  {
    version: 'v2.0',
    title: 'Expanded Life Ecosystem & Safety',
    description:
      'Added Daily Journal, Fitness OS, Nutrition, Alarms with custom audio support, Screen & Gaming, Personal Care, Workspaces, Finance OS, Knowledge OS, multilingual support, and youth safety safeguards.',
  },
  {
    version: 'v3.0',
    title: 'External Integrations & OAuth Security',
    description:
      'Implemented live connections for Google Calendar, Gmail, Google Drive, GitHub, Slack, and Discord with in-memory Google tokens, server-side encrypted third-party tokens, and approval-gated actions.',
  },
  {
    version: 'v3.1',
    title: 'LifeOS Intelligence Engine',
    description:
      'Unified AI capabilities into a central intelligence dashboard with smart daily/weekly planning, deterministic tracking across all 17 modules, live recommendations, and Daily/Weekly/Monthly PDF reports.',
  },
];

// --- Persistent Intro Preferences ---

export const STARTUP_INTRO_KEYS = {
  enabled: 'lifeos_startup_intro_enabled_v1',
  seen: 'lifeos_startup_intro_seen_v1',
  audio: 'lifeos_startup_intro_audio_v1',
} as const;

export function getStartupIntroEnabled(): boolean {
  try {
    const val = window.localStorage.getItem(STARTUP_INTRO_KEYS.enabled);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setStartupIntroEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STARTUP_INTRO_KEYS.enabled, String(enabled));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStartupAudioEnabled(): boolean {
  try {
    const val = window.localStorage.getItem(STARTUP_INTRO_KEYS.audio);
    return val === null ? false : val === 'true';
  } catch {
    return false;
  }
}

export function setStartupAudioEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STARTUP_INTRO_KEYS.audio, String(enabled));
  } catch {
    // Ignore storage quota errors
  }
}

export function hasSeenStartupIntro(): boolean {
  try {
    return window.localStorage.getItem(STARTUP_INTRO_KEYS.seen) === 'true';
  } catch {
    return false;
  }
}

export function markStartupIntroSeen(): void {
  try {
    window.localStorage.setItem(STARTUP_INTRO_KEYS.seen, 'true');
  } catch {
    // Ignore storage quota errors
  }
}

export function resetStartupIntroSeen(): void {
  try {
    window.localStorage.removeItem(STARTUP_INTRO_KEYS.seen);
  } catch {
    // Ignore storage quota errors
  }
}
