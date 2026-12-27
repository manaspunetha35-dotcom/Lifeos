import React, { useMemo, useState } from 'react';
import { Loader2, Pin, Plus, Save, Search, Sparkles, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import type { NoteItem } from '../types/lifeos';
import { runNoteSummary } from '../shaurya/client/shauryaApi';

export const NotesView: React.FC<{ globalSearch: string }> = ({ globalSearch }) => {
  const { notes, preferences, addNote, updateNote, deleteNote, showToast } = useLifeOS();
  const [selectedFolder, setSelectedFolder] = useState('All');
  const [localSearch, setLocalSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ title: string; content: string; folder: string; tagsText: string }>({
    title: '',
    content: '',
    folder: 'General',
    tagsText: '',
  });
  const [saving, setSaving] = useState(false);
  const [summarizing, setSummarizing] = useState(false);

  const folders = useMemo(() => {
    const set = new Set(['All']);
    for (const n of notes) set.add(n.folder || 'General');
    return Array.from(set);
  }, [notes]);

  const q = (localSearch || globalSearch).trim().toLowerCase();
  const filtered = useMemo(() => {
    return notes
      .filter((n) => {
        if (selectedFolder !== 'All' && n.folder !== selectedFolder) return false;
        if (
          q &&
          !`${n.title} ${n.content} ${n.folder} ${n.tags.join(' ')}`.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [notes, q, selectedFolder]);

  const activeNote: NoteItem | null = notes.find((n) => n.id === selectedId) ?? null;

  const selectNote = (n: NoteItem) => {
    setSelectedId(n.id);
    setDraft({
      title: n.title,
      content: n.content,
      folder: n.folder || 'General',
      tagsText: n.tags.join(', '),
    });
  };

  const handleNewNote = async () => {
    try {
      const id = await addNote({
        title: 'Untitled note',
        content: '',
        folder: selectedFolder === 'All' ? 'General' : selectedFolder,
        tags: [],
        pinned: false,
      });
      setSelectedId(id);
      setDraft({
        title: 'Untitled note',
        content: '',
        folder: selectedFolder === 'All' ? 'General' : selectedFolder,
        tagsText: '',
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create note.', 'error');
    }
  };

  const handleSave = async () => {
    if (!activeNote) return;
    setSaving(true);
    try {
      const tags = draft.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      await updateNote(activeNote.id, {
        title: draft.title || 'Untitled note',
        content: draft.content,
        folder: draft.folder || 'General',
        tags,
      });
      showToast('Note saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSummarize = async () => {
    if (!activeNote || draft.content.trim().length < 10) {
      showToast('Write at least a sentence before summarizing.', 'info');
      return;
    }
    setSummarizing(true);
    try {
      const res = await runNoteSummary(draft.title || activeNote.title, draft.content, preferences);
      const formatted = `${res.data.summary}\n\nKey points:\n${res.data.keyPoints.map((k) => `• ${k}`).join('\n')}`;
      await updateNote(activeNote.id, { aiSummary: formatted });
      showToast(`Summary saved via ${res.model}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Summarization failed.', 'error');
    } finally {
      setSummarizing(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteNote(id);
    if (selectedId === id) setSelectedId(null);
    showToast('Note deleted.', 'info');
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Notes & Knowledge Hub
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Organize notes into folders with tags, pinning, and AI summarization
          </p>
        </div>
        <button
          onClick={() => void handleNewNote()}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-400 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          New note
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 min-h-[540px]">
        {/* Left List */}
        <div className="glass-panel rounded-2xl p-4 lg:col-span-4 flex flex-col gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search notes..."
              className="glass-input w-full rounded-lg py-2 pl-8 pr-3 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {folders.map((folder) => (
              <button
                key={folder}
                onClick={() => setSelectedFolder(folder)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  selectedFolder === folder
                    ? 'bg-indigo-500/20 text-indigo-500 dark:text-indigo-200'
                    : 'text-slate-500 hover:bg-white/[0.06] hover:text-slate-200'
                }`}
              >
                {folder}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto pr-1">
            {filtered.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">No notes yet.</p>
            ) : (
              filtered.map((n) => (
                <button
                  key={n.id}
                  onClick={() => selectNote(n)}
                  className={`w-full rounded-xl p-3 text-left transition ${
                    selectedId === n.id
                      ? 'bg-indigo-500/15 border border-indigo-400/30'
                      : 'border border-transparent hover:bg-slate-200/50 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {n.title}
                    </p>
                    {n.pinned && <Pin className="h-3 w-3 shrink-0 text-sky-400" />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    {n.content || 'Empty note'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {n.folder}
                    {n.tags.length > 0 ? ` · ${n.tags.slice(0, 3).join(', ')}` : ''}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right Editor */}
        <div className="glass-panel rounded-2xl p-5 lg:col-span-8 flex flex-col">
          {!activeNote ? (
            <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Select a note or create a new one to start writing.
              </p>
              <button
                onClick={() => void handleNewNote()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Create note
              </button>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/[0.06] pb-3">
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="min-w-0 flex-1 bg-transparent font-display text-xl font-semibold text-slate-900 dark:text-white focus:outline-none"
                  placeholder="Note title"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => void updateNote(activeNote.id, { pinned: !activeNote.pinned })}
                    className={`rounded-lg p-2 transition ${
                      activeNote.pinned
                        ? 'bg-sky-500/20 text-sky-400'
                        : 'text-slate-400 hover:bg-white/[0.06]'
                    }`}
                    aria-label="Pin note"
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => void handleSummarize()}
                    disabled={summarizing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-500 dark:text-indigo-200 hover:bg-indigo-500/20 disabled:opacity-50"
                  >
                    {summarizing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    Summarize
                  </button>
                  <button
                    onClick={() => void handleSave()}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    onClick={() => void handleDelete(activeNote.id)}
                    aria-label="Delete note"
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={draft.folder}
                  onChange={(e) => setDraft({ ...draft, folder: e.target.value })}
                  placeholder="Folder (e.g., Study, Ideas)"
                  className="glass-input rounded-lg px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={draft.tagsText}
                  onChange={(e) => setDraft({ ...draft, tagsText: e.target.value })}
                  placeholder="Tags separated by commas"
                  className="glass-input rounded-lg px-3 py-1.5 text-xs"
                />
              </div>

              <textarea
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                placeholder="Write your notes here..."
                className="glass-input min-h-[260px] flex-1 resize-y rounded-xl p-4 text-sm leading-relaxed"
              />

              {activeNote.aiSummary && (
                <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/[0.06] p-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                  <p className="mb-1.5 font-medium text-indigo-400">Intelligence Summary</p>
                  {activeNote.aiSummary}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
