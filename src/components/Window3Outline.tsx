import { AlertTriangle, CheckCircle2, Lock, Plus, Save, ShieldCheck, Trash2, Unlock } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  createChapterDoc,
  deleteChapterDoc,
  updateChapterLock,
  updateChapterOutline,
} from '../firebase';
import type { Chapter, OutlineDiagnostic, ThesisProject } from '../types';

interface Window3OutlineProps {
  uid: string;
  project: ThesisProject;
  chapters: Chapter[];
  onStatusMessage: (msg: string) => void;
}

export function Window3Outline({ uid, project, chapters, onStatusMessage }: Window3OutlineProps) {
  const sorted = chapters.slice().sort((a, b) => a.order - b.order);
  const [selectedId, setSelectedId] = useState<string>(sorted[0]?.id || '');
  const selected = sorted.find((c) => c.id === selectedId) || sorted[0] || null;

  const [numberLabel, setNumberLabel] = useState('');
  const [title, setTitle] = useState('');
  const [parentId, setParentId] = useState('');
  const [purpose, setPurpose] = useState('');
  const [includeTopics, setIncludeTopics] = useState('');
  const [excludeTopics, setExcludeTopics] = useState('');
  const [targetExtent, setTargetExtent] = useState(4);
  const [continuityNotes, setContinuityNotes] = useState('');
  const [supervisorNotes, setSupervisorNotes] = useState('');

  const [diagnostics, setDiagnostics] = useState<OutlineDiagnostic[]>([]);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selected && sorted.length > 0) {
      setSelectedId(sorted[0].id);
    }
  }, [selected, sorted]);

  useEffect(() => {
    if (!selected) return;
    setNumberLabel(selected.numberLabel);
    setTitle(selected.title);
    setParentId(selected.parentId);
    setPurpose(selected.purpose);
    setIncludeTopics(selected.includeTopics);
    setExcludeTopics(selected.excludeTopics);
    setTargetExtent(selected.targetExtent);
    setContinuityNotes(selected.continuityNotes);
    setSupervisorNotes(selected.supervisorNotes);
  }, [selected?.id]);

  const handleSaveChapter = async () => {
    if (!selected || !title.trim()) return;
    setError('');
    setSaving(true);
    try {
      await updateChapterOutline(project.id, selected.id, {
        order: selected.order,
        parentId,
        numberLabel: numberLabel.trim() || selected.numberLabel,
        title: title.trim(),
        purpose,
        includeTopics,
        excludeTopics,
        targetExtent: Number(targetExtent) || 0,
        continuityNotes,
        supervisorNotes,
      });
      onStatusMessage('Nastavení kapitoly uloženo');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uložení kapitoly selhalo.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddChapter = async (asSubchapter: boolean) => {
    const nextOrder = sorted.length > 0 ? Math.max(...sorted.map((c) => c.order)) + 1 : 1;
    const parent = asSubchapter && selected ? (selected.parentId || selected.id) : '';
    const topCount = sorted.filter((c) => !c.parentId).length;
    const subCount = parent ? sorted.filter((c) => c.parentId === parent).length : 0;
    const parentObj = sorted.find((c) => c.id === parent);
    const label = parent && parentObj ? `${parentObj.numberLabel}.${subCount + 1}` : `${topCount + 1}`;

    const id = await createChapterDoc(uid, project.id, {
      order: nextOrder,
      parentId: parent,
      numberLabel: label,
      title: asSubchapter ? 'Nová podkapitola' : 'Nová kapitola',
      purpose: '',
      includeTopics: '',
      excludeTopics: '',
      targetExtent: asSubchapter ? 4 : 8,
      continuityNotes: '',
      supervisorNotes: '',
      content: '',
      locked: false,
      status: 'planned',
      progressPercent: 0,
      synthesisSummary: '',
    });
    setSelectedId(id);
    onStatusMessage('Kapitola přidána do osnovy');
  };

  const handleCheckOutline = async () => {
    setError('');
    setChecking(true);
    try {
      const resp = await fetch('/api/ai/check-outline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project, chapters: sorted }),
      });
      const data = (await resp.json()) as {
        diagnostics?: OutlineDiagnostic[];
        error?: string;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Kontrola osnovy selhala.');
      }
      setDiagnostics(data.diagnostics ?? []);
      onStatusMessage('Kontrola osnovy dokončena');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chyba při kontrole osnovy.');
    } finally {
      setChecking(false);
    }
  };

  const plannedTotalExtent = sorted
    .filter((c) => !c.parentId || !sorted.some((p) => p.id === c.parentId && p.targetExtent > 0))
    .reduce((sum, c) => sum + (c.targetExtent || 0), 0);

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">3. Osnova práce</h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            Součet plánovaného rozsahu: {plannedTotalExtent} / {project.targetExtentValue}{' '}
            {project.targetExtentUnit}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCheckOutline}
            disabled={checking || sorted.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] disabled:opacity-60 whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" />
            {checking ? 'Kontroluji osnovu...' : 'Zkontrolovat osnovu'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      {diagnostics.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Výsledky kontroly osnovy ({diagnostics.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {diagnostics.map((d, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-lg border text-xs space-y-1 ${
                  d.severity === 'error'
                    ? 'border-red-200 bg-red-50/70'
                    : d.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                  {d.severity === 'info' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <AlertTriangle
                      className={`w-3.5 h-3.5 ${
                        d.severity === 'error' ? 'text-red-600' : 'text-amber-600'
                      }`}
                    />
                  )}
                  {d.area}
                </div>
                <p className="text-slate-700 leading-relaxed">{d.message}</p>
                <p className="text-slate-600 font-medium">Doporučení: {d.suggestion}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chapter List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Struktura kapitol</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleAddChapter(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-md text-slate-700 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Kapitola
              </button>
              <button
                type="button"
                onClick={() => handleAddChapter(true)}
                disabled={!selected}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-md text-slate-700 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Podkapitola
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {sorted.map((ch) => {
              const isSub = Boolean(ch.parentId) || ch.numberLabel.includes('.');
              const isActive = selected?.id === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedId(ch.id)}
                  className={`w-full flex items-center justify-between gap-2 py-2 px-3 rounded-lg text-left transition-colors ${
                    isSub ? 'pl-6' : ''
                  } ${
                    isActive
                      ? 'bg-[#4F46E5]/10 text-[#3730A3] font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="text-xs truncate">
                    {ch.numberLabel} {ch.title}
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0 text-[11px] text-slate-500 tabular-nums">
                    {ch.locked && <Lock className="w-3 h-3 text-slate-400" />}
                    {ch.targetExtent}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chapter Settings Form */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          {!selected ? (
            <p className="text-sm text-slate-500">Vyberte kapitolu vlevo nebo přidejte novou.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Nastavení kapitoly {selected.numberLabel}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const nextLocked = !selected.locked;
                      await updateChapterLock(
                        project.id,
                        selected.id,
                        nextLocked,
                        nextLocked ? 'approved' : 'draft'
                      );
                      onStatusMessage(
                        nextLocked
                          ? 'Kapitola uzamčena – AI ji nesmí měnit'
                          : 'Kapitola odemčena'
                      );
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                      selected.locked
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {selected.locked ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Uzamčeno (schváleno)
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        Uzamknout kapitolu
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteChapterDoc(project.id, selected.id);
                      setSelectedId('');
                      onStatusMessage('Kapitola odstraněna');
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg border border-slate-200"
                    aria-label="Smazat kapitolu"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Číslo</label>
                  <input
                    type="text"
                    value={numberLabel}
                    onChange={(e) => setNumberLabel(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Název kapitoly
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Požadovaný rozsah ({project.targetExtentUnit === 'normostrany' ? 'NS' : 'slov'})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={targetExtent}
                    onChange={(e) => setTargetExtent(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Účel kapitoly
                </label>
                <textarea
                  rows={2}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  placeholder="Čeho má kapitola v rámci celé práce dosáhnout..."
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Témata, kterým se má věnovat
                  </label>
                  <textarea
                    rows={3}
                    value={includeTopics}
                    onChange={(e) => setIncludeTopics(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Témata, kterým se naopak věnovat nemá
                  </label>
                  <textarea
                    rows={3}
                    value={excludeTopics}
                    onChange={(e) => setExcludeTopics(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Návaznost na ostatní kapitoly
                  </label>
                  <textarea
                    rows={2}
                    value={continuityNotes}
                    onChange={(e) => setContinuityNotes(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Konkrétní požadavky vedoucího
                  </label>
                  <textarea
                    rows={2}
                    value={supervisorNotes}
                    onChange={(e) => setSupervisorNotes(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveChapter}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Ukládám...' : 'Uložit nastavení kapitoly'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
