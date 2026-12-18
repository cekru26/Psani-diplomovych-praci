import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  AcademicSource,
  Chapter,
  ChapterVersion,
  ProjectNote,
  ReviewFinding,
  ThesisProject,
} from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase Firestore je offline – zkontrolujte konfiguraci.');
    }
  }
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        uid,
        email: (email || '').slice(0, 254),
        displayName: (displayName || 'Student').slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    // If update fails due to createdAt immutability on existing profile, update only allowed fields
    try {
      await updateDoc(doc(db, 'users', uid), {
        email: (email || '').slice(0, 254),
        displayName: (displayName || 'Student').slice(0, 160),
        updatedAt: serverTimestamp(),
      });
    } catch {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function createProjectDoc(
  uid: string,
  data: Omit<ThesisProject, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = 'projects';
  try {
    const ref = await addDoc(collection(db, 'projects'), {
      ...data,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProjectAssignment(
  projectId: string,
  patch: Pick<
    ThesisProject,
    | 'title'
    | 'topic'
    | 'workType'
    | 'officialAssignment'
    | 'mainGoal'
    | 'subGoals'
    | 'researchQuestions'
    | 'targetExtentValue'
    | 'targetExtentUnit'
    | 'citationStandard'
    | 'language'
    | 'supervisorRequirements'
    | 'facultyGuidelinesName'
    | 'facultyGuidelinesSummary'
  >
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProjectStyleAndPatterns(
  projectId: string,
  patch: Pick<ThesisProject, 'styleProfile' | 'aiPatternsRegistry'>
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProjectBindingRules(
  projectId: string,
  bindingRules: string[]
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      bindingRules,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createChapterDoc(
  uid: string,
  projectId: string,
  data: Omit<Chapter, 'id' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `projects/${projectId}/chapters`;
  try {
    const ref = await addDoc(collection(db, 'projects', projectId, 'chapters'), {
      ...data,
      ownerId: uid,
      projectId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChapterOutline(
  projectId: string,
  chapterId: string,
  patch: Pick<
    Chapter,
    | 'order'
    | 'parentId'
    | 'numberLabel'
    | 'title'
    | 'purpose'
    | 'includeTopics'
    | 'excludeTopics'
    | 'targetExtent'
    | 'continuityNotes'
    | 'supervisorNotes'
  >
): Promise<void> {
  const path = `projects/${projectId}/chapters/${chapterId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'chapters', chapterId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateChapterContent(
  projectId: string,
  chapterId: string,
  patch: Pick<Chapter, 'content' | 'progressPercent' | 'status'>
): Promise<void> {
  const path = `projects/${projectId}/chapters/${chapterId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'chapters', chapterId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateChapterLock(
  projectId: string,
  chapterId: string,
  locked: boolean,
  status: Chapter['status']
): Promise<void> {
  const path = `projects/${projectId}/chapters/${chapterId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'chapters', chapterId), {
      locked,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateChapterSynthesis(
  projectId: string,
  chapterId: string,
  synthesisSummary: string
): Promise<void> {
  const path = `projects/${projectId}/chapters/${chapterId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'chapters', chapterId), {
      synthesisSummary,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChapterDoc(projectId: string, chapterId: string): Promise<void> {
  const path = `projects/${projectId}/chapters/${chapterId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'chapters', chapterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSourceDoc(
  uid: string,
  projectId: string,
  data: Omit<AcademicSource, 'id' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `projects/${projectId}/sources`;
  try {
    const ref = await addDoc(collection(db, 'projects', projectId, 'sources'), {
      ...data,
      ownerId: uid,
      projectId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSourceApproval(
  projectId: string,
  sourceId: string,
  approvalStatus: AcademicSource['approvalStatus'],
  recommendedChapters: string[]
): Promise<void> {
  const path = `projects/${projectId}/sources/${sourceId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'sources', sourceId), {
      approvalStatus,
      recommendedChapters,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSourceDetails(
  projectId: string,
  sourceId: string,
  patch: Omit<
    AcademicSource,
    'id' | 'ownerId' | 'projectId' | 'approvalStatus' | 'createdAt' | 'updatedAt'
  >
): Promise<void> {
  const path = `projects/${projectId}/sources/${sourceId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'sources', sourceId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSourceDoc(projectId: string, sourceId: string): Promise<void> {
  const path = `projects/${projectId}/sources/${sourceId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'sources', sourceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createVersionDoc(
  uid: string,
  projectId: string,
  data: Omit<ChapterVersion, 'id' | 'ownerId' | 'projectId' | 'createdAt'>
): Promise<string> {
  const path = `projects/${projectId}/versions`;
  try {
    const ref = await addDoc(collection(db, 'projects', projectId, 'versions'), {
      ...data,
      ownerId: uid,
      projectId,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createNoteDoc(
  uid: string,
  projectId: string,
  data: Omit<ProjectNote, 'id' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `projects/${projectId}/notes`;
  try {
    const ref = await addDoc(collection(db, 'projects', projectId, 'notes'), {
      ...data,
      ownerId: uid,
      projectId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateNoteDoc(
  projectId: string,
  noteId: string,
  patch: Pick<ProjectNote, 'title' | 'body' | 'chapterId' | 'resolved'>
): Promise<void> {
  const path = `projects/${projectId}/notes/${noteId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'notes', noteId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNoteDoc(projectId: string, noteId: string): Promise<void> {
  const path = `projects/${projectId}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createReviewDoc(
  uid: string,
  projectId: string,
  data: Omit<ReviewFinding, 'id' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `projects/${projectId}/reviews`;
  try {
    const ref = await addDoc(collection(db, 'projects', projectId, 'reviews'), {
      ...data,
      ownerId: uid,
      projectId,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReviewStatus(
  projectId: string,
  reviewId: string,
  status: 'accepted' | 'rejected'
): Promise<void> {
  const path = `projects/${projectId}/reviews/${reviewId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'reviews', reviewId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReviewDoc(projectId: string, reviewId: string): Promise<void> {
  const path = `projects/${projectId}/reviews/${reviewId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'reviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
