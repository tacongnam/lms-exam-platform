import test from 'node:test';
import assert from 'node:assert/strict';

function calculateNextReview({ rating, intervalDays, easeFactor, repetitions }) {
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

  return { nextIntervalDays: nextInterval, nextEaseFactor: nextEase, nextRepetitions: nextReps };
}

test('spaced repetition resets interval to 1 day on "again"', () => {
  const res = calculateNextReview({ rating: 'again', intervalDays: 10, easeFactor: 2.5, repetitions: 3 });
  assert.equal(res.nextIntervalDays, 1);
  assert.equal(res.nextRepetitions, 0);
  assert.equal(res.nextEaseFactor, 2.3);
});

test('spaced repetition expands interval deterministically on "good" and "easy"', () => {
  const r1 = calculateNextReview({ rating: 'good', intervalDays: 1, easeFactor: 2.5, repetitions: 0 });
  assert.equal(r1.nextIntervalDays, 1);
  const r2 = calculateNextReview({ rating: 'good', intervalDays: 1, easeFactor: 2.5, repetitions: 1 });
  assert.equal(r2.nextIntervalDays, 3);
  const r3 = calculateNextReview({ rating: 'easy', intervalDays: 3, easeFactor: 2.5, repetitions: 2 });
  assert.equal(r3.nextIntervalDays, 10);
});
