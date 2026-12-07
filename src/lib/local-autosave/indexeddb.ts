import type { AnswerPayload, ExamMonitoringEvent } from '@/types/exam';

const DB_NAME = 'lms_exam_local_autosave_v1';
const DB_VERSION = 1;
const STORE_DRAFTS = 'exam_drafts';
const STORE_RECEIPTS = 'submission_receipts';

export type LocalSaveStatus =
  | 'saving_locally'
  | 'saved_on_device'
  | 'recovery_available'
  | 'storage_unavailable';

export interface LocalExamDraft {
  /** Composite key: `${userId}::${examId}::${attemptId}` */
  compositeKey: string;
  userId: string;
  examId: string;
  attemptId: string;
  deviceRecordId: string;
  currentQuestionIndex: number;
  flaggedQuestionIds: string[];
  answers: Record<string, AnswerPayload>;
  events: ExamMonitoringEvent[];
  attemptMetadata: {
    startedAt: string;
    effectiveDeadline: string;
    examTitle: string;
  };
  updatedAt: string;
  status: 'in_progress' | 'submitted';
}

export interface LocalSubmissionReceipt {
  compositeKey: string;
  userId: string;
  examId: string;
  attemptId: string;
  submissionId: string;
  submittedAt: string;
  receiptHash: string;
}

export function buildCompositeKey(userId: string, examId: string, attemptId: string): string {
  return `${userId}::${examId}::${attemptId}`;
}

function getOrCreateDeviceRecordId(): string {
  // Note: Device ID is non-answer metadata; IndexedDB remains the primary persistence mechanism.
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openAutosaveDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        const store = db.createObjectStore(STORE_DRAFTS, { keyPath: 'compositeKey' });
        store.createIndex('by_user', 'userId', { unique: false });
        store.createIndex('by_attempt', 'attemptId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_RECEIPTS)) {
        const receiptStore = db.createObjectStore(STORE_RECEIPTS, { keyPath: 'compositeKey' });
        receiptStore.createIndex('by_user', 'userId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function saveLocalDraft(
  draft: Omit<LocalExamDraft, 'compositeKey' | 'deviceRecordId' | 'updatedAt'> & {
    deviceRecordId?: string;
  }
): Promise<LocalExamDraft> {
  const db = await openAutosaveDB();
  const compositeKey = buildCompositeKey(draft.userId, draft.examId, draft.attemptId);
  const record: LocalExamDraft = {
    ...draft,
    compositeKey,
    deviceRecordId: draft.deviceRecordId ?? getOrCreateDeviceRecordId(),
    updatedAt: new Date().toISOString(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    const store = tx.objectStore(STORE_DRAFTS);
    const req = store.put(record);
    req.onsuccess = () => resolve(record);
    req.onerror = () => reject(req.error ?? new Error('Failed to write draft to IndexedDB.'));
  });
}

export async function loadLocalDraft(
  userId: string,
  examId: string,
  attemptId: string
): Promise<LocalExamDraft | null> {
  const db = await openAutosaveDB();
  const compositeKey = buildCompositeKey(userId, examId, attemptId);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readonly');
    const store = tx.objectStore(STORE_DRAFTS);
    const req = store.get(compositeKey);
    req.onsuccess = () => {
      const result = req.result as LocalExamDraft | undefined;
      // Strict user isolation check
      if (!result || result.userId !== userId) {
        resolve(null);
        return;
      }
      resolve(result);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read draft from IndexedDB.'));
  });
}

/**
 * Called ONLY after the backend confirms successful official submission.
 * Clears temporary local answers while retaining a local submission receipt.
 */
export async function finalizeLocalDraftWithReceipt(params: {
  userId: string;
  examId: string;
  attemptId: string;
  submissionId: string;
  submittedAt: string;
  receiptHash: string;
}): Promise<void> {
  const db = await openAutosaveDB();
  const compositeKey = buildCompositeKey(params.userId, params.examId, params.attemptId);

  const receipt: LocalSubmissionReceipt = {
    compositeKey,
    userId: params.userId,
    examId: params.examId,
    attemptId: params.attemptId,
    submissionId: params.submissionId,
    submittedAt: params.submittedAt,
    receiptHash: params.receiptHash,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DRAFTS, STORE_RECEIPTS], 'readwrite');
    tx.objectStore(STORE_RECEIPTS).put(receipt);
    tx.objectStore(STORE_DRAFTS).delete(compositeKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to finalize local draft.'));
  });
}

export async function getLocalSubmissionReceipt(
  userId: string,
  examId: string,
  attemptId: string
): Promise<LocalSubmissionReceipt | null> {
  const db = await openAutosaveDB();
  const compositeKey = buildCompositeKey(userId, examId, attemptId);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECEIPTS, 'readonly');
    const req = tx.objectStore(STORE_RECEIPTS).get(compositeKey);
    req.onsuccess = () => {
      const result = req.result as LocalSubmissionReceipt | undefined;
      if (!result || result.userId !== userId) {
        resolve(null);
        return;
      }
      resolve(result);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearLocalDraft(
  userId: string,
  examId: string,
  attemptId: string
): Promise<void> {
  const db = await openAutosaveDB();
  const compositeKey = buildCompositeKey(userId, examId, attemptId);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    tx.objectStore(STORE_DRAFTS).delete(compositeKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear local draft.'));
  });
}
