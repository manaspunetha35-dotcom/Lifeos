import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Code2,
  Compass,
  FolderKanban,
  GraduationCap,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { getTodayIso } from '../lib/dates';

type HubTab = 'workspaces' | 'projects' | 'learning' | 'travel' | 'automations';

const WORKSPACES = [
  'Student',
  'Developer',
  'Business',
  'Creator',
  'Professional',
  'Teacher',
  'Career',
  'Designer',
  'Freelancer',
  'Home / Personal',
];

export const ProfessionalHubView: React.FC = () => {
  const {
    profile,
    projects,
    professionalItems,
    learningPaths,
    trips,
    automations,
    addRecord,
    updateRecord,
    deleteRecord,
    timezone,
    showToast,
  } = useLifeOS();
  const todayIso = getTodayIso(timezone);
  const [tab, setTab] = useState<HubTab>('workspaces');
  const [selectedWs, setSelectedWs] = useState<string>('Developer');

  // Workspace item form
  const [itemTitle, setItemTitle] = useState('');
  const [itemKind, setItemKind] = useState('Deliverable');
  const [itemMeta, setItemMeta] = useState('');

  // Project form
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projDue, setProjDue] = useState('');

  // Learning path form
  const [lpTitle, setLpTitle] = useState('');
  const [lpCat, setLpCat] = useState('Skill');
  const [lpHours, setLpHours] = useState(20);

  // Trip form
  const [tripTitle, setTripTitle] = useState('');
  const [tripDest, setTripDest] = useState('');
  const [tripDate, setTripDate] = useState(todayIso);

  // Automation form
  const [autoTitle, setAutoTitle] = useState('');
  const [autoTrigger, setAutoTrigger] = useState('');
  const [autoAction, setAutoAction] = useState('');

  const wsItems = useMemo(
    () => professionalItems.filter((i) => i.workspace === selectedWs),
    [professionalItems, selectedWs]
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl font-semibold">Professional Workspaces & Workflows</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Multi-role OS for {profile?.primaryRole || 'your career'}, projects, skill roadmaps, travel plans, and workflow automations.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'workspaces', label: 'Role Workspaces', icon: Layers },
            { id: 'projects', label: 'Projects Engine', icon: FolderKanban },
            { id: 'learning', label: 'Skill Learning OS', icon: GraduationCap },
            { id: 'travel', label: 'Travel & Trips', icon: Compass },
            { id: 'automations', label: 'Smart Automations', icon: Zap },
          ] as Array<{ id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tItem) => (
          <button
            key={tItem.id}
            type="button"
            onClick={() => setTab(tItem.id)}
            className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
              tab === tItem.id
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <tItem.icon className="h-3.5 w-3.5" /> {tItem.label}
          </button>
        ))}
      </div>

      {tab === 'workspaces' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {WORKSPACES.map((ws) => (
              <button
                key={ws}
                type="button"
                onClick={() => setSelectedWs(ws)}
                className={`rounded-lg border px-2.5 py-1 text-xs ${
                  selectedWs === ws
                    ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                    : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {ws}
              </button>
            ))}
          </div>

          {selectedWs === 'Developer' && (
            <div className="flex items-start gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-100">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <p>Security note: Developer OS organizes bugs, sprints, architecture notes, and snippets—it never executes untrusted code.</p>
            </div>
          )}

          <div className="glass-elevated rounded-2xl p-5">
            <h2 className="mb-3 flex items-center gap-2 font-display text-base font-semibold">
              {selectedWs === 'Developer' ? <Code2 className="h-4 w-4 text-cyan-400" /> : <Briefcase className="h-4 w-4 text-cyan-400" />}
              Add to {selectedWs} OS
            </h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <input
                value={itemTitle}
                onChange={(e) => setItemTitle(e.target.value)}
                placeholder="Item title"
                className="glass-input rounded-xl px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                value={itemKind}
                onChange={(e) => setItemKind(e.target.value)}
                placeholder="Type (Sprint/Lead/Video/etc)"
                className="glass-input rounded-xl px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!itemTitle.trim()) return;
                  await addRecord('professionalItems', {
                    workspace: selectedWs,
                    kind: itemKind.trim() || 'Item',
                    title: itemTitle.trim().slice(0, 180),
                    status: 'open',
                    meta: itemMeta.trim(),
                  });
                  setItemTitle('');
                  setItemMeta('');
                  showToast(`Added to ${selectedWs} OS.`, 'success');
                }}
                className="flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {wsItems.length === 0 ? (
              <div className="glass-panel rounded-2xl p-8 text-center text-xs text-[var(--text-muted)]">
                No items in {selectedWs} workspace yet.
              </div>
            ) : (
              wsItems.map((item) => (
                <div key={item.id} className="glass-panel flex items-center justify-between gap-3 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-sm font-medium">{item.title}</p>
                    <p className="text-[11px] text-cyan-400">{item.kind} · {item.status}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void updateRecord('professionalItems', item.id, {
                          status: item.status === 'done' ? 'open' : 'done',
                        })
                      }
                      className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1 text-[11px]"
                    >
                      {item.status === 'done' ? 'Reopen' : 'Mark Done'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteRecord('professionalItems', item.id)}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'projects' && (
        <div className="space-y-4">
          <div className="glass-elevated rounded-2xl p-5 grid gap-3 sm:grid-cols-4">
            <input value={projTitle} onChange={(e) => setProjTitle(e.target.value)} placeholder="Project title" className="glass-input rounded-xl px-3 py-2 text-sm sm:col-span-2" />
            <input type="date" value={projDue} onChange={(e) => setProjDue(e.target.value)} className="glass-input rounded-xl px-3 py-2 text-sm" />
            <button
              type="button"
              onClick={async () => {
                if (!projTitle.trim()) return;
                await addRecord('projects', {
                  title: projTitle.trim(),
                  workspace: profile?.activeMode || 'work',
                  status: 'active',
                  progress: 0,
                  dueDate: projDue || undefined,
                  description: projDesc,
                });
                setProjTitle('');
                setProjDesc('');
                showToast('Project created.', 'success');
              }}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3 py-2 text-xs font-semibold text-white"
            >
              Create Project
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {projects.map((p) => (
              <div key={p.id} className="glass-panel rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="font-display text-base font-semibold">{p.title}</p>
                  <button type="button" onClick={() => void deleteRecord('projects', p.id)} className="text-[var(--text-muted)] hover:text-rose-300">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-cyan-400 uppercase font-mono">{p.workspace} · {p.status}{p.dueDate ? ` · Due ${p.dueDate}` : ''}</p>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={p.progress}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    void updateRecord('projects', p.id, { progress: val, status: val === 100 ? 'completed' : 'active' });
                  }}
                  className="w-full"
                />
                <p className="text-right font-mono text-xs tabular-nums text-[var(--text-secondary)]">{p.progress}%</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'learning' && (
        <div className="space-y-4">
          <div className="glass-elevated rounded-2xl p-5 grid gap-3 sm:grid-cols-4">
            <input value={lpTitle} onChange={(e) => setLpTitle(e.target.value)} placeholder="Skill or course title" className="glass-input rounded-xl px-3 py-2 text-sm sm:col-span-2" />
            <input type="number" min={1} max={1000} value={lpHours} onChange={(e) => setLpHours(Number(e.target.value))} className="glass-input rounded-xl px-3 py-2 text-sm tabular-nums" />
            <button
              type="button"
              onClick={async () => {
                if (!lpTitle.trim()) return;
                await addRecord('learningPaths', {
                  title: lpTitle.trim(),
                  category: lpCat,
                  targetHours: lpHours,
                  completedHours: 0,
                });
                setLpTitle('');
                setLpCat('Skill');
                showToast('Learning path added.', 'success');
              }}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3 py-2 text-xs font-semibold text-white"
            >
              Add Skill Path
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {learningPaths.map((lp) => {
              const pct = Math.min(100, Math.round((lp.completedHours / Math.max(1, lp.targetHours)) * 100));
              return (
                <div key={lp.id} className="glass-panel rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-sm">{lp.title}</p>
                    <button type="button" onClick={() => void deleteRecord('learningPaths', lp.id)} className="text-[var(--text-muted)] hover:text-rose-300">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums">{lp.completedHours} / {lp.targetHours} hrs ({pct}%)</p>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full bg-cyan-400" style={{ width: `${pct}%` }} />
                  </div>
                  <button
                    type="button"
                    onClick={() => void updateRecord('learningPaths', lp.id, { completedHours: lp.completedHours + 1 })}
                    className="rounded-lg border border-cyan-400/35 px-2.5 py-1 text-[11px] text-cyan-200"
                  >
                    +1 hour logged
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'travel' && (
        <div className="space-y-4">
          <div className="glass-elevated rounded-2xl p-5 grid gap-3 sm:grid-cols-4">
            <input value={tripTitle} onChange={(e) => setTripTitle(e.target.value)} placeholder="Trip name" className="glass-input rounded-xl px-3 py-2 text-sm" />
            <input value={tripDest} onChange={(e) => setTripDest(e.target.value)} placeholder="Destination" className="glass-input rounded-xl px-3 py-2 text-sm" />
            <input type="date" value={tripDate} onChange={(e) => setTripDate(e.target.value)} className="glass-input rounded-xl px-3 py-2 text-sm" />
            <button
              type="button"
              onClick={async () => {
                if (!tripTitle.trim() || !tripDest.trim()) return;
                await addRecord('trips', { title: tripTitle.trim(), destination: tripDest.trim(), startDate: tripDate, checklist: ['ID & documents', 'Chargers', 'Water bottle'] });
                setTripTitle('');
                setTripDest('');
                showToast('Trip planned.', 'success');
              }}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3 py-2 text-xs font-semibold text-white"
            >
              Add Trip
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {trips.map((tr) => (
              <div key={tr.id} className="glass-panel rounded-2xl p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-sm">{tr.title}</p>
                  <button type="button" onClick={() => void deleteRecord('trips', tr.id)} className="text-[var(--text-muted)] hover:text-rose-300">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="text-xs text-cyan-300">{tr.destination} · {tr.startDate}</p>
                {tr.checklist && tr.checklist.length > 0 && (
                  <p className="text-[11px] text-[var(--text-muted)]">Checklist: {tr.checklist.join(', ')}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'automations' && (
        <div className="space-y-4">
          <div className="glass-elevated rounded-2xl p-5 grid gap-3 sm:grid-cols-4">
            <input value={autoTitle} onChange={(e) => setAutoTitle(e.target.value)} placeholder="Rule name" className="glass-input rounded-xl px-3 py-2 text-sm" />
            <input value={autoTrigger} onChange={(e) => setAutoTrigger(e.target.value)} placeholder="When (e.g. 9:00 PM)" className="glass-input rounded-xl px-3 py-2 text-sm" />
            <input value={autoAction} onChange={(e) => setAutoAction(e.target.value)} placeholder="Then remind / do..." className="glass-input rounded-xl px-3 py-2 text-sm" />
            <button
              type="button"
              onClick={async () => {
                if (!autoTitle.trim() || !autoTrigger.trim() || !autoAction.trim()) return;
                await addRecord('automations', { title: autoTitle.trim(), trigger: autoTrigger.trim(), action: autoAction.trim(), enabled: true });
                setAutoTitle('');
                setAutoTrigger('');
                setAutoAction('');
                showToast('Automation rule saved.', 'success');
              }}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3 py-2 text-xs font-semibold text-white"
            >
              Add Rule
            </button>
          </div>
          <div className="space-y-2">
            {automations.map((a) => (
              <div key={a.id} className="glass-panel flex items-center justify-between rounded-xl px-4 py-3">
                <div>
                  <p className="text-sm font-medium">{a.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">When {a.trigger} → {a.action}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void updateRecord('automations', a.id, { enabled: !a.enabled })}
                    className={`rounded-lg px-2.5 py-1 text-xs ${a.enabled ? 'bg-emerald-500/20 text-emerald-200' : 'bg-slate-800 text-[var(--text-muted)]'}`}
                  >
                    {a.enabled ? 'Active' : 'Paused'}
                  </button>
                  <button type="button" onClick={() => void deleteRecord('automations', a.id)} className="text-[var(--text-muted)] hover:text-rose-300">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
