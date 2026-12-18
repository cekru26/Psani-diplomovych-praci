import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Download,
  Feather,
  Fingerprint,
  FolderKanban,
  GraduationCap,
  Home,
  ListTree,
  LogOut,
  Menu,
  MessageSquareText,
  PenLine,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  StickyNote,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  BindingRulesView,
  NotesView,
  ProgressView,
} from './components/NotesProgressViews';
import { OverviewView } from './components/OverviewView';
import { ReviewView } from './components/ReviewView';
import { Window1Settings } from './components/Window1Settings';
import { Window2Style } from './components/Window2Style';
import { Window3Outline } from './components/Window3Outline';
import { Window4Search } from './components/Window4Search';
import { Window5Library } from './components/Window5Library';
import { Window6Editor } from './components/Window6Editor';
import {
  auth,
  db,
  ensureUserProfile,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './firebase';
import type {
  AcademicSource,
  Chapter,
  ChapterVersion,
  ProjectNote,
  ReviewFinding,
  ThesisProject,
  WorkType,
} from './types';
import { createBlankProject, seedSampleThesisProject } from './utils/starterProject';

type NavTab =
  | 'overview'
  | 'settings'
  | 'style'
  | 'outline'
  | 'search'
  | 'library'
  | 'write'
  | 'review'
  | 'notes'
  | 'supervisor'
  | 'progress'
  | 'rules';

function ThesisAppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState('');

  const [projects, setProjects] = useState<ThesisProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [activeProjectId, setActiveProjectId] = useState<string>('');

  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [sources, setSources] = useState<AcademicSource[]>([]);
  const [versions, setVersions] = useState<ChapterVersion[]>([]);
  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [reviews, setReviews] = useState<ReviewFinding[]>([]);

  const [activeTab, setActiveTab] = useState<NavTab>('write');
  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Uloženo');
  const [exporting, setExporting] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newType, setNewType] = useState<WorkType>('diplomová');
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        await ensureUserProfile(u.uid, u.email || '', u.displayName || 'Autor');
      } else {
        setProjects([]);
        setProjectsLoading(false);
      }
    });
    return unsub;
  }, []);

  // Load user's projects
  useEffect(() => {
    if (!authReady || !user) return;
    setProjectsLoading(true);
    const path = 'projects';
    const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as Omit<ThesisProject, 'id'>),
          id: d.id,
        }));
        setProjects(list);
        setProjectsLoading(false);
        if (list.length > 0 && !list.some((p) => p.id === activeProjectId)) {
          setActiveProjectId(list[0].id);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [authReady, user?.uid]);

  const activeProject = projects.find((p) => p.id === activeProjectId) || null;

  // Load subcollections for active project
  useEffect(() => {
    if (!authReady || !user || !activeProjectId) {
      setChapters([]);
      setSources([]);
      setVersions([]);
      setNotes([]);
      setReviews([]);
      return;
    }

    const uid = user.uid;

    const unsubChapters = onSnapshot(
      query(
        collection(db, 'projects', activeProjectId, 'chapters'),
        where('ownerId', '==', uid),
        limit(100)
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as Omit<Chapter, 'id'>),
          id: d.id,
        }));
        setChapters(list);
        if (list.length > 0 && !list.some((c) => c.id === activeChapterId)) {
          const sorted = list.slice().sort((a, b) => a.order - b.order);
          const withContent = sorted.find((c) => c.content.trim().length > 0);
          setActiveChapterId((withContent || sorted[0]).id);
        }
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `projects/${activeProjectId}/chapters`)
    );

    const unsubSources = onSnapshot(
      query(
        collection(db, 'projects', activeProjectId, 'sources'),
        where('ownerId', '==', uid),
        limit(100)
      ),
      (snap) => {
        setSources(
          snap.docs.map((d) => ({ ...(d.data() as Omit<AcademicSource, 'id'>), id: d.id }))
        );
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `projects/${activeProjectId}/sources`)
    );

    const unsubVersions = onSnapshot(
      query(
        collection(db, 'projects', activeProjectId, 'versions'),
        where('ownerId', '==', uid),
        limit(60)
      ),
      (snap) => {
        setVersions(
          snap.docs.map((d) => ({ ...(d.data() as Omit<ChapterVersion, 'id'>), id: d.id }))
        );
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `projects/${activeProjectId}/versions`)
    );

    const unsubNotes = onSnapshot(
      query(
        collection(db, 'projects', activeProjectId, 'notes'),
        where('ownerId', '==', uid),
        limit(100)
      ),
      (snap) => {
        setNotes(
          snap.docs.map((d) => ({ ...(d.data() as Omit<ProjectNote, 'id'>), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `projects/${activeProjectId}/notes`)
    );

    const unsubReviews = onSnapshot(
      query(
        collection(db, 'projects', activeProjectId, 'reviews'),
        where('ownerId', '==', uid),
        limit(100)
      ),
      (snap) => {
        setReviews(
          snap.docs.map((d) => ({ ...(d.data() as Omit<ReviewFinding, 'id'>), id: d.id }))
        );
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `projects/${activeProjectId}/reviews`)
    );

    return () => {
      unsubChapters();
      unsubSources();
      unsubVersions();
      unsubNotes();
      unsubReviews();
    };
  }, [authReady, user?.uid, activeProjectId]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Přihlášení se nezdařilo.');
    }
  };

  const handleExportDocx = async () => {
    if (!activeProject) return;
    setExporting(true);
    try {
      const resp = await fetch('/api/export/docx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: activeProject,
          chapters,
          sources: sources.filter((s) => s.approvalStatus === 'approved'),
        }),
      });
      if (!resp.ok) throw new Error('Export do Wordu selhal.');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeProject.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40)}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage('Dokument .docx stažen');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Export selhal');
    } finally {
      setExporting(false);
    }
  };

  const handleCreateBlank = async () => {
    if (!user || !newTitle.trim()) return;
    const id = await createBlankProject(user.uid, newTitle.trim(), newType, newTopic.trim());
    setActiveProjectId(id);
    setShowNewModal(false);
    setNewTitle('');
    setNewTopic('');
    setActiveTab('settings');
  };

  const handleSeedSample = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      const id = await seedSampleThesisProject(user.uid);
      setActiveProjectId(id);
      setActiveTab('write');
    } finally {
      setSeeding(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F8FA] flex items-center justify-center text-sm text-slate-600">
        Inicializuji pracovní prostředí ThesisAI...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#241E42] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl p-8 shadow-2xl space-y-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#4F46E5] text-white">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">ThesisAI</h1>
              <p className="text-xs text-slate-500">
                Akademický ateliér pro diplomové a seminární práce
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            Přihlaste se účtem Google pro bezpečné ukládání zadání, profilu stylu psaní, knihovny
            PDF zdrojů s čísly stran, verzí kapitol a oponentské revize.
          </p>

          {authError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            className="w-full py-2.5 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold rounded-xl transition-colors"
          >
            Přihlásit se přes Google
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: NavTab; label: string; icon: typeof Home; badge?: number }> = [
    { id: 'overview', label: 'Přehled projektu', icon: Home },
    { id: 'settings', label: '1. Základní nastavení', icon: Settings },
    { id: 'style', label: '2. Můj styl psaní', icon: Fingerprint },
    { id: 'outline', label: '3. Osnova práce', icon: ListTree },
    { id: 'search', label: '4. Vyhledávání zdrojů', icon: Search },
    { id: 'library', label: '5. Knihovna zdrojů', icon: BookOpen },
    { id: 'write', label: '6. Psaní práce', icon: PenLine },
    {
      id: 'review',
      label: 'Kontrola a revize',
      icon: ShieldCheck,
      badge: reviews.filter((r) => r.status === 'open').length || undefined,
    },
  ];

  const secondaryItems: Array<{ id: NavTab; label: string; icon: typeof StickyNote }> = [
    { id: 'notes', label: 'Poznámky', icon: StickyNote },
    { id: 'supervisor', label: 'Připomínky vedoucího', icon: MessageSquareText },
    { id: 'progress', label: 'Evidence pokroku', icon: BarChart3 },
    { id: 'rules', label: 'Závazná pravidla AI', icon: ShieldAlert },
  ];

  return (
    <div className="min-h-screen flex bg-[#F8F8FA] text-slate-900">
      {/* Left Sidebar (matching IMG-20261216-WA0004_1) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#241E42] text-slate-100 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-[#6D5EF6] text-white">
              <Feather className="w-4 h-4" />
            </div>
            <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
              ThesisAI
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-300 hover:text-white"
            aria-label="Zavřít menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#6D5EF6]/25 text-white border border-[#8B7FF8]/40'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="text-[11px] tabular-nums text-amber-300 font-semibold">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="my-3 border-t border-white/10" />

          {secondaryItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#6D5EF6]/25 text-white border border-[#8B7FF8]/40'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 text-xs shrink-0">
          <div className="flex items-center justify-between gap-2 text-slate-300">
            <span className="truncate">{user.displayName || user.email}</span>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="p-1.5 rounded-md hover:bg-white/10 text-slate-300 hover:text-white shrink-0"
              title="Odhlásit se"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (3 zones: Project selector + Status/Export) */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Otevřít menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {projects.length > 0 && (
              <select
                value={activeProjectId}
                onChange={(e) => setActiveProjectId(e.target.value)}
                className="text-sm font-semibold text-slate-900 bg-transparent border border-slate-200 rounded-lg px-3 py-1.5 max-w-[260px] sm:max-w-md truncate focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.workType === 'diplomová'
                      ? 'Diplomová práce'
                      : p.workType === 'bakalářská'
                      ? 'Bakalářská práce'
                      : 'Seminární práce'}{' '}
                    – {p.title}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Nová práce
            </button>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              {statusMessage}
            </span>

            {activeProject && (
              <button
                type="button"
                onClick={handleExportDocx}
                disabled={exporting}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                {exporting ? 'Exportuji...' : 'Export do Wordu'}
              </button>
            )}
          </div>
        </header>

        {/* Viewport */}
        <div className="flex-1 overflow-y-auto">
          {projectsLoading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Načítám vaše projekty...
            </div>
          ) : !activeProject ? (
            <div className="max-w-2xl mx-auto my-12 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-5">
              <FolderKanban className="w-10 h-10 text-[#4F46E5] mx-auto" />
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold text-slate-900">
                  Vítejte v akademickém ateliéru ThesisAI
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Vytvořte si vlastní diplomovou, bakalářskou nebo seminární práci od zadání po
                  oponentskou kontrolu, nebo si nejprve vyzkoušejte předpřipravenou ukázkovou práci.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#4F46E5] rounded-xl hover:bg-[#4338CA]"
                >
                  <Plus className="w-4 h-4" />
                  Vytvořit novou práci
                </button>
                <button
                  type="button"
                  onClick={handleSeedSample}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 disabled:opacity-60"
                >
                  {seeding
                    ? 'Vytvářím ukázkový projekt...'
                    : 'Načíst ukázkovou diplomovou práci'}
                </button>
              </div>
            </div>
          ) : activeTab === 'overview' ? (
            <OverviewView
              project={activeProject}
              chapters={chapters}
              sources={sources}
              notes={notes}
              reviews={reviews}
              onNavigate={(tab) => setActiveTab(tab as NavTab)}
              onSelectChapterAndWrite={(chId) => {
                setActiveChapterId(chId);
                setActiveTab('write');
              }}
            />
          ) : activeTab === 'settings' ? (
            <Window1Settings project={activeProject} onStatusMessage={setStatusMessage} />
          ) : activeTab === 'style' ? (
            <Window2Style project={activeProject} onStatusMessage={setStatusMessage} />
          ) : activeTab === 'outline' ? (
            <Window3Outline
              uid={user.uid}
              project={activeProject}
              chapters={chapters}
              onStatusMessage={setStatusMessage}
            />
          ) : activeTab === 'search' ? (
            <Window4Search
              uid={user.uid}
              project={activeProject}
              chapters={chapters}
              sources={sources}
              onStatusMessage={setStatusMessage}
            />
          ) : activeTab === 'library' ? (
            <Window5Library
              uid={user.uid}
              project={activeProject}
              chapters={chapters}
              sources={sources}
              onStatusMessage={setStatusMessage}
            />
          ) : activeTab === 'write' ? (
            <Window6Editor
              uid={user.uid}
              project={activeProject}
              chapters={chapters}
              sources={sources}
              versions={versions}
              activeChapterId={activeChapterId}
              onSelectChapter={setActiveChapterId}
              onStatusMessage={setStatusMessage}
            />
          ) : activeTab === 'review' ? (
            <ReviewView
              uid={user.uid}
              project={activeProject}
              chapters={chapters}
              sources={sources}
              reviews={reviews}
              onStatusMessage={setStatusMessage}
            />
          ) : activeTab === 'notes' ? (
            <NotesView
              uid={user.uid}
              project={activeProject}
              chapters={chapters}
              notes={notes}
              kind="personal"
              onStatusMessage={setStatusMessage}
            />
          ) : activeTab === 'supervisor' ? (
            <NotesView
              uid={user.uid}
              project={activeProject}
              chapters={chapters}
              notes={notes}
              kind="supervisor"
              onStatusMessage={setStatusMessage}
            />
          ) : activeTab === 'progress' ? (
            <ProgressView project={activeProject} chapters={chapters} sources={sources} />
          ) : (
            <BindingRulesView project={activeProject} onStatusMessage={setStatusMessage} />
          )}
        </div>
      </div>

      {/* Create New Project Modal */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Nová závěrečná nebo seminární práce</h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Typ práce</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as WorkType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="diplomová">Diplomová práce</option>
                  <option value="bakalářská">Bakalářská práce</option>
                  <option value="seminární">Seminární práce</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Název práce</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Např. Vliv digitálních technologií na pozornost žáků"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Téma</label>
                <input
                  type="text"
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="Krátký popis zkoumaného problému"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Zrušit
              </button>
              <button
                type="button"
                onClick={handleCreateBlank}
                disabled={!newTitle.trim()}
                className="px-4 py-2 text-xs font-medium text-white bg-[#4F46E5] rounded-lg hover:bg-[#4338CA] disabled:opacity-50"
              >
                Vytvořit projekt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThesisAppShell />
    </ErrorBoundary>
  );
}
