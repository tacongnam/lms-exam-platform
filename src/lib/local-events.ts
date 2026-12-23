export const LOCAL_EVENTS_STORAGE_KEY = 'scholarexam:events:v1';

export interface LmsEvent {
  id: string;
  title: string;
  description: string;
  accentColor: string;
  startAt: string;
  endAt: string;
  targetScorePct: number;
  examIds: string[];
  createdByRole: 'student' | 'teacher' | 'super_admin';
  createdAt: string;
  updatedAt: string;
}

export const EVENT_METRO_COLORS = [
  { id: 'cyan', label: 'Xanh ngọc', hex: '#008299' },
  { id: 'cobalt', label: 'Xanh dương', hex: '#0050EF' },
  { id: 'emerald', label: 'Xanh lá', hex: '#008A00' },
  { id: 'orange', label: 'Cam', hex: '#D24726' },
  { id: 'purple', label: 'Tím', hex: '#5133AB' },
  { id: 'crimson', label: 'Đỏ đô', hex: '#AC193D' },
] as const;

export interface EventExamMeta {
  id: string;
  title: string;
  subjectName: string;
  durationMinutes: number;
  openAt: string;
  closeAt: string;
}

export interface EventAttemptMeta {
  id: string;
  examId: string;
  status: string;
  submittedScore?: number | null;
  maxScore?: number | null;
  percentage?: number | null;
  submissionId?: string | null;
}

export type EventExamItemStatus = 'graded' | 'submitted' | 'in_progress' | 'not_started';

export interface EventExamProgressItem {
  examId: string;
  title: string;
  subjectName: string;
  status: EventExamItemStatus;
  bestPercentage: number | null;
  bestScore: number | null;
  maxScore: number | null;
  weightPct: number;
  contributionPct: number;
  submissionId: string | null;
  inProgressAttemptId: string | null;
}

export interface EventProgressSummary {
  items: EventExamProgressItem[];
  totalCount: number;
  completedCount: number;
  gradedCount: number;
  completionPct: number;
  overallProgressPct: number;
  avgScorePct: number;
  isAchieved: boolean;
}

export function loadLocalEvents(): LmsEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_EVENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LmsEvent[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalEvents(events: LmsEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_EVENTS_STORAGE_KEY, JSON.stringify(events));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertLocalEvent(event: LmsEvent): LmsEvent[] {
  const existing = loadLocalEvents();
  const idx = existing.findIndex((e) => e.id === event.id);
  const next =
    idx >= 0
      ? existing.map((e, i) => (i === idx ? event : e))
      : [event, ...existing];
  saveLocalEvents(next);
  return next;
}

export function deleteLocalEvent(eventId: string): LmsEvent[] {
  const next = loadLocalEvents().filter((e) => e.id !== eventId);
  saveLocalEvents(next);
  return next;
}

/**
 * Computes how each exam's result contributes to the overall progress of an Event.
 * Each exam receives equal weight (100 / N):
 * - graded: weight * (bestPercentage / 100)
 * - submitted / awaiting_grading: weight * 0.5 (partial credit pending grading)
 * - in_progress: weight * 0.15
 * - not_started: 0
 */
export function computeEventProgress(
  event: LmsEvent,
  examMap: Map<string, EventExamMeta>,
  attemptsByExam: Map<string, EventAttemptMeta[]>
): EventProgressSummary {
  const totalCount = event.examIds.length;
  if (totalCount === 0) {
    return {
      items: [],
      totalCount: 0,
      completedCount: 0,
      gradedCount: 0,
      completionPct: 0,
      overallProgressPct: 0,
      avgScorePct: 0,
      isAchieved: false,
    };
  }

  const weightPct = 100 / totalCount;
  let completedCount = 0;
  let gradedCount = 0;
  let totalContribution = 0;
  let sumGradedPct = 0;

  const items: EventExamProgressItem[] = event.examIds.map((examId) => {
    const meta = examMap.get(examId);
    const examAttempts = attemptsByExam.get(examId) ?? [];

    const gradedAttempts = examAttempts.filter(
      (a) => a.status === 'graded' && a.percentage !== null && a.percentage !== undefined
    );
    const submittedAttempts = examAttempts.filter(
      (a) => a.status === 'submitted' || a.status === 'awaiting_grading' || a.status === 'grading'
    );
    const inProgress = examAttempts.find((a) => a.status === 'in_progress');

    let status: EventExamItemStatus = 'not_started';
    let bestPercentage: number | null = null;
    let bestScore: number | null = null;
    let maxScore: number | null = null;
    let contributionPct = 0;
    let submissionId: string | null = null;

    if (gradedAttempts.length > 0) {
      const best = gradedAttempts.reduce((acc, cur) =>
        Number(cur.percentage ?? 0) >= Number(acc.percentage ?? 0) ? cur : acc
      );
      status = 'graded';
      bestPercentage = Math.min(100, Math.max(0, Number(best.percentage ?? 0)));
      bestScore = best.submittedScore ?? null;
      maxScore = best.maxScore ?? null;
      contributionPct = (weightPct * bestPercentage) / 100;
      submissionId = best.submissionId ?? null;
      completedCount += 1;
      gradedCount += 1;
      sumGradedPct += bestPercentage;
    } else if (submittedAttempts.length > 0) {
      status = 'submitted';
      contributionPct = weightPct * 0.5;
      submissionId = submittedAttempts[0].submissionId ?? null;
      completedCount += 1;
    } else if (inProgress) {
      status = 'in_progress';
      contributionPct = weightPct * 0.15;
    }

    totalContribution += contributionPct;

    return {
      examId,
      title: meta?.title ?? 'Kỳ thi không còn khả dụng',
      subjectName: meta?.subjectName ?? 'Chung',
      status,
      bestPercentage,
      bestScore,
      maxScore,
      weightPct,
      contributionPct,
      submissionId,
      inProgressAttemptId: inProgress?.id ?? null,
    };
  });

  const completionPct = Math.round((completedCount / totalCount) * 100);
  const overallProgressPct = Math.min(100, Math.round(totalContribution));
  const avgScorePct = gradedCount > 0 ? Math.round(sumGradedPct / gradedCount) : 0;
  const isAchieved =
    completedCount === totalCount &&
    gradedCount > 0 &&
    avgScorePct >= Math.max(0, Math.min(100, event.targetScorePct || 0));

  return {
    items,
    totalCount,
    completedCount,
    gradedCount,
    completionPct,
    overallProgressPct,
    avgScorePct,
    isAchieved,
  };
}
