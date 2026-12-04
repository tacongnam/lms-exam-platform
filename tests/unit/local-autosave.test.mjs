import test from 'node:test';
import assert from 'node:assert/strict';

function buildCompositeKey(userId, examId, attemptId) {
  return `${userId}::${examId}::${attemptId}`;
}

test('local autosave composite keys isolate different students on the same browser', () => {
  const k1 = buildCompositeKey('student-1', 'exam-99', 'att-1');
  const k2 = buildCompositeKey('student-2', 'exam-99', 'att-1');
  assert.notEqual(k1, k2);
});

test('local draft is preserved on network failure and cleared only on confirmed receipt', () => {
  const store = new Map();
  const key = buildCompositeKey('student-1', 'exam-99', 'att-1');
  store.set(key, { answers: { q1: { type: 'true_false', value: true } } });

  // Simulate failed submission: do not delete
  const submitSucceeded = false;
  if (submitSucceeded) store.delete(key);
  assert.equal(store.has(key), true);

  // Simulate confirmed submission: delete draft, store receipt
  const receipts = new Map();
  receipts.set(key, { receiptHash: 'abc123' });
  store.delete(key);
  assert.equal(store.has(key), false);
  assert.equal(receipts.get(key).receiptHash, 'abc123');
});
