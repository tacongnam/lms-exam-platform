import test from 'node:test';
import assert from 'node:assert/strict';

function gradeMultipleChoice(expectedIds, selectedIds, points, method) {
  const exp = new Set(expectedIds);
  const sel = new Set(selectedIds);
  const exact = exp.size === sel.size && [...exp].every((id) => sel.has(id));
  if (exact) return points;
  if (method === 'winner_takes_all') return 0;
  let hits = 0;
  let wrong = 0;
  sel.forEach((id) => (exp.has(id) ? hits++ : wrong++));
  return Number((points * Math.max(0, (hits - wrong) / exp.size)).toFixed(2));
}

function gradeNumeric(expected, tolerance, actual, points) {
  if (actual === null || actual === undefined) return 0;
  return Math.abs(actual - expected) <= tolerance ? points : 0;
}

function gradeOrderingByContent(expectedIds, actualIds, options, points) {
  const map = new Map(options.map((o) => [o.id, o.content.replace(/<[^>]+>/g, '').trim().toLowerCase()]));
  let matched = 0;
  for (let i = 0; i < expectedIds.length; i++) {
    if (map.get(actualIds[i]) === map.get(expectedIds[i])) matched++;
  }
  return Number(((matched / expectedIds.length) * points).toFixed(2));
}

test('multiple_choice supports partial_credit and winner_takes_all', () => {
  assert.equal(gradeMultipleChoice(['a', 'b'], ['a'], 4, 'partial_credit'), 2);
  assert.equal(gradeMultipleChoice(['a', 'b'], ['a'], 4, 'winner_takes_all'), 0);
  assert.equal(gradeMultipleChoice(['a', 'b'], ['a', 'b'], 4, 'winner_takes_all'), 4);
});

test('numeric grading respects tolerance bounds', () => {
  assert.equal(gradeNumeric(3.14, 0.01, 3.145, 5), 5);
  assert.equal(gradeNumeric(3.14, 0.01, 3.2, 5), 0);
});

test('ordering grades by text content so identical items are interchangeable', () => {
  const options = [
    { id: 'id-1', content: 'A' },
    { id: 'id-2', content: 'A' },
    { id: 'id-3', content: 'B' },
  ];
  assert.equal(
    gradeOrderingByContent(['id-1', 'id-2', 'id-3'], ['id-2', 'id-1', 'id-3'], options, 3),
    3
  );
  assert.equal(
    gradeOrderingByContent(['id-1', 'id-2', 'id-3'], ['id-3', 'id-1', 'id-2'], options, 3),
    1
  );
});

function gradeTrueFalseCustom(expectedMap, actualMap, customScoreMap) {
  let matched = 0;
  for (const k of Object.keys(expectedMap)) {
    if (actualMap[k] === expectedMap[k]) matched++;
  }
  return matched === 0 ? 0 : (customScoreMap[String(matched)] ?? 0);
}

test('THPT Quoc Gia 4-statement true_false custom scoring (0.1 / 0.25 / 0.5 / 1.0)', () => {
  const expected = { a: true, b: false, c: true, d: false };
  const rules = { '1': 0.1, '2': 0.25, '3': 0.5, '4': 1.0 };
  assert.equal(gradeTrueFalseCustom(expected, { a: false, b: true, c: false, d: true }, rules), 0);
  assert.equal(gradeTrueFalseCustom(expected, { a: true, b: true, c: false, d: true }, rules), 0.1);
  assert.equal(gradeTrueFalseCustom(expected, { a: true, b: false, c: false, d: true }, rules), 0.25);
  assert.equal(gradeTrueFalseCustom(expected, { a: true, b: false, c: true, d: true }, rules), 0.5);
  assert.equal(gradeTrueFalseCustom(expected, { a: true, b: false, c: true, d: false }, rules), 1.0);
});
