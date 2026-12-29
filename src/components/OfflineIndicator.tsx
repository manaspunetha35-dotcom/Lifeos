import React, { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useLifeOS } from '../context/LifeOSContext';
import { getOfflineQueue, subscribeOfflineQueue } from '../lib/offlineSync';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { user } = useLifeOS();
  const [queueCount, setQueueCount] = useState(() => getOfflineQueue(user?.uid).length);
  const [justReconnected, setJustReconnected] = useState(false);

  useEffect(() => {
    const refresh = () => setQueueCount(getOfflineQueue(user?.uid).length);
    refresh();
    return subscribeOfflineQueue(refresh);
  }, [user?.uid]);

  useEffect(() => {
    if (!isOnline) {
      setJustReconnected(false);
      return;
    }
    if (queueCount > 0) {
      setJustReconnected(true);
      const id = window.setTimeout(() => setJustReconnected(false), 3500);
      return () => window.clearTimeout(id);
    }
  }, [isOnline, queueCount]);

  if (isOnline && !justReconnected) return null;

  if (isOnline && justReconnected) {
    return (
      <div className="fixed bottom-20 left-4 z-50 inline-flex items-center gap-2 rounded-lg border border-cyan-400/35 bg-[#061529]/95 px-3 py-2 text-xs font-medium text-cyan-200 shadow-lg backdrop-blur-md md:bottom-4">
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        Back online — syncing queued offline changes...
      </div>
    );
  }

  return (
    <div className="fixed bottom-20 left-4 z-50 inline-flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-950/90 px-3 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md md:bottom-4">
      <WifiOff className="h-3.5 w-3.5" />
      Offline mode — cached notes & tasks active
      {queueCount > 0 ? ` · ${queueCount} queued to sync` : '. Changes sync when online.'}
    </div>
  );
};
