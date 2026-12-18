import { ArrowRight, BookOpen, CheckCircle2, FileWarning, Lock, Sparkles } from 'lucide-react';
import type { AcademicSource, Chapter, ProjectNote, ReviewFinding, ThesisProject } from '../types';
import { countWordsAndNormostrany, extractCitedSourceIds } from '../utils/textMetrics';

interface OverviewViewProps {
  project: ThesisProject;
  chapters: Chapter[];
  sources: AcademicSource[];
  notes: ProjectNote[];
  reviews: ReviewFinding[];
  onNavigate: (tab: string) => void;
  onSelectChapterAndWrite: (chapterId: string) => void;
}

export function OverviewView({
  project,
  chapters,
  sources,
  notes,
  reviews,
  onNavigate,
  onSelectChapterAndWrite,
}: OverviewViewProps) {
  const sortedChapters = chapters.slice().sort((a, b) => a.order - b.order);
  const totalMetrics = sortedChapters.reduce(
    (acc, ch) => {
      const m = countWordsAndNormostrany(ch.content || '');
      return {
        words: acc.words + m.words,
        normostrany: Number((acc.normostrany + m.normostrany).toFixed(1)),
      };
    },
    { words: 0, normostrany: 0 }
  );

  const approvedSources = sources.filter((s) => s.approvalStatus === 'approved');
  const pendingSources = sources.filter((s) => s.approvalStatus === 'pending');
  const openReviews = reviews.filter((r) => r.status === 'open');
  const openSupervisorNotes = notes.filter((n) => n.kind === 'supervisor' && !n.resolved);
  const citedIds = extractCitedSourceIds(sortedChapters.map((c) => c.content || ''));
  const actuallyCitedSources = approvedSources.filter((s) => citedIds.has(s.id));

  const targetDisplay =
    project.targetExtentUnit === 'normostrany'
      ? `${totalMetrics.normostrany} / ${project.targetExtentValue} NS`
      : `${totalMetrics.words.toLocaleString('cs-CZ')} / ${project.targetExtentValue.toLocaleString('cs-CZ')} slov`;

  const completionPct =
    project.targetExtentUnit === 'normostrany'
      ? Math.min(100, Math.round((totalMetrics.normostrany / Math.max(1, project.targetExtentValue)) * 100))
      : Math.min(100, Math.round((totalMetrics.words / Math.max(1, project.targetExtentValue)) * 100));

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            {project.workType.toUpperCase()} PRÁCE · {project.citationStandard} · {project.language}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{project.title}</h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">{project.topic || 'Bez zadaného tématu'}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('write')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] transition-colors whitespace-nowrap shrink-0"
        >
          Otevřít pracovní prostředí psaní
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Napsaný rozsah</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{targetDisplay}</div>
          <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#4F46E5] rounded-full transition-all"
              style={{ width: `${completionPct}%` }}
            />
          </div>
          <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {totalMetrics.words.toLocaleString('cs-CZ')} slov ({completionPct} % cíle)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Schválené zdroje</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {approvedSources.length}
          </div>
          <div className="text-xs text-slate-500 mt-2 tabular-nums">
            {actuallyCitedSources.length} aktivně citováno · {pendingSources.length} čeká na schválení
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Osnova a uzamčení</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {sortedChapters.length} kapitol
          </div>
          <div className="text-xs text-slate-500 mt-2 tabular-nums">
            {sortedChapters.filter((c) => c.locked).length} uzamčeno ·{' '}
            {sortedChapters.filter((c) => c.status === 'approved').length} schváleno
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Kontrola & vedoucí</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {openReviews.length + openSupervisorNotes.length} otevřených
          </div>
          <div className="text-xs text-slate-500 mt-2 tabular-nums">
            {openReviews.length} nálezů oponenta · {openSupervisorNotes.length} připomínek vedoucího
          </div>
        </div>
      </div>

      {/* Quick jump workflow across the 6 windows + review */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Přehled kapitol a pokroku</h2>
            <button
              type="button"
              onClick={() => onNavigate('outline')}
              className="text-xs font-medium text-[#4F46E5] hover:underline whitespace-nowrap"
            >
              Spravovat osnovu
            </button>
          </div>

          {sortedChapters.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">
              Zatím nemáte vytvořené žádné kapitoly. Začněte v Okně 3 – Osnova práce.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedChapters.map((ch) => {
                const m = countWordsAndNormostrany(ch.content || '');
                return (
                  <div
                    key={ch.id}
                    className="py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {ch.numberLabel} {ch.title}
                        </span>
                        {ch.locked && (
                          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-label="Uzamčeno" />
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {ch.purpose || 'Bez popisu účelu'}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-xs text-slate-600 tabular-nums">
                        {m.normostrany} / {ch.targetExtent} NS
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectChapterAndWrite(ch.id)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 whitespace-nowrap"
                      >
                        Psát
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-3">
              Postup přípravy práce (Okna 1–6)
            </h2>
            <div className="space-y-2.5 text-sm">
              {[
                {
                  id: 'settings',
                  label: '1. Základní nastavení zadání a cílů',
                  done: Boolean(project.mainGoal && project.officialAssignment),
                },
                {
                  id: 'style',
                  label: '2. Profil stylu psaní a eliminace AI frází',
                  done: project.aiPatternsRegistry.length > 0,
                },
                {
                  id: 'outline',
                  label: '3. Strukturovaná osnova práce',
                  done: sortedChapters.length >= 3,
                },
                {
                  id: 'search',
                  label: '4. Vyhledávání ověřených odborných zdrojů',
                  done: sources.length > 0,
                },
                {
                  id: 'library',
                  label: '5. Knihovna zdrojů a syntéza kapitol',
                  done: approvedSources.length > 0,
                },
                {
                  id: 'write',
                  label: '6. Psaní práce s proklikem do pasáží',
                  done: totalMetrics.words > 0,
                },
                {
                  id: 'review',
                  label: '7. Oponentská kontrola a revize',
                  done: reviews.length > 0,
                },
              ].map((step) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => onNavigate(step.id)}
                  className="w-full flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:border-[#4F46E5]/50 hover:bg-slate-50 text-left transition-colors"
                >
                  <span className="text-xs font-medium text-slate-800">{step.label}</span>
                  {step.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Automatický seznam literatury ({actuallyCitedSources.length})
              </h2>
              <BookOpen className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Zahrnuje pouze schválené zdroje skutečně citované v napsaném textu.
            </p>
            {actuallyCitedSources.length === 0 ? (
              <div className="text-xs text-slate-500 flex items-center gap-2 py-2">
                <FileWarning className="w-4 h-4 text-amber-600 shrink-0" />
                V textu kapitol zatím nejsou žádné aktivní citace.
              </div>
            ) : (
              <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {actuallyCitedSources
                  .slice()
                  .sort((a, b) => a.apa7Citation.localeCompare(b.apa7Citation, 'cs'))
                  .map((s) => (
                    <li
                      key={s.id}
                      className="text-xs text-slate-700 leading-relaxed pl-3 -indent-3 border-b border-slate-100 pb-2 last:border-b-0"
                    >
                      {s.apa7Citation}
                    </li>
                  ))}
              </ul>
            )}
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Aktivní závazná pravidla AI: {project.bindingRules.length}</span>
              <button
                type="button"
                onClick={() => onNavigate('rules')}
                className="text-[#4F46E5] font-medium hover:underline inline-flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" />
                Zobrazit pravidla
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
