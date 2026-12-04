import test from 'node:test';
import assert from 'node:assert/strict';

function computeEffectiveDeadline(startedAt, durationMinutes, closeAt) {
  if (durationMinutes <= 0) {
    return new Date(closeAt.getTime());
  }
  const durationEndMs = startedAt.getTime() + durationMinutes * 60 * 1000;
  return new Date(Math.min(durationEndMs, closeAt.getTime()));
}

function isSubmissionWithinDeadline(effectiveDeadline, submittedAt, graceSeconds = 15) {
  return submittedAt.getTime() <= effectiveDeadline.getTime() + graceSeconds * 1000;
}

test('effective_deadline uses started_at + duration when earlier than close_at', () => {
  const startedAt = new Date('2026-12-04T09:00:00Z');
  const closeAt = new Date('2026-12-04T12:00:00Z');
  const deadline = computeEffectiveDeadline(startedAt, 60, closeAt);
  assert.equal(deadline.toISOString(), '2026-12-04T10:00:00.000Z');
});

test('effective_deadline clamps to close_at when student starts late', () => {
  const startedAt = new Date('2026-12-04T11:40:00Z');
  const closeAt = new Date('2026-12-04T12:00:00Z');
  const deadline = computeEffectiveDeadline(startedAt, 60, closeAt);
  assert.equal(deadline.toISOString(), '2026-12-04T12:00:00.000Z');
});

test('effective_deadline uses close_at when durationMinutes is 0 (unlimited)', () => {
  const startedAt = new Date('2026-12-04T09:00:00Z');
  const closeAt = new Date('2026-12-04T18:00:00Z');
  const deadline = computeEffectiveDeadline(startedAt, 0, closeAt);
  assert.equal(deadline.toISOString(), '2026-12-04T18:00:00.000Z');
});

test('submission validation rejects after effective_deadline + grace', () => {
  const deadline = new Date('2026-12-04T10:00:00Z');
  assert.equal(isSubmissionWithinDeadline(deadline, new Date('2026-12-04T10:00:10Z')), true);
  assert.equal(isSubmissionWithinDeadline(deadline, new Date('2026-12-04T10:00:20Z')), false);
});
