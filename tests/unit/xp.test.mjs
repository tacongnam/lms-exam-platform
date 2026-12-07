import test from 'node:test';
import assert from 'node:assert/strict';

function calculateLevelFromXp(totalXp) {
  const safeXp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let threshold = 100;
  let remaining = safeXp;

  while (remaining >= threshold) {
    remaining -= threshold;
    level++;
    threshold += 50;
  }

  return { level, totalXp: safeXp, currentLevelXp: remaining, nextLevelXp: threshold };
}

test('XP level progression starts at level 1 and scales thresholds', () => {
  assert.equal(calculateLevelFromXp(0).level, 1);
  assert.equal(calculateLevelFromXp(99).level, 1);
  assert.equal(calculateLevelFromXp(100).level, 2);
  assert.equal(calculateLevelFromXp(250).level, 3);
});
