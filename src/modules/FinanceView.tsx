import React, { useMemo, useState } from 'react';
import { Briefcase, Plus, Trash2, User, Wallet } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useLifeOS } from '../context/LifeOSContext';
import { getTodayIso } from '../lib/dates';

export const FinanceView: React.FC = () => {
  const { financeEntries, addRecord, deleteRecord, timezone, showToast } = useLifeOS();
  const todayIso = getTodayIso(timezone);
  const [ledger, setLedger] = useState<'personal' | 'business'>('personal');
  const [kind, setKind] = useState<'income' | 'expense' | 'saving'>('expense');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('₹');

  const filtered = useMemo(
    () =>
      financeEntries
        .filter((f) => f.ledger === ledger)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [financeEntries, ledger]
  );

  const summary = useMemo(() => {
    const income = filtered.filter((f) => f.kind === 'income').reduce((a, b) => a + b.amount, 0);
    const expense = filtered.filter((f) => f.kind === 'expense').reduce((a, b) => a + b.amount, 0);
    const saving = filtered.filter((f) => f.kind === 'saving').reduce((a, b) => a + b.amount, 0);
    return { income, expense, saving, net: income - expense };
  }, [filtered]);

  const chartData = [
    { name: 'Income', amount: summary.income },
    { name: 'Expenses', amount: summary.expense },
    { name: 'Savings', amount: summary.saving },
  ];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;
    try {
      await addRecord('financeEntries', {
        title: title.trim().slice(0, 160),
        kind,
        ledger,
        category: category.trim().slice(0, 60) || 'General',
        amount: num,
        currency,
        date: todayIso,
      });
      setTitle('');
      setAmount('');
      showToast('Finance entry saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save entry.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Universal Finance OS</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Separate personal & business budgeting, expenses, and savings. No investment or gambling promotion.
          </p>
        </div>

        <div className="flex rounded-xl border border-[var(--border-hairline)] bg-slate-900/50 p-1 text-xs">
          <button
            type="button"
            onClick={() => setLedger('personal')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
              ledger === 'personal' ? 'bg-cyan-500/20 text-cyan-200' : 'text-[var(--text-secondary)]'
            }`}
          >
            <User className="h-3.5 w-3.5" /> Personal
          </button>
          <button
            type="button"
            onClick={() => setLedger('business')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
              ledger === 'business' ? 'bg-indigo-500/25 text-indigo-200' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" /> Business
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Income', value: summary.income, color: 'text-emerald-300' },
          { label: 'Expenses', value: summary.expense, color: 'text-rose-300' },
          { label: 'Savings', value: summary.saving, color: 'text-sky-300' },
          { label: 'Net Balance', value: summary.net, color: summary.net >= 0 ? 'text-cyan-200' : 'text-amber-300' },
        ].map((kpi) => (
          <div key={kpi.label} className="glass-panel rounded-2xl p-4">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{kpi.label}</p>
            <p className={`mt-1 font-display text-2xl font-semibold tabular-nums ${kpi.color}`}>
              {currency}{kpi.value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <form onSubmit={handleAdd} className="glass-elevated rounded-2xl p-5 space-y-3 lg:col-span-3">
          <h2 className="font-display text-base font-semibold">Add {ledger} entry</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as 'income' | 'expense' | 'saving')}
              className="glass-input rounded-xl px-3 py-2 text-sm"
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
              <option value="saving">Saving</option>
            </select>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="glass-input rounded-xl px-3 py-2 text-sm"
            >
              <option value="₹">₹ INR</option>
              <option value="$">$ USD</option>
              <option value="€">€ EUR</option>
              <option value="£">£ GBP</option>
            </select>
            <input
              type="number"
              required
              min={0.01}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount"
              className="glass-input rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Description (e.g. Books, Client invoice)"
              className="glass-input rounded-xl px-3 py-2 text-sm"
            />
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="glass-input rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Record Entry
          </button>
        </form>

        <div className="glass-panel rounded-2xl p-5 lg:col-span-2">
          <h2 className="mb-2 font-display text-sm font-semibold">Breakdown ({ledger})</h2>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(10, 17, 36, 0.95)',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="amount" fill="#22d3ee" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center">
          <Wallet className="mx-auto mb-2 h-7 w-7 text-cyan-400/60" />
          <p className="text-sm font-medium">No {ledger} transactions recorded yet</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => (
            <div key={item.id} className="glass-panel flex items-center justify-between rounded-xl px-4 py-3">
              <div>
                <p className="text-sm font-medium">{item.title}</p>
                <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {item.date} · {item.category} · {item.kind}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`font-mono text-sm font-semibold tabular-nums ${
                    item.kind === 'income'
                      ? 'text-emerald-300'
                      : item.kind === 'saving'
                      ? 'text-sky-300'
                      : 'text-rose-300'
                  }`}
                >
                  {item.kind === 'expense' ? '-' : '+'}
                  {item.currency}
                  {item.amount.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => void deleteRecord('financeEntries', item.id)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
