export type WorkType = 'bakalářská' | 'diplomová' | 'seminární';
export type ExtentUnit = 'normostrany' | 'slova';
export type ChapterStatus = 'planned' | 'draft' | 'review' | 'approved';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type NoteKind = 'personal' | 'supervisor';
export type ReviewSeverity = 'major' | 'recommendation';
export type ReviewStatus = 'open' | 'accepted' | 'rejected';

export interface StyleProfile {
  sentenceLength: string;
  vocabulary: string;
  argumentation: string;
  expertiseLevel: string;
  paragraphTransitions: string;
  sourceIntegration: string;
  introClosingPhrases: string;
  personalReflection: string;
  errorsToAvoid: string[];
  customNotes: string;
  sampleFilenames: string[];
}

export interface AiPatternItem {
  id: string;
  pattern: string;
  exampleBad: string;
  howToAvoid: string;
  sourceTitle: string;
  sourceUrl: string;
}

export interface ThesisProject {
  id: string;
  ownerId: string;
  title: string;
  topic: string;
  workType: WorkType;
  officialAssignment: string;
  mainGoal: string;
  subGoals: string[];
  researchQuestions: string[];
  targetExtentValue: number;
  targetExtentUnit: ExtentUnit;
  citationStandard: string;
  language: string;
  supervisorRequirements: string;
  facultyGuidelinesName: string;
  facultyGuidelinesSummary: string;
  styleProfile: StyleProfile;
  aiPatternsRegistry: AiPatternItem[];
  bindingRules: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Chapter {
  id: string;
  ownerId: string;
  projectId: string;
  order: number;
  parentId: string;
  numberLabel: string;
  title: string;
  purpose: string;
  includeTopics: string;
  excludeTopics: string;
  targetExtent: number;
  continuityNotes: string;
  supervisorNotes: string;
  content: string;
  locked: boolean;
  status: ChapterStatus;
  progressPercent: number;
  synthesisSummary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SourceAnalysis {
  goal: string;
  theoreticalBackground: string;
  sample: string;
  methodology: string;
  mainFindings: string;
  limits: string;
}

export interface SourcePassage {
  id: string;
  page: number;
  section: string;
  paragraph: string;
  quote: string;
  note: string;
}

export interface AcademicSource {
  id: string;
  ownerId: string;
  projectId: string;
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
  approvalStatus: ApprovalStatus;
  summary: string;
  relevanceReason: string;
  recommendedChapters: string[];
  analysis: SourceAnalysis;
  passages: SourcePassage[];
  pdfFilename: string;
  duplicateWarning: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChapterVersion {
  id: string;
  ownerId: string;
  projectId: string;
  chapterId: string;
  chapterTitle: string;
  label: string;
  content: string;
  wordCount: number;
  createdAt?: unknown;
}

export interface ProjectNote {
  id: string;
  ownerId: string;
  projectId: string;
  kind: NoteKind;
  chapterId: string;
  title: string;
  body: string;
  resolved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewFinding {
  id: string;
  ownerId: string;
  projectId: string;
  chapterId: string;
  chapterTitle: string;
  scope: string;
  severity: ReviewSeverity;
  category: string;
  excerpt: string;
  reason: string;
  sourceId: string;
  sourceRefLabel: string;
  sourcePassageQuote: string;
  suggestedFix: string;
  status: ReviewStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OutlineDiagnostic {
  severity: 'warning' | 'info' | 'error';
  area: string;
  message: string;
  suggestion: string;
}

export interface WritingProposal {
  explanation: string;
  proposedText: string;
  indirectInferenceNote: string;
  usedPassages: Array<{
    sourceId: string;
    passageId: string;
    label: string;
    quote: string;
    page: number;
    section: string;
    complianceNote: string;
  }>;
  insufficientSourcesWarning: string;
}
