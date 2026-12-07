export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface SpacedRepetitionInput {
  rating: ReviewRating;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  now?: Date;
}

export interface SpacedRepetitionResult {
  nextIntervalDays: number;
  nextEaseFactor: number;
  nextRepetitions: number;
  nextReviewAt: string;
}

/**
 * Deterministic SM-2 spaced repetition interval calculator.
 */
export function calculateNextReview({
  rating,
  intervalDays,
  easeFactor,
  repetitions,
  now = new Date(),
}: SpacedRepetitionInput): SpacedRepetitionResult {
  let nextReps = repetitions;
  let nextInterval = intervalDays;
  let nextEase = easeFactor;

  if (rating === 'again') {
    nextReps = 0;
    nextInterval = 1;
    nextEase = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
  } else if (rating === 'hard') {
    nextReps = repetitions + 1;
    nextInterval = Math.max(1, Math.round(intervalDays * 1.2));
    nextEase = Math.max(1.3, Number((easeFactor - 0.15).toFixed(2)));
  } else if (rating === 'good') {
    nextReps = repetitions + 1;
    if (repetitions === 0) nextInterval = 1;
    else if (repetitions === 1) nextInterval = 3;
    else nextInterval = Math.round(intervalDays * easeFactor);
  } else if (rating === 'easy') {
    nextReps = repetitions + 1;
    if (repetitions === 0) nextInterval = 3;
    else nextInterval = Math.round(intervalDays * easeFactor * 1.3);
    nextEase = Math.min(3.0, Number((easeFactor + 0.15).toFixed(2)));
  }

  const nextDate = new Date(now.getTime() + nextInterval * 24 * 60 * 60 * 1000);
  return {
    nextIntervalDays: nextInterval,
    nextEaseFactor: nextEase,
    nextRepetitions: nextReps,
    nextReviewAt: nextDate.toISOString(),
  };
}
