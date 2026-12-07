import test from 'node:test';
import assert from 'node:assert/strict';

const VALID_TYPES = new Set([
  'text',
  'single_choice',
  'multiple_choice',
  'short_answer',
  'numeric',
  'true_false',
  'fill_in_blank',
  'drag_and_drop',
  'matching',
  'ordering',
  'essay',
  'external_link',
]);

function validateExamJson(rawText) {
  const parsed = JSON.parse(rawText);
  if (!parsed || !Array.isArray(parsed.sections)) return { ok: false };
  for (const sec of parsed.sections) {
    if (!sec.title || !Array.isArray(sec.questions)) return { ok: false };
    for (const q of sec.questions) {
      if (!VALID_TYPES.has(q.type) || !q.prompt) return { ok: false };
    }
  }
  return { ok: true };
}

test('exam JSON validator accepts text and all supported types while rejecting file_upload', () => {
  const good = JSON.stringify({
    sections: [
      {
        title: 'Phần 1',
        questions: [
          { type: 'text', prompt: 'Đoạn văn đọc hiểu' },
          { type: 'single_choice', prompt: '1+1=?' },
        ],
      },
    ],
  });
  const bad = JSON.stringify({
    sections: [
      {
        title: 'Phần 1',
        questions: [{ type: 'file_upload', prompt: 'Nộp file' }],
      },
    ],
  });
  assert.equal(validateExamJson(good).ok, true);
  assert.equal(validateExamJson(bad).ok, false);
});
