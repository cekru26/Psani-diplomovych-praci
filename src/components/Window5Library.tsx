import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  FileUp,
  Layers,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import {
  createSourceDoc,
  deleteSourceDoc,
  updateChapterSynthesis,
  updateSourceApproval,
} from '../firebase';
import type { AcademicSource, Chapter, SourcePassage, ThesisProject } from '../types';
import { saveLocalPdf } from '../utils/pdfLocalStore';
import { PdfViewerModal } from './PdfViewerModal';

interface Window5LibraryProps {
  uid: string;
  project: ThesisProject;
  chapters: Chapter[];
  sources: AcademicSource[];
  onStatusMessage: (msg: string) => void;
}

export function Window5Library({
  uid,
  project,
  chapters,
  sources,
  onStatusMessage,
}: Window5LibraryProps) {
  const sortedChapters = chapters.slice().sort((a, b) => a.order - b.order);
  const approvedSources = sources.filter((s) => s.approvalStatus === 'approved');
  const rejectedSources = sources.filter((s) => s.approvalStatus === 'rejected');

  const [selectedSourceId, setSelectedSourceId] = useState<string>(approvedSources[0]?.id || '');
  const selectedSource =
    sources.find((s) => s.id === selectedSourceId) || approvedSources[0] || sources[0] || null;

  const [filterStatus, setFilterStatus] = useState<'approved' | 'all' | 'rejected'>('approved');
  const [uploading, setUploading] = useState(false);
  const [synthChapterId, setSynthChapterId] = useState<string>(sortedChapters[0]?.id || '');
  const [synthesizing, setSynthesizing] = useState(false);
  const [pdfModal, setPdfModal] = useState<{
    source: AcademicSource;
    passage?: SourcePassage | null;
  } | null>(null);
  const [error, setError] = useState('');

  const visibleSources = sources.filter((s) =>
    filterStatus === 'all' ? true : s.approvalStatus === filterStatus
  );

  const handleUploadPdf = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      let payload: Record<string, unknown> = {
        filename: file.name,
        existingSources: sources.map((s) => ({
          id: s.id,
          title: s.title,
          doi: s.doi,
          year: s.year,
        })),
      };

      if (isPdf) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.onerror = () => reject(new Error('Chyba při čtení PDF.'));
          reader.readAsDataURL(file);
        });
        payload = { ...payload, pdfBase64: base64 };
      } else {
        const text = await file.text();
        payload = { ...payload, textFallback: text };
      }

      const resp = await fetch('/api/ai/analyze-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as {
        parsed?: {
          title?: string;
          authors?: string;
          year?: number;
          journal?: string;
          doi?: string;
          url?: string;
          apa7Citation?: string;
          studyType?: string;
          summary?: string;
          duplicateWarning?: string;
          analysis?: AcademicSource['analysis'];
          passages?: SourcePassage[];
        };
        error?: string;
      };

      if (!resp.ok || data.error || !data.parsed) {
        throw new Error(data.error || 'Analýza PDF selhala.');
      }

      const p = data.parsed;
      const newTitle = p.title || file.name.replace(/\.pdf$/i, '');
      const localDuplicate = sources.find(
        (s) =>
          (p.doi && s.doi && s.doi.toLowerCase() === p.doi.toLowerCase()) ||
          s.title.toLowerCase() === newTitle.toLowerCase()
      );
      const dupMsg = localDuplicate
        ? `Možná duplicita se stávajícím zdrojem: "${localDuplicate.title}". ${p.duplicateWarning || ''}`
        : p.duplicateWarning || '';

      const newId = await createSourceDoc(uid, project.id, {
        title: newTitle,
        authors: p.authors || 'Neznámý autor',
        year: p.year || new Date().getFullYear(),
        journal: p.journal || 'Odborná publikace',
        doi: p.doi || '',
        url: p.url || '',
        apa7Citation: p.apa7Citation || `${p.authors || 'Autor'} (${p.year || 2024}). ${newTitle}.`,
        studyType: p.studyType || 'Empirická studie',
        fullTextAvailable: true,
        isSeminal: false,
        approvalStatus: 'approved',
        summary: p.summary || '',
        relevanceReason: 'Ručně nahraný plný text PDF.',
        recommendedChapters: [],
        analysis: p.analysis || {
          goal: '',
          theoreticalBackground: '',
          sample: '',
          methodology: '',
          mainFindings: '',
          limits: '',
        },
        passages: Array.isArray(p.passages) ? p.passages.slice(0, 35) : [],
        pdfFilename: file.name,
        duplicateWarning: dupMsg,
      });

      if (isPdf) {
        await saveLocalPdf(`${project.id}_${newId}`, file);
      }

      setSelectedSourceId(newId);
      onStatusMessage('PDF analyzováno a uloženo do knihovny zdrojů');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nahrání PDF selhalo.');
    } finally {
      setUploading(false);
    }
  };

  const handleSynthesize = async () => {
    const ch = sortedChapters.find((c) => c.id === synthChapterId);
    if (!ch) return;
    setError('');
    setSynthesizing(true);
    try {
      const resp = await fetch('/api/ai/synthesize-chapter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project,
          chapter: ch,
          chapters: sortedChapters,
          sources: approvedSources,
        }),
      });
      const data = (await resp.json()) as { synthesis?: string; error?: string };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Syntéza zdrojů selhala.');
      }
      await updateChapterSynthesis(project.id, ch.id, data.synthesis || '');
      onStatusMessage(`Syntéza zdrojů pro kapitolu ${ch.numberLabel} dokončena`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Syntéza selhala.');
    } finally {
      setSynthesizing(false);
    }
  };

  const activeSynthChapter = sortedChapters.find((c) => c.id === synthChapterId) || null;

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">5. Knihovna odborných zdrojů</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Nahrajte PDF studie pro automatickou tvorbu karty, kontrolu duplicit a vytěžení přesných
            pasáží s čísly stran.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] cursor-pointer whitespace-nowrap shrink-0">
          <FileUp className="w-4 h-4" />
          {uploading ? 'Analyzuji PDF...' : 'Nahrát PDF zdroje'}
          <input
            type="file"
            accept=".pdf,.txt"
            className="hidden"
            onChange={(e) => handleUploadPdf(e.target.files?.[0])}
            disabled={uploading}
          />
        </label>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Filter Segmented Control */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setFilterStatus('approved')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            filterStatus === 'approved'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Schválené ({approvedSources.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterStatus('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            filterStatus === 'all'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Všechny ({sources.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterStatus('rejected')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            filterStatus === 'rejected'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Zamítnuté ({rejectedSources.length})
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Source List */}
        <div className="lg:col-span-4 space-y-2">
          {visibleSources.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 text-xs text-slate-500">
              V této kategorii zatím nejsou žádné zdroje. Nahrajte PDF nebo schvalte studie v Okně 4.
            </div>
          ) : (
            visibleSources.map((src) => {
              const active = selectedSource?.id === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setSelectedSourceId(src.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                    active
                      ? 'bg-white border-[#4F46E5] shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900 line-clamp-2">
                    {src.title}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 truncate">
                    {src.authors} · <span className="tabular-nums">{src.year}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-2">
                    <span>{src.studyType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{src.passages.length} pasáží</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Source Card Detail (matches IMG_4328.jpeg) */}
        <div className="lg:col-span-8">
          {!selectedSource ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              Vyberte odborný zdroj pro zobrazení karty studie a přesných pasáží.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 bg-slate-100 rounded-lg text-slate-700 shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {selectedSource.title}{' '}
                      <span className="tabular-nums font-normal text-slate-500">
                        ({selectedSource.year})
                      </span>
                    </h2>
                    <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                      <span>{selectedSource.journal}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 font-medium">
                        {selectedSource.fullTextAvailable
                          ? 'Plný text dostupný'
                          : 'Pouze abstrakt / metadata'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedSource.studyType}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPdfModal({ source: selectedSource, passage: null })}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                  >
                    Otevřít PDF & pasáže
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteSourceDoc(project.id, selectedSource.id);
                      setSelectedSourceId('');
                      onStatusMessage('Zdroj odstraněn z knihovny');
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg border border-slate-200"
                    aria-label="Odstranit zdroj"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {selectedSource.duplicateWarning && (
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{selectedSource.duplicateWarning}</span>
                </div>
              )}

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="text-slate-900">APA 7:</strong> {selectedSource.apa7Citation}
                </span>
                {selectedSource.url && (
                  <a
                    href={selectedSource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#4F46E5] font-medium hover:underline shrink-0"
                  >
                    Otevřít odkaz
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {/* Obsah analýzy (6-field card matching IMG_4328.jpeg) */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3">Obsah analýzy</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {[
                    { label: 'Cíl studie', val: selectedSource.analysis.goal },
                    {
                      label: 'Teoretická východiska',
                      val: selectedSource.analysis.theoreticalBackground,
                    },
                    { label: 'Výzkumný soubor', val: selectedSource.analysis.sample },
                    { label: 'Metodologie', val: selectedSource.analysis.methodology },
                    { label: 'Hlavní výsledky', val: selectedSource.analysis.mainFindings },
                    { label: 'Limity studie', val: selectedSource.analysis.limits },
                  ].map((item) => (
                    <div key={item.label} className="p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800 mb-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        {item.label}
                      </div>
                      <p className="text-slate-600 leading-relaxed">
                        {item.val || 'Neuvedeno (doplňte nebo nahrajte plné PDF).'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Přiřazené kapitoly */}
              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold text-slate-700 mb-2">
                  Přiřazené kapitoly
                </h3>
                <div className="flex flex-wrap gap-2">
                  {sortedChapters.map((ch) => {
                    const label = `${ch.numberLabel} ${ch.title}`;
                    const assigned = selectedSource.recommendedChapters.includes(label);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={async () => {
                          const next = assigned
                            ? selectedSource.recommendedChapters.filter((x) => x !== label)
                            : [...selectedSource.recommendedChapters, label];
                          await updateSourceApproval(
                            project.id,
                            selectedSource.id,
                            selectedSource.approvalStatus,
                            next
                          );
                        }}
                        className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                          assigned
                            ? 'bg-[#4F46E5]/10 border-[#4F46E5]/40 text-[#3730A3] font-medium'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Exact Passages with Page Numbers */}
              <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Vytěžené originální pasáže pro ověřování tvrzení ({selectedSource.passages.length})
                </h3>
                {selectedSource.passages.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Zatím nebyly vytěženy konkrétní pasáže s čísly stran. Nahrajte plný text PDF výše.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedSource.passages.map((p) => (
                      <div
                        key={p.id}
                        className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800 tabular-nums">
                            Strana {p.page} · {p.section} · {p.paragraph}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPdfModal({ source: selectedSource, passage: p })}
                            className="text-[#4F46E5] font-medium hover:underline whitespace-nowrap"
                          >
                            Zobrazit v PDF
                          </button>
                        </div>
                        <blockquote className="text-xs text-slate-800 font-serif leading-relaxed">
                          „{p.quote}“
                        </blockquote>
                        {p.note && <p className="text-xs text-slate-500">{p.note}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Chapter Synthesis Before Writing */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#4F46E5]" />
              Syntéza schválených zdrojů před psaním kapitoly
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Identifikuje shody, rozpory, metodologické odlišnosti a mezery v poznání napříč studiemi.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={synthChapterId}
              onChange={(e) => setSynthChapterId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {sortedChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numberLabel} {c.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSynthesize}
              disabled={synthesizing || !activeSynthChapter || approvedSources.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {synthesizing ? 'Syntetizuji...' : 'Vytvořit syntézu zdrojů'}
            </button>
          </div>
        </div>

        {activeSynthChapter?.synthesisSummary ? (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
            {activeSynthChapter.synthesisSummary}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Pro vybranou kapitolu zatím nebyla vygenerována syntéza zdrojů.
          </p>
        )}
      </div>

      {pdfModal && (
        <PdfViewerModal
          source={pdfModal.source}
          passage={pdfModal.passage}
          onClose={() => setPdfModal(null)}
        />
      )}
    </div>
  );
}
