import type { ExamDisplayStatus } from '@/types/exam';

export interface ExamTimingInput {
  startedAt: Date;
  durationMinutes: number;
  closeAt: Date;
}

/**
 * Authoritative deadline formula:
 * - If durationMinutes <= 0 (unlimited): effective_deadline = close_at
 * - Otherwise: effective_deadline = MIN(started_at + duration_minutes, close_at)
 */
export function computeEffectiveDeadline({
  startedAt,
  durationMinutes,
  closeAt,
}: ExamTimingInput): Date {
  if (durationMinutes <= 0) {
    return new Date(closeAt.getTime());
  }
  const durationEndMs = startedAt.getTime() + durationMinutes * 60 * 1000;
  const closeMs = closeAt.getTime();
  return new Date(Math.min(durationEndMs, closeMs));
}

export function getRemainingSeconds(effectiveDeadline: Date, now: Date = new Date()): number {
  return Math.max(0, Math.floor((effectiveDeadline.getTime() - now.getTime()) / 1000));
}

export function isSubmissionWithinDeadline(
  effectiveDeadline: Date,
  submittedAt: Date = new Date(),
  graceSeconds = 15
): boolean {
  return submittedAt.getTime() <= effectiveDeadline.getTime() + graceSeconds * 1000;
}

/**
 * Ensures break reminders never extend an attempt past close_at.
 */
export function clampBreakResumeDeadline(
  effectiveDeadline: Date,
  closeAt: Date
): Date {
  return new Date(Math.min(effectiveDeadline.getTime(), closeAt.getTime()));
}

export function resolveExamDisplayStatus(params: {
  dbStatus: 'draft' | 'published' | 'archived';
  openAt: Date;
  closeAt: Date;
  attemptStatus?: 'in_progress' | 'submitted' | 'awaiting_grading' | 'grading' | 'graded' | 'expired';
  now?: Date;
}): ExamDisplayStatus {
  const now = params.now ?? new Date();

  if (params.dbStatus === 'draft') return 'draft';

  if (params.attemptStatus) {
    if (params.attemptStatus === 'in_progress') {
      return now > params.closeAt ? 'expired' : 'in_progress';
    }
    return params.attemptStatus;
  }

  if (now < params.openAt) return 'upcoming';
  if (now >= params.openAt && now <= params.closeAt) return 'available';
  return 'missed';
}
