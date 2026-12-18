import { Check, ExternalLink, RefreshCw, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import {
  createReviewDoc,
  createVersionDoc,
  deleteReviewDoc,
  updateChapterContent,
  updateReviewStatus,
} from '../firebase';
import type { AcademicSource, Chapter, ReviewFinding, ThesisProject } from '../types';
import { ALL_REVIEW_CRITERIA, countWordsAndNormostrany, stripCitationMarkers } from '../utils/textMetrics';
import { PdfViewerModal } from './PdfViewerModal';

interface ReviewViewProps {
  uid: string;
  project: ThesisProject;
  chapters: Chapter[];
  sources: AcademicSource[];
  reviews: ReviewFinding[];
  onStatusMessage: (msg: string) => void;
}

export function ReviewView({
  uid,
  project,
  chapters,
  sources,
  reviews,
  onStatusMessage,
}: ReviewViewProps) {
  const sortedChapters = chapters.slice().sort((a, b) => a.order - b.order);
  const [scope, setScope] = useState<string>('Celá kapitola');
  const [targetChapterId, setTargetChapterId] = useState<string>(sortedChapters[0]?.id || '');
  const [selectedSnippet, setSelectedSnippet] = useState('');
  const [enabledCriteria, setEnabledCriteria] = useState<string[]>(ALL_REVIEW_CRITERIA);
  const [showCriteria, setShowCriteria] = useState(false);

  const [severityFilter, setSeverityFilter] = useState<'all' | 'major' | 'recommendation'>('all');
  const [chapterFilterId, setChapterFilterId] = useState<string>('all');
  const [selectedFindingId, setSelectedFindingId] = useState<string>(reviews[0]?.id || '');
  const [running, setRunning] = useState(false);
  const [pdfSource, setPdfSource] = useState<AcademicSource | null>(null);
  const [error, setError] = useState('');

  const openReviews = reviews.filter((r) => r.status === 'open');
  const filteredReviews = openReviews.filter((r) => {
    if (severityFilter !== 'all' && r.severity !== severityFilter) return false;
    if (chapterFilterId !== 'all' && r.chapterId !== chapterFilterId) return false;
    return true;
  });

  const selectedFinding =
    filteredReviews.find((r) => r.id === selectedFindingId) || filteredReviews[0] || null;

  const inspectedChapter =
    sortedChapters.find((c) => c.id === (selectedFinding?.chapterId || targetChapterId)) ||
    sortedChapters[0] ||
    null;

  const handleRunAudit = async () => {
    setError('');
    setRunning(true);
    try {
      const targetChapter = sortedChapters.find((c) => c.id === targetChapterId) || sortedChapters[0];
      const resp = await fetch('/api/ai/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project,
          chapters: sortedChapters,
          sources: sources.filter((s) => s.approvalStatus === 'approved'),
          scope,
          activeChapter: targetChapter,
          selectedText: selectedSnippet.trim() || undefined,
          enabledCriteria,
        }),
      });
      const data = (await resp.json()) as {
        findings?: Array<{
          chapterId?: string;
          chapterTitle?: string;
          severity?: 'major' | 'recommendation';
          category?: string;
          excerpt?: string;
          reason?: string;
          sourceId?: string;
          sourceRefLabel?: string;
          sourcePassageQuote?: string;
          suggestedFix?: string;
        }>;
        error?: string;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Oponentská kontrola selhala.');
      }

      // Clear previous open findings for re-run
      for (const old of openReviews) {
        await deleteReviewDoc(project.id, old.id);
      }

      let firstNewId = '';
      for (const f of data.findings ?? []) {
        const matchedChapter =
          sortedChapters.find((c) => c.id === f.chapterId) || targetChapter || sortedChapters[0];
        const createdId = await createReviewDoc(uid, project.id, {
          chapterId: matchedChapter?.id || '',
          chapterTitle: f.chapterTitle || `${matchedChapter?.numberLabel || ''} ${matchedChapter?.title || ''}`,
          scope,
          severity: f.severity === 'major' ? 'major' : 'recommendation',
          category: f.category || 'Obsahová správnost',
          excerpt: f.excerpt || '',
          reason: f.reason || '',
          sourceId: f.sourceId || '',
          sourceRefLabel: f.sourceRefLabel || '',
          sourcePassageQuote: f.sourcePassageQuote || '',
          suggestedFix: f.suggestedFix || '',
          status: 'open',
        });
        if (!firstNewId) firstNewId = createdId;
      }

      if (firstNewId) setSelectedFindingId(firstNewId);
      onStatusMessage(
        `Kontrola dokončena: nalezeno ${data.findings?.length ?? 0} připomínek`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chyba při spuštění kontroly.');
    } finally {
      setRunning(false);
    }
  };

  const handleAcceptFix = async (finding: ReviewFinding) => {
    const ch = sortedChapters.find((c) => c.id === finding.chapterId);
    if (!ch) return;
    if (ch.locked) {
      setError('Kapitola je uzamčená. Pro aplikování opravy ji nejprve odemkněte.');
      return;
    }

    const cleanCurrent = ch.content || '';
    if (finding.excerpt && cleanCurrent.includes(finding.excerpt) && finding.suggestedFix) {
      const m = countWordsAndNormostrany(cleanCurrent);
      await createVersionDoc(uid, project.id, {
        chapterId: ch.id,
        chapterTitle: `${ch.numberLabel} ${ch.title}`,
        label: `Před opravou z revize (${finding.category})`,
        content: cleanCurrent,
        wordCount: m.words,
      });

      const updated = cleanCurrent.replace(finding.excerpt, finding.suggestedFix);
      const nextMetrics = countWordsAndNormostrany(updated);
      const targetWords =
        project.targetExtentUnit === 'normostrany'
          ? Math.max(1, ch.targetExtent * 250)
          : Math.max(1, ch.targetExtent);
      await updateChapterContent(project.id, ch.id, {
        content: updated,
        progressPercent: Math.min(100, Math.round((nextMetrics.words / targetWords) * 100)),
        status: ch.status,
      });
    }

    await updateReviewStatus(project.id, finding.id, 'accepted');
    onStatusMessage('Navržená oprava byla přijata');
  };

  const renderHighlightedText = () => {
    if (!inspectedChapter) {
      return <p className="text-sm text-slate-500">Vyberte kapitolu ke kontrole.</p>;
    }
    const text = stripCitationMarkers(inspectedChapter.content || '');
    if (!text.trim()) {
      return (
        <p className="text-sm text-slate-500">
          Kapitola {inspectedChapter.numberLabel} {inspectedChapter.title} zatím neobsahuje žádný text.
        </p>
      );
    }

    const chapterFindings = filteredReviews.filter((r) => r.chapterId === inspectedChapter.id);
    const paragraphs = text.split(/\n{2,}/);

    return (
      <div className="space-y-4 text-sm text-slate-800 leading-[1.75] font-serif">
        {paragraphs.map((para, pIdx) => {
          const matchedFinding = chapterFindings.find(
            (f) => f.excerpt && para.includes(f.excerpt.slice(0, 40))
          );
          if (!matchedFinding) {
            return <p key={pIdx}>{para}</p>;
          }
          const isMajor = matchedFinding.severity === 'major';
          const isSelected = selectedFinding?.id === matchedFinding.id;
          return (
            <button
              key={pIdx}
              type="button"
              onClick={() => setSelectedFindingId(matchedFinding.id)}
              className={`block w-full text-left p-2.5 rounded-lg transition-colors ${
                isMajor
                  ? 'bg-red-50 hover:bg-red-100/70'
                  : 'bg-amber-50 hover:bg-amber-100/70'
              } ${isSelected ? 'ring-2 ring-[#4F46E5]' : ''}`}
            >
              {para}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="h-[calc(100vh-56px)] flex flex-col bg-[#F8F8FA]">
      {/* Top Audit Config Bar */}
      <div className="bg-white border-b border-slate-200 px-5 py-3 space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-slate-900">Kontrola a revize (odborný oponent)</h1>
            <p className="text-xs text-slate-500">
              AI ověřuje tvrzení vůči zdrojům, zadaným cílům a stylu – bez automatického přepisování.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="Vybraný text">Vybraný text</option>
              <option value="Aktuální podkapitola">Aktuální podkapitola</option>
              <option value="Celá kapitola">Celá kapitola</option>
              <option value="Celá závěrečná práce">Celá závěrečná práce</option>
            </select>

            {scope !== 'Celá závěrečná práce' && (
              <select
                value={targetChapterId}
                onChange={(e) => setTargetChapterId(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[220px]"
              >
                {sortedChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numberLabel} {c.title}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowCriteria((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Kritéria ({enabledCriteria.length}/10)
            </button>

            <button
              type="button"
              onClick={handleRunAudit}
              disabled={running}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] disabled:opacity-60 whitespace-nowrap"
            >
              {openReviews.length > 0 ? (
                <RefreshCw className="w-3.5 h-3.5" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              {running
                ? 'Kontroluji práci...'
                : openReviews.length > 0
                ? 'Spustit opakovanou kontrolu'
                : 'Spustit oponentskou kontrolu'}
            </button>
          </div>
        </div>

        {scope === 'Vybraný text' && (
          <textarea
            rows={2}
            value={selectedSnippet}
            onChange={(e) => setSelectedSnippet(e.target.value)}
            placeholder="Vložte konkrétní odstavec nebo úryvek, který chcete nechat zkontrolovat..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
        )}

        {showCriteria && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 md:grid-cols-2 gap-2">
            {ALL_REVIEW_CRITERIA.map((criterion) => {
              const checked = enabledCriteria.includes(criterion);
              return (
                <label
                  key={criterion}
                  className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setEnabledCriteria((prev) =>
                        checked ? prev.filter((c) => c !== criterion) : [...prev, criterion]
                      )
                    }
                    className="mt-0.5 rounded border-slate-300 text-[#4F46E5]"
                  />
                  <span>{criterion}</span>
                </label>
              );
            })}
          </div>
        )}

        {error && (
          <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
            {error}
          </div>
        )}
      </div>

      {/* 3-Panel Review Workspace (matches IMG_4334.jpeg) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* LEFT PANEL: Findings summary + chapters filter */}
        <aside className="lg:col-span-3 border-r border-slate-200 bg-white p-4 overflow-y-auto space-y-5">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-500 mb-2">Výsledky kontroly</div>
            <button
              type="button"
              onClick={() => setSeverityFilter('all')}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${
                severityFilter === 'all'
                  ? 'bg-slate-100 font-semibold text-slate-900'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>Všechny nálezy</span>
              <span className="tabular-nums">{openReviews.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setSeverityFilter('major')}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${
                severityFilter === 'major'
                  ? 'bg-red-50 font-semibold text-red-800'
                  : 'text-red-700 hover:bg-red-50/60'
              }`}
            >
              <span>Závažné chyby</span>
              <span className="tabular-nums">
                {openReviews.filter((r) => r.severity === 'major').length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSeverityFilter('recommendation')}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${
                severityFilter === 'recommendation'
                  ? 'bg-amber-50 font-semibold text-amber-800'
                  : 'text-amber-700 hover:bg-amber-50/60'
              }`}
            >
              <span>Doporučení</span>
              <span className="tabular-nums">
                {openReviews.filter((r) => r.severity === 'recommendation').length}
              </span>
            </button>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-1">
            <div className="text-xs font-semibold text-slate-500 mb-2">Kapitoly</div>
            <button
              type="button"
              onClick={() => setChapterFilterId('all')}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs ${
                chapterFilterId === 'all'
                  ? 'bg-[#4F46E5]/10 text-[#3730A3] font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              Všechny kapitoly
            </button>
            {sortedChapters.map((c) => {
              const count = openReviews.filter((r) => r.chapterId === c.id).length;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setChapterFilterId(c.id);
                    setTargetChapterId(c.id);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-left ${
                    chapterFilterId === c.id
                      ? 'bg-[#4F46E5]/10 text-[#3730A3] font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">
                    {c.numberLabel} {c.title}
                  </span>
                  {count > 0 && <span className="tabular-nums text-[11px]">{count}</span>}
                </button>
              );
            })}
          </div>

          {filteredReviews.length > 0 && (
            <div className="border-t border-slate-100 pt-4 space-y-1.5">
              <div className="text-xs font-semibold text-slate-500 mb-1">Nálezy</div>
              {filteredReviews.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFindingId(f.id)}
                  className={`w-full text-left p-2 rounded-lg border text-xs transition-colors ${
                    selectedFinding?.id === f.id
                      ? 'border-[#4F46E5] bg-[#4F46E5]/5'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`font-semibold ${
                      f.severity === 'major' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {f.category}
                  </div>
                  <div className="text-slate-600 line-clamp-2 mt-0.5">{f.excerpt || f.reason}</div>
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* CENTER PANEL: Highlighted Controlled Text */}
        <main className="lg:col-span-5 border-r border-slate-200 bg-white p-6 overflow-y-auto space-y-4">
          <div className="text-xs font-semibold text-slate-500">Kontrolovaný text</div>
          {inspectedChapter && (
            <h2 className="text-lg font-bold text-slate-900">
              {inspectedChapter.numberLabel} {inspectedChapter.title}
            </h2>
          )}
          {renderHighlightedText()}
        </main>

        {/* RIGHT PANEL: Detail nálezu (matches IMG_4334.jpeg) */}
        <aside className="lg:col-span-4 bg-white p-5 overflow-y-auto">
          {!selectedFinding ? (
            <div className="text-xs text-slate-500 py-10 text-center">
              Žádný aktivní nález. Spusťte oponentskou kontrolu výše nebo vyberte jinou kapitolu.
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="text-xs font-semibold text-slate-500 mb-1">Detail nálezu</div>
                <div
                  className={`text-sm font-bold ${
                    selectedFinding.severity === 'major' ? 'text-red-700' : 'text-amber-700'
                  }`}
                >
                  {selectedFinding.category} (
                  {selectedFinding.severity === 'major' ? 'Závažná chyba' : 'Doporučení'})
                </div>
              </div>

              {selectedFinding.excerpt && (
                <div>
                  <div className="text-xs font-semibold text-slate-800 mb-1">Původní text</div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 font-serif leading-relaxed">
                    „{selectedFinding.excerpt}“
                  </div>
                </div>
              )}

              <div>
                <div className="text-xs font-semibold text-slate-800 mb-1">Důvod upozornění</div>
                <p className="text-xs text-slate-700 leading-relaxed">{selectedFinding.reason}</p>
              </div>

              {(selectedFinding.sourceRefLabel || selectedFinding.sourcePassageQuote) && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-800">Originální zdroj</div>
                  <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                    {selectedFinding.sourceRefLabel && (
                      <div className="flex items-center justify-between text-xs font-medium text-amber-950">
                        <span>{selectedFinding.sourceRefLabel}</span>
                        {selectedFinding.sourceId && (
                          <button
                            type="button"
                            onClick={() => {
                              const s = sources.find((src) => src.id === selectedFinding.sourceId);
                              if (s) setPdfSource(s);
                            }}
                            className="inline-flex items-center gap-1 text-[#4F46E5] hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            PDF
                          </button>
                        )}
                      </div>
                    )}
                    {selectedFinding.sourcePassageQuote && (
                      <p className="text-xs text-slate-800 font-serif italic leading-relaxed">
                        „{selectedFinding.sourcePassageQuote}“
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div>
                <div className="text-xs font-semibold text-slate-800 mb-1">Navrhovaná oprava</div>
                <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs text-slate-800 font-serif leading-relaxed">
                  {selectedFinding.suggestedFix || 'Doplňte upřesnění přímo v editoru.'}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleAcceptFix(selectedFinding)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA]"
                >
                  <Check className="w-3.5 h-3.5" />
                  Přijmout
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await updateReviewStatus(project.id, selectedFinding.id, 'rejected');
                    onStatusMessage('Nález zamítnut');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-3.5 h-3.5" />
                  Zamítnout
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      {pdfSource && (
        <PdfViewerModal
          source={pdfSource}
          passage={pdfSource.passages[0] || null}
          onClose={() => setPdfSource(null)}
        />
      )}
    </div>
  );
}
