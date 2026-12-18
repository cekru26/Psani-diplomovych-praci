import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ExternalLink,
  History,
  Lock,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  createVersionDoc,
  updateChapterContent,
  updateChapterLock,
} from '../firebase';
import type {
  AcademicSource,
  Chapter,
  ChapterVersion,
  SourcePassage,
  ThesisProject,
  WritingProposal,
} from '../types';
import {
  countWordsAndNormostrany,
  parseTextWithCitations,
} from '../utils/textMetrics';
import { PdfViewerModal } from './PdfViewerModal';

interface Window6EditorProps {
  uid: string;
  project: ThesisProject;
  chapters: Chapter[];
  sources: AcademicSource[];
  versions: ChapterVersion[];
  activeChapterId: string;
  onSelectChapter: (id: string) => void;
  onStatusMessage: (msg: string) => void;
}

export function Window6Editor({
  uid,
  project,
  chapters,
  sources,
  versions,
  activeChapterId,
  onSelectChapter,
  onStatusMessage,
}: Window6EditorProps) {
  const sortedChapters = chapters.slice().sort((a, b) => a.order - b.order);
  const activeChapter =
    sortedChapters.find((c) => c.id === activeChapterId) || sortedChapters[0] || null;
  const approvedSources = sources.filter((s) => s.approvalStatus === 'approved');

  const [subTab, setSubTab] = useState<'write' | 'synthesis' | 'sources'>('write');
  const [editorMode, setEditorMode] = useState<'inspect' | 'edit'>('inspect');
  const [draftContent, setDraftContent] = useState(activeChapter?.content || '');
  const [selectedText, setSelectedText] = useState('');
  const [aiTab, setAiTab] = useState<'proposals' | 'chat' | 'verify'>('proposals');
  const [chatScope, setChatScope] = useState<'local' | 'global'>('local');
  const [instruction, setInstruction] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [proposal, setProposal] = useState<WritingProposal | null>(null);
  const [chatMessages, setChatMessages] = useState<
    Array<{ role: 'user' | 'assistant'; text: string }>
  >([]);
  const [inspectedCitation, setInspectedCitation] = useState<{
    source: AcademicSource;
    passage: SourcePassage | null;
  } | null>(null);
  const [pdfModal, setPdfModal] = useState<{
    source: AcademicSource;
    passage?: SourcePassage | null;
  } | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  const [showCitePicker, setShowCitePicker] = useState(false);
  const [error, setError] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveTimeoutRef = useRef<number | null>(null);
  const lastSavedContentRef = useRef<string>(activeChapter?.content || '');

  useEffect(() => {
    const content = activeChapter?.content || '';
    setDraftContent(content);
    lastSavedContentRef.current = content;
    setSelectedText('');
    setProposal(null);
    setInspectedCitation(null);
  }, [activeChapter?.id]);

  // Debounced auto-save (>= 1.5s, skipping no-op writes)
  useEffect(() => {
    if (!activeChapter || activeChapter.locked) return;
    if (draftContent === lastSavedContentRef.current) return;

    if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = window.setTimeout(async () => {
      const m = countWordsAndNormostrany(draftContent);
      const targetWords =
        project.targetExtentUnit === 'normostrany'
          ? Math.max(1, activeChapter.targetExtent * 250)
          : Math.max(1, activeChapter.targetExtent);
      const pct = Math.min(100, Math.round((m.words / targetWords) * 100));
      try {
        await updateChapterContent(project.id, activeChapter.id, {
          content: draftContent,
          progressPercent: pct,
          status: activeChapter.status === 'planned' && m.words > 0 ? 'draft' : activeChapter.status,
        });
        lastSavedContentRef.current = draftContent;
        onStatusMessage('Automaticky uloženo');
      } catch {
        // Error surface handled if needed
      }
    }, 1500);

    return () => {
      if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
    };
  }, [draftContent, activeChapter?.id, activeChapter?.locked]);

  const metrics = countWordsAndNormostrany(draftContent);
  const chapterVersions = versions.filter((v) => v.chapterId === activeChapter?.id);

  const handleSaveSnapshot = async (label?: string) => {
    if (!activeChapter) return;
    await createVersionDoc(uid, project.id, {
      chapterId: activeChapter.id,
      chapterTitle: `${activeChapter.numberLabel} ${activeChapter.title}`,
      label: label || `Záloha (${new Date().toLocaleTimeString('cs-CZ')})`,
      content: draftContent,
      wordCount: metrics.words,
    });
    onStatusMessage('Verze kapitoly uložena do historie');
  };

  const handleRunAi = async (
    customInstruction?: string,
    forcedMode?: 'proposal' | 'chat' | 'verify'
  ) => {
    if (!activeChapter) return;
    const promptToSend = (customInstruction ?? instruction).trim();
    if (!promptToSend) return;

    const effectiveMode =
      forcedMode ?? (aiTab === 'chat' ? 'chat' : aiTab === 'verify' ? 'verify' : 'proposal');

    if (activeChapter.locked && effectiveMode === 'proposal') {
      setError('Kapitola je uzamčená. AI nesmí měnit schválenou část.');
      return;
    }

    setError('');
    setLoadingAi(true);
    try {
      if (effectiveMode === 'chat') {
        setChatMessages((prev) => [...prev, { role: 'user', text: promptToSend }]);
        setInstruction('');
      }

      const resp = await fetch('/api/ai/writing-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project,
          chapters: sortedChapters,
          sources: approvedSources,
          activeChapter: { ...activeChapter, content: draftContent },
          selectedText: selectedText.trim() || undefined,
          instruction: promptToSend,
          mode: effectiveMode,
          chatScope,
        }),
      });
      const data = (await resp.json()) as {
        proposal?: WritingProposal;
        reply?: string;
        error?: string;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.error || 'AI asistent vrátil chybu.');
      }

      if (effectiveMode === 'chat') {
        setChatMessages((prev) => [...prev, { role: 'assistant', text: data.reply || '' }]);
      } else if (data.proposal) {
        setProposal(data.proposal);
        setAiTab(effectiveMode === 'verify' ? 'verify' : 'proposals');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Požadavek na AI selhal.');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleAcceptProposal = async () => {
    if (!proposal || !activeChapter || activeChapter.locked) return;
    await handleSaveSnapshot('Před přijetím návrhu AI');

    let nextContent = draftContent;
    if (selectedText.trim() && draftContent.includes(selectedText.trim())) {
      nextContent = draftContent.replace(selectedText.trim(), proposal.proposedText);
    } else if (!draftContent.trim()) {
      nextContent = proposal.proposedText;
    } else {
      nextContent = `${draftContent.trim()}\n\n${proposal.proposedText}`;
    }

    setDraftContent(nextContent);
    lastSavedContentRef.current = nextContent;
    const m = countWordsAndNormostrany(nextContent);
    const targetWords =
      project.targetExtentUnit === 'normostrany'
        ? Math.max(1, activeChapter.targetExtent * 250)
        : Math.max(1, activeChapter.targetExtent);
    await updateChapterContent(project.id, activeChapter.id, {
      content: nextContent,
      progressPercent: Math.min(100, Math.round((m.words / targetWords) * 100)),
      status: activeChapter.status === 'planned' ? 'draft' : activeChapter.status,
    });
    setProposal(null);
    setSelectedText('');
    onStatusMessage('Návrh úpravy přijat a uložen');
  };

  const handleInsertCitation = (source: AcademicSource, passage: SourcePassage | null) => {
    const firstAuthor = source.authors.split(',')[0].trim() || source.title.slice(0, 20);
    const pagePart = passage ? `, s. ${passage.page}` : '';
    const marker = `[[cite:${source.id}:${passage?.id || 'general'}|${firstAuthor}, ${source.year}${pagePart}]]`;
    const next = draftContent ? `${draftContent} ${marker}` : marker;
    setDraftContent(next);
    setShowCitePicker(false);
    onStatusMessage('Citace s odkazem na pasáž vložena');
  };

  const handleOpenCitation = (sourceId: string, passageId: string) => {
    const source = sources.find((s) => s.id === sourceId);
    if (!source) return;
    const passage = source.passages.find((p) => p.id === passageId) || source.passages[0] || null;
    setInspectedCitation({ source, passage });
  };

  const paragraphs = draftContent.split(/\n{2,}/).filter((p) => p.trim().length > 0);

  return (
    <div className="h-[calc(100vh-56px)] flex flex-col bg-[#F8F8FA]">
      {/* Sub-navigation bar inside Window 6 matching IMG-20261216-WA0004_1 */}
      <div className="bg-white border-b border-slate-200 px-5 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('write')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'write'
                ? 'bg-white text-[#3730A3] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Psaní práce
          </button>
          <button
            type="button"
            onClick={() => setSubTab('synthesis')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'synthesis'
                ? 'bg-white text-[#3730A3] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Syntéza zdrojů pro kapitolu
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sources')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'sources'
                ? 'bg-white text-[#3730A3] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Přehled zdrojů ({approvedSources.length})
          </button>
        </div>

        {activeChapter && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowVersions((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              Historie verzí ({chapterVersions.length})
            </button>
            <button
              type="button"
              onClick={async () => {
                const nextLocked = !activeChapter.locked;
                await updateChapterLock(
                  project.id,
                  activeChapter.id,
                  nextLocked,
                  nextLocked ? 'approved' : 'draft'
                );
                onStatusMessage(
                  nextLocked
                    ? 'Kapitola uzamčena – chráněna před zásahy AI'
                    : 'Kapitola odemčena'
                );
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                activeChapter.locked
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {activeChapter.locked ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Uzamčeno
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  Uzamknout
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {subTab === 'synthesis' ? (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Syntéza schválených zdrojů pro: {activeChapter?.numberLabel} {activeChapter?.title}
            </h2>
            <p className="text-xs text-slate-500">
              Syntézu můžete vygenerovat nebo obnovit v Okně 5 – Knihovna zdrojů.
            </p>
            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
              {activeChapter?.synthesisSummary ||
                'Pro tuto kapitolu zatím nebyla vytvořena syntéza zdrojů.'}
            </div>
          </div>
        </div>
      ) : subTab === 'sources' ? (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-4xl mx-auto space-y-3">
            {approvedSources.map((s) => (
              <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{s.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{s.apa7Citation}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPdfModal({ source: s, passage: s.passages[0] || null })}
                    className="px-2.5 py-1 text-xs font-medium text-[#4F46E5] bg-[#4F46E5]/10 rounded-md whitespace-nowrap"
                  >
                    Zobrazit pasáže ({s.passages.length})
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* 3-Panel Writing Workspace */
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT PANEL: Outline & Chapter Info */}
          <aside className="lg:col-span-3 border-r border-slate-200 bg-white flex flex-col overflow-y-auto p-4 space-y-5">
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-2">Osnova práce</div>
              <div className="space-y-1">
                {sortedChapters.map((ch) => {
                  const isSub = Boolean(ch.parentId) || ch.numberLabel.includes('.');
                  const active = activeChapter?.id === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onSelectChapter(ch.id)}
                      className={`w-full flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg text-left text-xs transition-colors ${
                        isSub ? 'pl-5' : 'font-medium'
                      } ${
                        active
                          ? 'bg-[#4F46E5]/10 text-[#3730A3] font-semibold'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">
                        {ch.numberLabel} {ch.title}
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        {ch.locked && <Lock className="w-3 h-3 text-emerald-600" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeChapter && (
              <div className="border-t border-slate-200 pt-4 space-y-3">
                <div className="text-xs font-semibold text-slate-900">
                  Informace o kapitole {activeChapter.numberLabel}
                </div>
                <div className="text-xs space-y-2 text-slate-600">
                  <div>
                    <span className="font-semibold text-slate-700">Účel: </span>
                    {activeChapter.purpose || 'Neuveden'}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Cílový rozsah: </span>
                    <span className="tabular-nums">
                      {activeChapter.targetExtent}{' '}
                      {project.targetExtentUnit === 'normostrany' ? 'NS' : 'slov'}
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-700">Rozpracováno</span>
                      <span className="tabular-nums font-medium">{activeChapter.progressPercent} %</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#4F46E5] rounded-full"
                        style={{ width: `${activeChapter.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </aside>

          {/* CENTER PANEL: Rich Editor + Clickable Citation Passages */}
          <main className="lg:col-span-5 border-r border-slate-200 bg-white flex flex-col overflow-hidden relative">
            {/* Formatting / Mode Toolbar */}
            <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setEditorMode('inspect')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    editorMode === 'inspect'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Proklikávání citací
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('edit')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    editorMode === 'edit'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Úprava textu
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCitePicker((v) => !v)}
                  disabled={activeChapter?.locked}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#4F46E5]" />
                  Vložit citaci
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSnapshot()}
                  disabled={!activeChapter}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                >
                  Uložit verzi
                </button>
              </div>
            </div>

            {/* Citation Picker Dropdown */}
            {showCitePicker && (
              <div className="p-3 bg-slate-50 border-b border-slate-200 max-h-56 overflow-y-auto space-y-2 shrink-0">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Vyberte schválený zdroj a pasáž ke vložení</span>
                  <button
                    type="button"
                    onClick={() => setShowCitePicker(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {approvedSources.length === 0 ? (
                  <p className="text-xs text-slate-500">Nemáte žádné schválené zdroje.</p>
                ) : (
                  approvedSources.map((src) => (
                    <div key={src.id} className="p-2 bg-white border border-slate-200 rounded-lg space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-900 truncate">
                          {src.authors} ({src.year}) — {src.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleInsertCitation(src, src.passages[0] || null)}
                          className="text-[11px] font-medium text-[#4F46E5] hover:underline shrink-0"
                        >
                          Vložit citaci
                        </button>
                      </div>
                      {src.passages.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleInsertCitation(src, p)}
                          className="w-full text-left text-[11px] text-slate-600 hover:bg-slate-50 p-1 rounded"
                        >
                          str. {p.page} ({p.section}): „{p.quote.slice(0, 95)}…“
                        </button>
                      ))}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Editor Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {!activeChapter ? (
                <p className="text-sm text-slate-500">Vyberte kapitolu v osnově vlevo.</p>
              ) : (
                <>
                  <h2 className="text-lg font-bold text-slate-900">
                    {activeChapter.numberLabel} {activeChapter.title}
                  </h2>

                  {activeChapter.locked && (
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      Kapitola je uzamčená. Úpravy jsou zablokovány, dokud ji neodemknete.
                    </div>
                  )}

                  {editorMode === 'edit' ? (
                    <textarea
                      ref={textareaRef}
                      value={draftContent}
                      disabled={activeChapter.locked}
                      onChange={(e) => setDraftContent(e.target.value)}
                      onSelect={() => {
                        const el = textareaRef.current;
                        if (!el) return;
                        const sel = el.value.slice(el.selectionStart, el.selectionEnd).trim();
                        if (sel.length > 0) setSelectedText(sel);
                      }}
                      rows={18}
                      className="w-full min-h-[420px] p-3 text-sm text-slate-800 leading-relaxed border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 font-serif"
                      placeholder="Začněte psát kapitolu nebo označte větu/odstavec pro návrh úpravy od AI asistenta..."
                    />
                  ) : (
                    <div
                      className="space-y-4 text-sm text-slate-800 leading-[1.75] font-serif"
                      onMouseUp={() => {
                        const sel = window.getSelection()?.toString().trim() || '';
                        if (sel.length > 4) setSelectedText(sel);
                      }}
                    >
                      {paragraphs.length === 0 ? (
                        <div className="py-10 text-center text-slate-400 font-sans text-xs">
                          Kapitola je zatím prázdná. Přepněte na „Úprava textu“ nebo požádejte AI o návrh
                          úvodního odstavce v pravém panelu.
                        </div>
                      ) : (
                        paragraphs.map((para, idx) => {
                          const segments = parseTextWithCitations(para);
                          return (
                            <p key={idx}>
                              {segments.map((seg, sIdx) =>
                                seg.type === 'citation' && seg.sourceId ? (
                                  <button
                                    key={sIdx}
                                    type="button"
                                    onClick={() =>
                                      handleOpenCitation(
                                        seg.sourceId!,
                                        seg.passageId || 'general'
                                      )
                                    }
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 mx-0.5 rounded bg-[#4F46E5]/10 text-[#3730A3] hover:bg-[#4F46E5]/20 font-sans text-xs font-medium transition-colors"
                                    title="Zobrazit originální pasáž zdroje"
                                  >
                                    ({seg.label})
                                    <ExternalLink className="w-3 h-3" />
                                  </button>
                                ) : (
                                  <span key={sIdx}>{seg.content}</span>
                                )
                              )}
                            </p>
                          );
                        })
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Floating Citation Passage Popover (matches IMG_4331 + IMG-20261216-WA0004_1) */}
            {inspectedCitation && (
              <div className="absolute bottom-12 right-4 left-4 sm:left-auto sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl p-4 z-20 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Zdrojová pasáž</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {inspectedCitation.source.pdfFilename || inspectedCitation.source.title}
                    </div>
                    {inspectedCitation.passage && (
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Strana {inspectedCitation.passage.page} ·{' '}
                        {inspectedCitation.passage.section} ·{' '}
                        {inspectedCitation.passage.paragraph}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedCitation(null)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                    aria-label="Zavřít detail pasáže"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {inspectedCitation.passage ? (
                  <blockquote className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200/80 text-xs text-slate-800 font-serif leading-relaxed">
                    „{inspectedCitation.passage.quote}“
                  </blockquote>
                ) : (
                  <p className="text-xs text-slate-600">{inspectedCitation.source.summary}</p>
                )}

                <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Tvrzení je podloženo ověřenou pasáží zdroje.
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setPdfModal({
                      source: inspectedCitation.source,
                      passage: inspectedCitation.passage,
                    })
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Otevřít PDF (str. {inspectedCitation.passage?.page || 1})
                </button>
              </div>
            )}

            {/* Word & Normostrany Footer */}
            <div className="px-5 py-2 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500 tabular-nums shrink-0">
              <span>
                {selectedText
                  ? `Označeno: ${selectedText.split(/\s+/).length} slov`
                  : 'Pro cílenou úpravu označte větu nebo odstavec'}
              </span>
              <span>
                {metrics.words.toLocaleString('cs-CZ')} slov (≈ {metrics.normostrany} normostrany)
              </span>
            </div>
          </main>

          {/* RIGHT PANEL: AI Assistant (Proposals / Chat / Verify) */}
          <aside className="lg:col-span-4 bg-white flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <Sparkles className="w-4 h-4 text-[#4F46E5]" />
                AI asistent
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                {(
                  [
                    { id: 'proposals', label: 'Návrhy úprav' },
                    { id: 'chat', label: 'Chat' },
                    { id: 'verify', label: 'Ověření' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAiTab(t.id)}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      aiTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="mx-4 mt-3 p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                {error}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {selectedText && (
                <div className="p-2.5 rounded-lg bg-[#4F46E5]/5 border border-[#4F46E5]/20 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#3730A3]">
                    <span>Označený úsek textu</span>
                    <button
                      type="button"
                      onClick={() => setSelectedText('')}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      Zrušit výběr
                    </button>
                  </div>
                  <p className="text-xs text-slate-700 line-clamp-3 italic">„{selectedText}“</p>
                </div>
              )}

              {/* Quick selection actions */}
              {aiTab !== 'chat' && (
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Přeformulovat podle mého stylu',
                    'Rozvést argumentaci ze schválených zdrojů',
                    'Propojit poznatky více autorů',
                    'Zkrátit odstavec',
                    'Ověřit tvrzení ve zdrojích',
                    'Zlepšit návaznost',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={loadingAi}
                      onClick={() =>
                        handleRunAi(
                          preset,
                          preset === 'Ověřit tvrzení ve zdrojích' ? 'verify' : 'proposal'
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-colors disabled:opacity-50"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              )}

              {aiTab === 'chat' ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                    <button
                      type="button"
                      onClick={() => setChatScope('local')}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded ${
                        chatScope === 'local' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Lokální (kapitola)
                    </button>
                    <button
                      type="button"
                      onClick={() => setChatScope('global')}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded ${
                        chatScope === 'global'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Globální (celá práce)
                    </button>
                  </div>

                  {chatMessages.length === 0 ? (
                    <div className="text-xs text-slate-500 py-6 text-center space-y-2">
                      <MessageSquare className="w-6 h-6 text-slate-300 mx-auto" />
                      <p>
                        Zeptejte se ke struktuře kapitoly nebo celé práce. AI zná obsah všech
                        kapitol i schválené zdroje.
                      </p>
                    </div>
                  ) : (
                    chatMessages.map((m, idx) => (
                      <div
                        key={idx}
                        className={`p-3 rounded-lg text-xs leading-relaxed whitespace-pre-wrap ${
                          m.role === 'user'
                            ? 'bg-slate-100 text-slate-900 ml-6'
                            : 'bg-[#4F46E5]/5 border border-[#4F46E5]/15 text-slate-800 mr-4'
                        }`}
                      >
                        {m.text}
                      </div>
                    ))
                  )}
                </div>
              ) : proposal ? (
                <div className="border border-slate-200 rounded-xl p-3.5 space-y-3 bg-slate-50/50">
                  <div className="text-xs font-semibold text-slate-900">Návrh úpravy</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{proposal.explanation}</p>

                  {proposal.insufficientSourcesWarning && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{proposal.insufficientSourcesWarning}</span>
                    </div>
                  )}

                  {proposal.proposedText && (
                    <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 leading-relaxed font-serif whitespace-pre-wrap">
                      {proposal.proposedText}
                    </div>
                  )}

                  {proposal.indirectInferenceNote && (
                    <div className="text-[11px] text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200">
                      <span className="font-semibold text-slate-800">Zdůvodnění závěru: </span>
                      {proposal.indirectInferenceNote}
                    </div>
                  )}

                  {proposal.usedPassages.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-700">
                        Použité pasáže zdrojů ({proposal.usedPassages.length})
                      </div>
                      {proposal.usedPassages.map((up, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handleOpenCitation(up.sourceId, up.passageId)}
                          className="w-full text-left p-2 bg-white border border-slate-200 rounded-lg hover:border-[#4F46E5]/50 text-[11px] space-y-0.5"
                        >
                          <div className="font-semibold text-[#3730A3] flex items-center justify-between">
                            <span>
                              {up.label} · str. {up.page}
                            </span>
                            <ExternalLink className="w-3 h-3" />
                          </div>
                          <div className="text-slate-600 line-clamp-2 italic">„{up.quote}“</div>
                        </button>
                      ))}
                    </div>
                  )}

                  {!activeChapter?.locked && proposal.proposedText && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleAcceptProposal}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Přijmout návrh
                      </button>
                      <button
                        type="button"
                        onClick={() => setProposal(null)}
                        className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                      >
                        <X className="w-3.5 h-3.5" />
                        Odmítnout
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-500 py-6 text-center leading-relaxed">
                  Vyberte větu nebo odstavec v editoru a zadejte pokyn níže. AI nikdy nepřepisuje
                  text bez vašeho souhlasu – vždy zobrazí návrh úpravy s odkazy na pasáže zdrojů.
                </div>
              )}
            </div>

            {/* Prompt Input */}
            <div className="p-3 border-t border-slate-200 bg-slate-50 shrink-0">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleRunAi();
                    }
                  }}
                  placeholder={
                    aiTab === 'chat'
                      ? 'Zeptejte se ke kapitole nebo práci...'
                      : 'Zadejte pokyn pro označený text nebo kapitolu...'
                  }
                  className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
                />
                <button
                  type="button"
                  onClick={() => handleRunAi()}
                  disabled={loadingAi || !instruction.trim()}
                  className="px-3 py-2 bg-[#4F46E5] text-white rounded-lg hover:bg-[#4338CA] disabled:opacity-50"
                  aria-label="Odeslat požadavek"
                >
                  {loadingAi ? (
                    <span className="text-xs">...</span>
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Version History Drawer */}
      {showVersions && activeChapter && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/40 flex justify-end"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white h-full border-l border-slate-200 p-5 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Historie verzí — {activeChapter.numberLabel} {activeChapter.title}
              </h3>
              <button
                type="button"
                onClick={() => setShowVersions(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3">
              {chapterVersions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Zatím nejsou uloženy žádné verze této kapitoly.
                </p>
              ) : (
                chapterVersions.map((v) => (
                  <div key={v.id} className="p-3 border border-slate-200 rounded-lg space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{v.label}</span>
                      <span className="text-slate-500 tabular-nums">{v.wordCount} slov</span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-3">{v.content}</p>
                    <button
                      type="button"
                      disabled={activeChapter.locked}
                      onClick={async () => {
                        setDraftContent(v.content);
                        lastSavedContentRef.current = v.content;
                        await updateChapterContent(project.id, activeChapter.id, {
                          content: v.content,
                          progressPercent: activeChapter.progressPercent,
                          status: activeChapter.status,
                        });
                        setShowVersions(false);
                        onStatusMessage('Verze obnovena');
                      }}
                      className="px-2.5 py-1 text-xs font-medium text-[#4F46E5] bg-[#4F46E5]/10 rounded-md hover:bg-[#4F46E5]/20 disabled:opacity-50"
                    >
                      Obnovit tuto verzi
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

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
