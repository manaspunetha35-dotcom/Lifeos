import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LifeOSProvider, useLifeOS } from './context/LifeOSContext';
import { WelcomeScreen } from './components/WelcomeScreen';
import { OnboardingFlow } from './components/OnboardingFlow';
import { AppShell } from './components/AppShell';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AppLockGate } from './components/AppLockGate';
import { GlobalSearchOverlay } from './components/GlobalSearchOverlay';
import { applyAppearanceToDocument } from './lib/themePreferences';
import { getAppLockConfig } from './lib/appLock';
import { DashboardView } from './modules/DashboardView';
import { TasksView } from './modules/TasksView';
import { RoutineView } from './modules/RoutineView';
import { StudyView } from './modules/StudyView';
import { HabitsView } from './modules/HabitsView';
import { GoalsView } from './modules/GoalsView';
import { NotesView } from './modules/NotesView';
import { CalendarView } from './modules/CalendarView';
import { AnalyticsView } from './modules/AnalyticsView';
import { SettingsView } from './modules/SettingsView';
import { JournalView } from './modules/JournalView';
import { FitnessView } from './modules/FitnessView';
import { NutritionView } from './modules/NutritionView';
import { AlarmsView } from './modules/AlarmsView';
import { GamingView } from './modules/GamingView';
import { PersonalCareView } from './modules/PersonalCareView';
import { FinanceView } from './modules/FinanceView';
import { KnowledgeView } from './modules/KnowledgeView';
import { ProfessionalHubView } from './modules/ProfessionalHubView';
import { ReportsCreditsView } from './modules/ReportsCreditsView';
import { AboutIntegrationsView } from './modules/AboutIntegrationsView';
import { IntelligenceView } from './modules/IntelligenceView';
import { FocusModeView } from './modules/FocusModeView';
import { RecycleBinView } from './modules/RecycleBinView';
import { CinematicIntro } from './components/CinematicIntro';
import {
  getStartupIntroEnabled,
  hasSeenStartupIntro,
  markStartupIntroSeen,
} from './config/developerCredits';
import type { NavSection } from './types/lifeos';
import { isFirebaseConfigured } from './lib/firebase';

function LifeOSAppContent() {
  const { user, authReady, dataLoading, profile, toast } = useLifeOS();
  const [section, setSection] = useState<NavSection>('dashboard');
  const [quickOpen, setQuickOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [locked, setLocked] = useState(false);
  const [introOpen, setIntroOpen] = useState<boolean>(() => {
    try {
      return getStartupIntroEnabled() && !hasSeenStartupIntro();
    } catch {
      return false;
    }
  });

  useEffect(() => {
    applyAppearanceToDocument();
  }, []);

  useEffect(() => {
    if (user?.uid && getAppLockConfig(user.uid)?.enabled) {
      setLocked(true);
    } else {
      setLocked(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleCompleteIntro = () => {
    markStartupIntroSeen();
    setIntroOpen(false);
  };

  const handleReplayIntro = () => {
    setIntroOpen(true);
  };

  if (!isFirebaseConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#030712] p-6 text-slate-100">
        <div className="glass-elevated max-w-md rounded-2xl p-8 text-center">
          <h1 className="font-display text-xl font-semibold">Firebase setup required</h1>
          <p className="mt-2 text-sm text-slate-400">
            Configure Firebase Authentication and Cloud Firestore credentials before launching LifeOS.
          </p>
        </div>
      </div>
    );
  }

  if (!authReady || (user && dataLoading)) {
    return (
      <>
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#030712] text-slate-300">
          <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
          <p className="font-display text-sm tracking-wide">Initializing LifeOS...</p>
        </div>
        {introOpen && <CinematicIntro onComplete={handleCompleteIntro} />}
      </>
    );
  }

  if (!user) {
    return (
      <>
        <WelcomeScreen />
        {introOpen && <CinematicIntro onComplete={handleCompleteIntro} />}
      </>
    );
  }

  if (!profile || !profile.onboardingCompleted) {
    return (
      <>
        <OnboardingFlow />
        {introOpen && <CinematicIntro onComplete={handleCompleteIntro} />}
      </>
    );
  }

  return (
    <>
      <AppShell
        active={section}
        onSelect={setSection}
        onOpenQuickCapture={() => setQuickOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onLockNow={() => setLocked(true)}
        appLockEnabled={Boolean(user?.uid && getAppLockConfig(user.uid)?.enabled)}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
      >
        {section === 'dashboard' && (
          <DashboardView
            onNavigate={setSection}
            onOpenQuickCapture={() => setQuickOpen(true)}
            onOpenSearch={() => setSearchOpen(true)}
          />
        )}
        {section === 'shaurya' && <IntelligenceView />}
        {section === 'tasks' && <TasksView globalSearch={globalSearch} />}
        {section === 'routine' && <RoutineView />}
        {section === 'study' && <StudyView />}
        {section === 'habits' && <HabitsView />}
        {section === 'goals' && <GoalsView globalSearch={globalSearch} />}
        {section === 'notes' && <NotesView globalSearch={globalSearch} />}
        {section === 'calendar' && <CalendarView />}
        {section === 'journal' && <JournalView />}
        {section === 'fitness' && <FitnessView />}
        {section === 'nutrition' && <NutritionView />}
        {section === 'alarms' && <AlarmsView />}
        {section === 'gaming' && <GamingView />}
        {section === 'care' && <PersonalCareView />}
        {section === 'finance' && <FinanceView />}
        {section === 'knowledge' && <KnowledgeView />}
        {section === 'professional' && <ProfessionalHubView />}
        {section === 'reports' && <ReportsCreditsView />}
        {section === 'analytics' && <AnalyticsView />}
        {section === 'focus' && <FocusModeView />}
        {section === 'recycle_bin' && <RecycleBinView />}
        {section === 'about' && <AboutIntegrationsView onReplayIntro={handleReplayIntro} />}
        {section === 'settings' && (
          <SettingsView onReplayIntro={handleReplayIntro} onLockNow={() => setLocked(true)} />
        )}
      </AppShell>

      <QuickCaptureModal open={quickOpen} onClose={() => setQuickOpen(false)} />
      <GlobalSearchOverlay
        open={searchOpen}
        query={globalSearch}
        onQueryChange={setGlobalSearch}
        onClose={() => setSearchOpen(false)}
        onNavigate={setSection}
      />
      <AppLockGate
        uid={user?.uid}
        displayName={profile?.displayName}
        forceLocked={locked}
        onUnlock={() => setLocked(false)}
        onAutoLock={() => setLocked(true)}
      />
      <OfflineIndicator />
      {introOpen && <CinematicIntro onComplete={handleCompleteIntro} />}

      {toast && (
        <div
          className={`fixed bottom-20 right-4 z-50 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xl backdrop-blur-xl animate-fade-in md:bottom-5 ${
            toast.type === 'error'
              ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
              : toast.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
              : 'border-cyan-400/35 bg-[#060c1f]/95 text-slate-100'
          }`}
        >
          {toast.message}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LifeOSProvider>
        <LifeOSAppContent />
      </LifeOSProvider>
    </ErrorBoundary>
  );
}
