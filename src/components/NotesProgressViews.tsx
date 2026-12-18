import { Check, Lock, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  createNoteDoc,
  deleteNoteDoc,
  updateNoteDoc,
  updateProjectBindingRules,
} from '../firebase';
import type { AcademicSource, Chapter, NoteKind, ProjectNote, ThesisProject } from '../types';
import { countWordsAndNormostrany, extractCitedSourceIds } from '../utils/textMetrics';

interface NotesViewProps {
  uid: string;
  project: ThesisProject;
  chapters: Chapter[];
  notes: ProjectNote[];
  kind: NoteKind;
  onStatusMessage: (msg: string) => void;
}

export function NotesView({
  uid,
  project,
  chapters,
  notes,
  kind,
  onStatusMessage,
}: NotesViewProps) {
  const filtered = notes.filter((n) => n.kind === kind);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [chapterId, setChapterId] = useState('');

  const handleAdd = async () => {
    if (!title.trim()) return;
    await createNoteDoc(uid, project.id, {
      kind,
      chapterId,
      title: title.trim(),
      body: body.trim(),
      resolved: false,
    });
    setTitle('');
    setBody('');
    onStatusMessage(kind === 'supervisor' ? 'Připomínka vedoucího uložena' : 'Poznámka uložena');
  };

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900">
          {kind === 'supervisor' ? 'Připomínky vedoucího práce' : 'Vlastní poznámky a myšlenky'}
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {kind === 'supervisor'
            ? 'Evidence zpětné vazby od vedoucího a její postupné zapracování.'
            : 'Prostor pro vlastní myšlenky, argumenty a nápady do diskuse.'}
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              kind === 'supervisor' ? 'Shrnutí připomínky...' : 'Název myšlenky nebo argumentu...'
            }
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <select
            value={chapterId}
            onChange={(e) => setChapterId(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Celá práce</option>
            {chapters
              .slice()
              .sort((a, b) => a.order - b.order)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numberLabel} {c.title}
                </option>
              ))}
          </select>
        </div>
        <textarea
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Podrobnosti..."
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA]"
          >
            <Plus className="w-3.5 h-3.5" />
            {kind === 'supervisor' ? 'Přidat připomínku' : 'Přidat poznámku'}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500 text-center">
            Zatím zde nejsou žádné položky.
          </div>
        ) : (
          filtered.map((n) => {
            const ch = chapters.find((c) => c.id === n.chapterId);
            return (
              <div
                key={n.id}
                className={`bg-white border rounded-xl p-4 flex items-start justify-between gap-4 ${
                  n.resolved ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-semibold ${
                        n.resolved ? 'line-through text-slate-500' : 'text-slate-900'
                      }`}
                    >
                      {n.title}
                    </span>
                    {ch && (
                      <span className="text-xs text-slate-500">
                        · {ch.numberLabel} {ch.title}
                      </span>
                    )}
                  </div>
                  {n.body && <p className="text-xs text-slate-600 leading-relaxed">{n.body}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      updateNoteDoc(project.id, n.id, {
                        title: n.title,
                        body: n.body,
                        chapterId: n.chapterId,
                        resolved: !n.resolved,
                      })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border ${
                      n.resolved
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {n.resolved ? 'Zapracováno' : 'Označit jako hotové'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteNoteDoc(project.id, n.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                    aria-label="Smazat"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function ProgressView({
  project,
  chapters,
  sources,
}: {
  project: ThesisProject;
  chapters: Chapter[];
  sources: AcademicSource[];
}) {
  const sorted = chapters.slice().sort((a, b) => a.order - b.order);
  const citedIds = extractCitedSourceIds(sorted.map((c) => c.content || ''));
  const totalActualNs = sorted.reduce(
    (s, c) => Number((s + countWordsAndNormostrany(c.content || '').normostrany).toFixed(1)),
    0
  );
  const remainingNs = Math.max(0, Number((project.targetExtentValue - totalActualNs).toFixed(1)));

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Evidence pokroku</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Přehled dokončených kapitol, napsaného a zbývajícího rozsahu a aktivně citovaných zdrojů.
          </p>
        </div>
        <div className="text-sm font-semibold text-slate-900 tabular-nums">
          Zbývá napsat: {remainingNs} NS (cíl {project.targetExtentValue} {project.targetExtentUnit})
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Kapitola</th>
              <th className="py-3 px-4">Stav</th>
              <th className="py-3 px-4 text-right">Slova</th>
              <th className="py-3 px-4 text-right">Napsáno NS</th>
              <th className="py-3 px-4 text-right">Cíl NS</th>
              <th className="py-3 px-4 text-right">Plnění</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {sorted.map((c) => {
              const m = countWordsAndNormostrany(c.content || '');
              const pct =
                c.targetExtent > 0
                  ? Math.min(100, Math.round((m.normostrany / c.targetExtent) * 100))
                  : 0;
              return (
                <tr key={c.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-medium text-slate-900">
                    <span className="inline-flex items-center gap-1.5">
                      {c.numberLabel} {c.title}
                      {c.locked && <Lock className="w-3 h-3 text-emerald-600" />}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {c.status === 'approved'
                      ? 'Schváleno'
                      : c.status === 'review'
                      ? 'K revizi'
                      : c.status === 'draft'
                      ? 'Rozpracováno'
                      : 'Plánováno'}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                    {m.words.toLocaleString('cs-CZ')}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-slate-900 font-medium">
                    {m.normostrany}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-slate-500">
                    {c.targetExtent}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-slate-700">{pct} %</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
        <h2 className="text-sm font-semibold text-slate-900">
          Citované zdroje pro automatický seznam literatury ({citedIds.size})
        </h2>
        <div className="space-y-1.5 text-xs text-slate-700">
          {sources
            .filter((s) => citedIds.has(s.id))
            .map((s) => (
              <div key={s.id} className="py-1 border-b border-slate-100 last:border-b-0">
                {s.apa7Citation}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

export function BindingRulesView({
  project,
  onStatusMessage,
}: {
  project: ThesisProject;
  onStatusMessage: (msg: string) => void;
}) {
  const [rules, setRules] = useState<string[]>(project.bindingRules);
  const [newRule, setNewRule] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRules(project.bindingRules);
  }, [project.bindingRules]);

  const handleSave = async () => {
    setSaving(true);
    await updateProjectBindingRules(project.id, rules);
    setSaving(false);
    onStatusMessage('Závazná pravidla pro AI uložena pro všechna okna');
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Závazná pravidla pro AI</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pravidla platná automaticky napříč všemi okny aplikace bez nutnosti je opakovat.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] whitespace-nowrap shrink-0"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Ukládám...' : 'Uložit pravidla'}
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        {rules.map((rule, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-400 w-5 tabular-nums">{idx + 1}.</span>
            <input
              type="text"
              value={rule}
              onChange={(e) => {
                const next = [...rules];
                next[idx] = e.target.value;
                setRules(next);
              }}
              className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50/70"
            />
            <button
              type="button"
              onClick={() => setRules(rules.filter((_, i) => i !== idx))}
              className="p-1.5 text-slate-400 hover:text-red-600"
              aria-label="Smazat pravidlo"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}

        <div className="flex gap-2 pt-2">
          <input
            type="text"
            value={newRule}
            onChange={(e) => setNewRule(e.target.value)}
            placeholder="Přidat další závazné pravidlo pro AI..."
            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <button
            type="button"
            onClick={() => {
              if (!newRule.trim()) return;
              setRules([...rules, newRule.trim()]);
              setNewRule('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Přidat pravidlo
          </button>
        </div>
      </div>
    </div>
  );
}
