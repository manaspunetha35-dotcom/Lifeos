import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Calendar,
  FileText,
  Flag,
  ListTodo,
  NotebookPen,
  Repeat,
  Search,
  X,
} from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import type { NavSection } from '../types/lifeos';
import { formatReadableDate } from '../lib/dates';

interface SearchResult {
  id: string;
  section: NavSection;
  kind: string;
  title: string;
  snippet: string;
  icon: React.FC<{ className?: string }>;
}

interface GlobalSearchOverlayProps {
  open: boolean;
  query: string;
  onQueryChange: (q: string) => void;
  onClose: () => void;
  onNavigate: (section: NavSection) => void;
}

export const GlobalSearchOverlay: React.FC<GlobalSearchOverlayProps> = ({
  open,
  query,
  onQueryChange,
  onClose,
  onNavigate,
}) => {
  const { tasks, notes, events, journalEntries, goals, habits, knowledgeDocs, projects } = useLifeOS();
  const [filterKind, setFilterKind] = useState<string>('all');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setFilterKind('all');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  const allResults = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const match = (...parts: Array<string | undefined>) =>
      !q || parts.some((p) => (p || '').toLowerCase().includes(q));

    const list: SearchResult[] = [];

    for (const t of tasks) {
      if (match(t.title, t.description, t.category)) {
        list.push({
          id: `task-${t.id}`,
          section: 'tasks',
          kind: 'Task',
          title: t.title,
          snippet: `${t.completed ? 'Completed' : t.priority} · ${t.category}${t.dueDate ? ` · ${formatReadableDate(t.dueDate)}` : ''}`,
          icon: ListTodo,
        });
      }
    }
    for (const n of notes) {
      if (match(n.title, n.content, n.folder, n.tags.join(' '))) {
        list.push({
          id: `note-${n.id}`,
          section: 'notes',
          kind: 'Note',
          title: n.title,
          snippet: `${n.folder} · ${n.content.slice(0, 90)}`,
          icon: NotebookPen,
        });
      }
    }
    for (const ev of events) {
      if (match(ev.title, ev.description, ev.category, ev.date)) {
        list.push({
          id: `ev-${ev.id}`,
          section: 'calendar',
          kind: 'Event',
          title: ev.title,
          snippet: `${formatReadableDate(ev.date)} · ${ev.startTime}–${ev.endTime} · ${ev.category}`,
          icon: Calendar,
        });
      }
    }
    for (const j of journalEntries) {
      if (match(j.title, j.reflection, j.activities, j.achievements, j.mood)) {
        list.push({
          id: `j-${j.id}`,
          section: 'journal',
          kind: 'Journal',
          title: j.title,
          snippet: `${formatReadableDate(j.date)} · ${j.reflection.slice(0, 80)}`,
          icon: FileText,
        });
      }
    }
    for (const g of goals) {
      if (match(g.title, g.description, g.category)) {
        list.push({
          id: `g-${g.id}`,
          section: 'goals',
          kind: 'Goal',
          title: g.title,
          snippet: `${g.progress}% complete · ${g.category}`,
          icon: Flag,
        });
      }
    }
    for (const h of habits) {
      if (match(h.title, h.category)) {
        list.push({
          id: `h-${h.id}`,
          section: 'habits',
          kind: 'Habit',
          title: h.title,
          snippet: `${h.category} · ${h.completedDates.length} check-ins`,
          icon: Repeat,
        });
      }
    }
    for (const k of knowledgeDocs) {
      if (match(k.title, k.content, k.category, (k.tags || []).join(' '))) {
        list.push({
          id: `k-${k.id}`,
          section: 'knowledge',
          kind: 'Knowledge',
          title: k.title,
          snippet: `${k.category} · ${k.content.slice(0, 80)}`,
          icon: BookOpen,
        });
      }
    }
    for (const p of projects) {
      if (match(p.title, p.description, p.workspace, p.status)) {
        list.push({
          id: `p-${p.id}`,
          section: 'professional',
          kind: 'Project',
          title: p.title,
          snippet: `${p.status} · ${p.progress}% · ${p.workspace}`,
          icon: Briefcase,
        });
      }
    }

    return list;
  }, [events, goals, habits, journalEntries, knowledgeDocs, notes, projects, query, tasks]);

  const kinds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of allResults) counts.set(r.kind, (counts.get(r.kind) || 0) + 1);
    return Array.from(counts.entries());
  }, [allResults]);

  const visible = useMemo(() => {
    const filtered = filterKind === 'all' ? allResults : allResults.filter((r) => r.kind === filterKind);
    return filtered.slice(0, 40);
  }, [allResults, filterKind]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/65 p-4 pt-16 backdrop-blur-sm sm:pt-24"
      onClick={onClose}
    >
      <div
        className="glass-elevated w-full max-w-2xl overflow-hidden rounded-2xl border border-cyan-400/25 shadow-2xl animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3.5">
          <Search className="h-5 w-5 shrink-0 text-cyan-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search tasks, notes, calendar events, journal, goals, habits, projects..."
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              onClick={() => onQueryChange('')}
              className="rounded-lg px-2 py-1 text-[11px] text-slate-400 hover:bg-white/[0.06] hover:text-white"
            >
              Clear
            </button>
          )}
          <button
            onClick={onClose}
            aria-label="Close search"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.06] px-4 py-2.5">
          <button
            onClick={() => setFilterKind('all')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              filterKind === 'all'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35'
                : 'text-slate-400 hover:bg-white/[0.05]'
            }`}
          >
            All ({allResults.length})
          </button>
          {kinds.map(([kind, count]) => (
            <button
              key={kind}
              onClick={() => setFilterKind(kind)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                filterKind === kind
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35'
                  : 'text-slate-400 hover:bg-white/[0.05]'
              }`}
            >
              {kind} ({count})
            </button>
          ))}
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {visible.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No matching records found{query ? ` for "${query}"` : ''}.
            </div>
          ) : (
            <div className="space-y-1">
              {visible.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.section);
                      onClose();
                    }}
                    className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-cyan-500/10"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04]">
                      <Icon className="h-4 w-4 text-cyan-300" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-slate-100">{item.title}</p>
                        <span className="shrink-0 rounded-md border border-cyan-400/20 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                          {item.kind}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-400">{item.snippet}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-2 text-[11px] text-slate-500">
          <span>Click any result to jump straight to that module.</span>
          <span className="font-mono">ESC to close</span>
        </div>
      </div>
    </div>
  );
};
