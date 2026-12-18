import { Check, ExternalLink, Search, X } from 'lucide-react';
import { useState } from 'react';
import { createSourceDoc, updateSourceApproval } from '../firebase';
import type { AcademicSource, Chapter, ThesisProject } from '../types';

interface Window4SearchProps {
  uid: string;
  project: ThesisProject;
  chapters: Chapter[];
  sources: AcademicSource[];
  onStatusMessage: (msg: string) => void;
}

interface SearchCandidate {
  title: string;
  authors: string;
  year: number;
  journal: string;
  doi: string;
  url: string;
  apa7Citation: string;
  studyType: string;
  fullTextAvailable: boolean;
  isSeminal: boolean;
  summary: string;
  relevanceReason: string;
  recommendedChapter: string;
}

export function Window4Search({
  uid,
  project,
  chapters,
  sources,
  onStatusMessage,
}: Window4SearchProps) {
  const sortedChapters = chapters.slice().sort((a, b) => a.order - b.order);
  const [queryText, setQueryText] = useState(project.topic || project.title);
  const [targetChapter, setTargetChapter] = useState(
    sortedChapters[0] ? `${sortedChapters[0].numberLabel} ${sortedChapters[0].title}` : ''
  );
  const [maxAgeYears, setMaxAgeYears] = useState(5);
  const [includeSeminal, setIncludeSeminal] = useState(true);
  const [searching, setSearching] = useState(false);
  const [candidates, setCandidates] = useState<SearchCandidate[]>([]);
  const [savedKeys, setSavedKeys] = useState<Record<string, 'approved' | 'rejected'>>({});
  const [error, setError] = useState('');

  const handleSearch = async () => {
    if (!queryText.trim()) {
      setError('Zadejte téma nebo klíčová slova pro vyhledání odborných studií.');
      return;
    }
    setError('');
    setSearching(true);
    try {
      const resp = await fetch('/api/ai/search-sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project,
          queryText: queryText.trim(),
          targetChapterLabel: targetChapter,
          maxAgeYears,
          includeSeminal,
        }),
      });
      const data = (await resp.json()) as {
        candidates?: SearchCandidate[];
        error?: string;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'Vyhledávání selhalo.');
      }
      setCandidates(data.candidates ?? []);
      onStatusMessage(`Nalezeno ${data.candidates?.length ?? 0} ověřených publikací`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chyba při vyhledávání zdrojů.');
    } finally {
      setSearching(false);
    }
  };

  const handleDecision = async (
    candidate: SearchCandidate,
    decision: 'approved' | 'rejected'
  ) => {
    const key = candidate.doi || candidate.title;
    const duplicate = sources.find(
      (s) =>
        (candidate.doi && s.doi && s.doi.toLowerCase() === candidate.doi.toLowerCase()) ||
        s.title.toLowerCase() === candidate.title.toLowerCase()
    );

    if (duplicate) {
      await updateSourceApproval(
        project.id,
        duplicate.id,
        decision,
        candidate.recommendedChapter
          ? Array.from(new Set([...duplicate.recommendedChapters, candidate.recommendedChapter]))
          : duplicate.recommendedChapters
      );
    } else {
      await createSourceDoc(uid, project.id, {
        title: candidate.title,
        authors: candidate.authors,
        year: candidate.year || new Date().getFullYear(),
        journal: candidate.journal,
        doi: candidate.doi || '',
        url: candidate.url || '',
        apa7Citation: candidate.apa7Citation,
        studyType: candidate.studyType || 'Recenzovaný článek',
        fullTextAvailable: Boolean(candidate.fullTextAvailable),
        isSeminal: Boolean(candidate.isSeminal),
        approvalStatus: decision,
        summary: candidate.summary,
        relevanceReason: candidate.relevanceReason,
        recommendedChapters: candidate.recommendedChapter ? [candidate.recommendedChapter] : [],
        analysis: {
          goal: candidate.summary,
          theoreticalBackground: '',
          sample: '',
          methodology: candidate.studyType || '',
          mainFindings: '',
          limits: '',
        },
        passages: [],
        pdfFilename: '',
        duplicateWarning: '',
      });
    }

    setSavedKeys((prev) => ({ ...prev, [key]: decision }));
    onStatusMessage(
      decision === 'approved'
        ? 'Zdroj schválen a přidán do knihovny'
        : 'Zdroj zamítnut – AI s ním nebude pracovat'
    );
  };

  const pendingSources = sources.filter((s) => s.approvalStatus === 'pending');

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900">4. Vyhledávání odborných zdrojů</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          AI vyhledává skutečně existující recenzované publikace, metaanalýzy a systematické přehledy.
          Do psaní vstupují výhradně vámi schválené zdroje.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Odborný dotaz / téma výzkumu
            </label>
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch();
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              placeholder="Např. schizophrenia substance use violence meta-analysis"
            />
          </div>
          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Doporučená kapitola
            </label>
            <select
              value={targetChapter}
              onChange={(e) => setTargetChapter(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Libovolná kapitola</option>
              {sortedChapters.map((c) => (
                <option key={c.id} value={`${c.numberLabel} ${c.title}`}>
                  {c.numberLabel} {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Preferované stáří zdrojů
            </label>
            <select
              value={maxAgeYears}
              onChange={(e) => setMaxAgeYears(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value={3}>Poslední 3 roky</option>
              <option value={5}>Posledních 5 let (doporučeno)</option>
              <option value={10}>Posledních 10 let</option>
              <option value={30}>Bez omezení stáří</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSeminal}
              onChange={(e) => setIncludeSeminal(e.target.checked)}
              className="rounded border-slate-300 text-[#4F46E5]"
            />
            Nevylučovat starší zásadní teoretické publikace a klasická díla
          </label>
          <button
            type="button"
            onClick={handleSearch}
            disabled={searching}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] disabled:opacity-60 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            {searching ? 'Vyhledávám v odborných databázích...' : 'Vyhledat skutečné publikace'}
          </button>
        </div>
      </div>

      {/* Results */}
      {candidates.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Nalezení kandidáti ke schválení ({candidates.length})
          </h2>
          {candidates.map((c, idx) => {
            const key = c.doi || c.title;
            const status = savedKeys[key];
            return (
              <div
                key={`${key}-${idx}`}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-slate-900">{c.title}</h3>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span>{c.journal || 'Odborný časopis'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{c.year}</span>
                      <span aria-hidden="true">·</span>
                      <span>{c.studyType}</span>
                      <span aria-hidden="true">·</span>
                      <span className={c.fullTextAvailable ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                        {c.fullTextAvailable ? 'Plný text dostupný' : 'Abstrakt / placený přístup'}
                      </span>
                      {c.isSeminal && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#4F46E5] font-medium">Zásadní teoretická práce</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {status ? (
                      <span className="text-xs font-medium text-slate-600">
                        {status === 'approved' ? 'Schváleno v knihovně' : 'Zamítnuto'}
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDecision(c, 'approved')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Schválit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(c, 'rejected')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" />
                          Zamítnout
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/70 text-xs text-slate-700">
                  <span className="font-semibold text-slate-800">APA 7: </span>
                  {c.apa7Citation}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700 leading-relaxed">
                  <div>
                    <span className="font-semibold text-slate-900">Stručné shrnutí: </span>
                    {c.summary}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Zdůvodnění relevance: </span>
                    {c.relevanceReason}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                  <span>Doporučená kapitola: {c.recommendedChapter || 'Neurčena'}</span>
                  <div className="flex items-center gap-4">
                    {c.doi && <span className="font-mono">DOI: {c.doi}</span>}
                    {c.url && (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#4F46E5] font-medium hover:underline"
                      >
                        Otevřít publikaci
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pendingSources.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Zdroje čekající na rozhodnutí ({pendingSources.length})
          </h2>
          {pendingSources.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 last:border-b-0 text-xs"
            >
              <div className="min-w-0">
                <div className="font-medium text-slate-900 truncate">{s.title}</div>
                <div className="text-slate-500 truncate">{s.apa7Citation}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => updateSourceApproval(project.id, s.id, 'approved', s.recommendedChapters)}
                  className="px-2.5 py-1 bg-emerald-600 text-white rounded-md font-medium"
                >
                  Schválit
                </button>
                <button
                  type="button"
                  onClick={() => updateSourceApproval(project.id, s.id, 'rejected', s.recommendedChapters)}
                  className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md font-medium"
                >
                  Zamítnout
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
