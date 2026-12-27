import React, { useMemo, useState } from 'react';
import { FileText, Plus, Search, Sparkles, Trash2, Upload } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { runDocumentSummary } from '../shaurya/client/shauryaApi';

export const KnowledgeView: React.FC = () => {
  const { knowledgeDocs, preferences, language, addRecord, updateRecord, deleteRecord, showToast } =
    useLifeOS();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Research');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return knowledgeDocs;
    return knowledgeDocs.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.content.toLowerCase().includes(q)
    );
  }, [knowledgeDocs, search]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400_000) {
      showToast('For fast cloud storage, upload plain-text/markdown files under 400 KB or paste PDF excerpts.', 'info');
      return;
    }
    const text = await file.text();
    setTitle(file.name.replace(/\.[^.]+$/, ''));
    setSourceName(file.name);
    setContent(text.slice(0, 29000));
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    try {
      await addRecord('knowledgeDocs', {
        title: title.trim().slice(0, 200),
        category,
        sourceName: sourceName || undefined,
        content: content.trim().slice(0, 30000),
        tags: tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 12),
      });
      setTitle('');
      setContent('');
      setTags('');
      setSourceName('');
      showToast('Document saved to Knowledge OS.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save document.', 'error');
    }
  };

  const handleSummarize = async (docId: string, docTitle: string, docContent: string) => {
    setBusyId(docId);
    try {
      const res = await runDocumentSummary(docTitle, docContent, language, preferences);
      await updateRecord('knowledgeDocs', docId, {
        summary: res.data.summary,
        documentFacts: res.data.documentFacts,
        aiSuggestions: res.data.aiSuggestions,
      });
      showToast('Summary generated with facts separated from AI suggestions.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Summarization failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Knowledge OS</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Store notes and document text; LifeOS Intelligence strictly separates verified document facts from AI suggestions.
          </p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search knowledge..."
            className="glass-input rounded-xl pl-8 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      <form onSubmit={handleAdd} className="glass-elevated rounded-2xl p-5 space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Document title"
            className="glass-input rounded-xl px-3.5 py-2.5 text-sm sm:col-span-2"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="glass-input rounded-xl px-3 py-2.5 text-sm"
          >
            {['Research', 'Study Notes', 'Specs / Docs', 'Business', 'Meeting Notes', 'Reference'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <textarea
          required
          rows={4}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Paste document text or upload a .txt / .md file below..."
          className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:border-cyan-400/40">
              <Upload className="h-3.5 w-3.5 text-cyan-400" />
              Import .txt / .md
              <input type="file" accept=".txt,.md,text/plain,text/markdown" onChange={handleFile} className="hidden" />
            </label>
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Tags (comma separated)"
              className="glass-input rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Save Document
          </button>
        </div>
      </form>

      {filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center">
          <FileText className="mx-auto mb-2 h-7 w-7 text-cyan-400/60" />
          <p className="text-sm font-medium">No knowledge documents yet</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((d) => (
            <div key={d.id} className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                    {d.category}{d.sourceName ? ` · ${d.sourceName}` : ''}
                  </p>
                  <h3 className="font-display text-base font-semibold">{d.title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => void handleSummarize(d.id, d.title, d.content)}
                    className="flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-xs text-cyan-200 disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" /> {busyId === d.id ? 'Analyzing...' : 'Analyze Facts vs Ideas'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteRecord('knowledgeDocs', d.id)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-[var(--text-secondary)] line-clamp-3 whitespace-pre-wrap">{d.content}</p>

              {(d.documentFacts?.length || d.aiSuggestions?.length || d.summary) && (
                <div className="grid gap-3 rounded-xl border border-[var(--border-hairline)] bg-slate-950/45 p-3.5 text-xs md:grid-cols-2">
                  <div>
                    <p className="mb-1 font-mono text-[10px] uppercase text-emerald-400">Document Facts (Direct)</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
                      {(d.documentFacts ?? []).map((f, i) => <li key={i}>{f}</li>)}
                    </ul>
                  </div>
                  <div>
                    <p className="mb-1 font-mono text-[10px] uppercase text-sky-400">AI Suggestions (Optional)</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
                      {(d.aiSuggestions ?? []).map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
