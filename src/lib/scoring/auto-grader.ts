import type { AnswerPayload, QuestionType, ScoringMethod } from '@/types/exam';

export interface GradableOption {
  id: string;
  label?: string;
  content_html?: string;
  match_target?: string | null;
  is_correct?: boolean;
}

export interface GradableQuestion {
  id: string;
  type: QuestionType;
  points: number;
  partial_credit_enabled?: boolean;
  section_weight?: number;
  answer_key: Record<string, unknown>;
  options?: GradableOption[];
}

export interface QuestionGradeResult {
  questionId: string;
  autoScore: number | null;
  maxPoints: number;
  requiresManualGrading: boolean;
}

const AUTO_GRADABLE_TYPES = new Set<QuestionType>([
  'text',
  'single_choice',
  'multiple_choice',
  'true_false',
  'numeric',
  'fill_in_blank',
  'matching',
  'ordering',
]);

export function isAutoGradable(type: QuestionType): boolean {
  return AUTO_GRADABLE_TYPES.has(type);
}

function normalizeOptionText(opt?: GradableOption): string {
  if (!opt) return '';
  const raw = opt.content_html || opt.label || '';
  return raw.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function applyCustomScoreMap(
  correctCount: number,
  customMap: Record<string, number> | undefined
): number | null {
  if (!customMap || typeof customMap !== 'object') return null;
  const val = customMap[String(correctCount)];
  if (val === undefined || val === null) return 0;
  return Number(val);
}

export function gradeQuestion(
  question: GradableQuestion,
  answer: AnswerPayload | undefined,
  scoringMethod: ScoringMethod = 'per_question'
): QuestionGradeResult {
  if (question.type === 'text') {
    return {
      questionId: question.id,
      autoScore: 0,
      maxPoints: 0,
      requiresManualGrading: false,
    };
  }

  const maxPoints = question.points;

  if (!isAutoGradable(question.type)) {
    return {
      questionId: question.id,
      autoScore: null,
      maxPoints,
      requiresManualGrading: true,
    };
  }

  if (!answer) {
    return {
      questionId: question.id,
      autoScore: 0,
      maxPoints,
      requiresManualGrading: false,
    };
  }

  const key = question.answer_key ?? {};
  const customMap = key.customScoreMap as Record<string, number> | undefined;
  let score = 0;

  switch (question.type) {
    case 'single_choice': {
      if (answer.type === 'single_choice' && answer.selectedOptionId === key.correctOptionId) {
        score = maxPoints;
      }
      break;
    }

    case 'true_false': {
      if (answer.type === 'true_false') {
        const expectedStatements = key.statements as Record<string, boolean> | undefined;
        if (expectedStatements && Object.keys(expectedStatements).length > 0) {
          const stmtKeys = Object.keys(expectedStatements);
          const actualStmts = answer.statements ?? {};
          let matched = 0;
          for (const k of stmtKeys) {
            if (actualStmts[k] === expectedStatements[k]) matched++;
          }
          const customScore = applyCustomScoreMap(matched, customMap);
          if (customScore !== null) {
            score = customScore;
          } else if (scoringMethod === 'winner_takes_all') {
            score = matched === stmtKeys.length ? maxPoints : 0;
          } else {
            score = Number(((matched / stmtKeys.length) * maxPoints).toFixed(2));
          }
        } else if (answer.value === key.correctValue) {
          score = maxPoints;
        }
      }
      break;
    }

    case 'numeric': {
      if (answer.type === 'numeric' && answer.value !== null) {
        const expected = Number(key.expectedValue);
        const tolerance = Number(key.tolerance ?? 0);
        if (Math.abs(answer.value - expected) <= tolerance) {
          score = maxPoints;
        }
      }
      break;
    }

    case 'multiple_choice': {
      if (answer.type === 'multiple_choice') {
        const expectedIds = new Set((key.correctOptionIds as string[]) ?? []);
        const selectedIds = new Set(answer.selectedOptionIds ?? []);
        const exactMatch =
          expectedIds.size === selectedIds.size &&
          [...expectedIds].every((id) => selectedIds.has(id));

        if (customMap && expectedIds.size > 0) {
          let correctHits = 0;
          let wrongHits = 0;
          selectedIds.forEach((id) => {
            if (expectedIds.has(id)) correctHits++;
            else wrongHits++;
          });
          const netCorrect = Math.max(0, correctHits - wrongHits);
          score = applyCustomScoreMap(netCorrect, customMap) ?? 0;
        } else if (exactMatch) {
          score = maxPoints;
        } else if (
          (scoringMethod === 'partial_credit' || question.partial_credit_enabled) &&
          scoringMethod !== 'winner_takes_all' &&
          expectedIds.size > 0
        ) {
          let correctHits = 0;
          let wrongHits = 0;
          selectedIds.forEach((id) => {
            if (expectedIds.has(id)) correctHits++;
            else wrongHits++;
          });
          const ratio = Math.max(0, (correctHits - wrongHits) / expectedIds.size);
          score = Number((maxPoints * ratio).toFixed(2));
        }
      }
      break;
    }

    case 'fill_in_blank': {
      if (answer.type === 'fill_in_blank') {
        const expectedBlanks = (key.blanks as Record<string, string>) ?? {};
        const keys = Object.keys(expectedBlanks);
        if (keys.length > 0) {
          let matched = 0;
          for (const k of keys) {
            const actual = (answer.blanks[k] ?? '').trim().toLowerCase();
            const expected = (expectedBlanks[k] ?? '').trim().toLowerCase();
            if (actual === expected) matched++;
          }
          const customScore = applyCustomScoreMap(matched, customMap);
          if (customScore !== null) {
            score = customScore;
          } else if (scoringMethod === 'winner_takes_all') {
            score = matched === keys.length ? maxPoints : 0;
          } else {
            score = Number(((matched / keys.length) * maxPoints).toFixed(2));
          }
        }
      }
      break;
    }

    case 'matching': {
      if (answer.type === 'matching') {
        const expectedPairs = (key.pairs as Record<string, string>) ?? {};
        const keys = Object.keys(expectedPairs);
        if (keys.length > 0) {
          let matched = 0;
          for (const k of keys) {
            const actualVal = (answer.pairs[k] ?? '').trim().toLowerCase();
            const expectedVal = (expectedPairs[k] ?? '').trim().toLowerCase();
            if (actualVal && actualVal === expectedVal) matched++;
          }
          const customScore = applyCustomScoreMap(matched, customMap);
          if (customScore !== null) {
            score = customScore;
          } else if (scoringMethod === 'winner_takes_all') {
            score = matched === keys.length ? maxPoints : 0;
          } else {
            score = Number(((matched / keys.length) * maxPoints).toFixed(2));
          }
        }
      }
      break;
    }

    case 'ordering': {
      if (answer.type === 'ordering') {
        const expectedOrder = (key.orderedIds as string[]) ?? [];
        if (expectedOrder.length > 0 && answer.orderedIds.length === expectedOrder.length) {
          const optMap = new Map((question.options ?? []).map((o) => [o.id, o]));
          const useContentComparison =
            optMap.size > 0 && expectedOrder.every((id) => optMap.has(id));

          let matchedPositions = 0;
          for (let i = 0; i < expectedOrder.length; i++) {
            const actualId = answer.orderedIds[i];
            const expectedId = expectedOrder[i];
            if (useContentComparison) {
              const actualText = normalizeOptionText(optMap.get(actualId));
              const expectedText = normalizeOptionText(optMap.get(expectedId));
              if (actualText === expectedText) matchedPositions++;
            } else if (actualId === expectedId) {
              matchedPositions++;
            }
          }
          const customScore = applyCustomScoreMap(matchedPositions, customMap);
          if (customScore !== null) {
            score = customScore;
          } else if (scoringMethod === 'winner_takes_all') {
            score = matchedPositions === expectedOrder.length ? maxPoints : 0;
          } else {
            score = Number(((matchedPositions / expectedOrder.length) * maxPoints).toFixed(2));
          }
        }
      }
      break;
    }
  }

  return {
    questionId: question.id,
    autoScore: score,
    maxPoints,
    requiresManualGrading: false,
  };
}

export function calculateExamTotals(
  questions: GradableQuestion[],
  results: QuestionGradeResult[],
  scoringMethod: ScoringMethod
) {
  let totalScore = 0;
  let maxScore = 0;
  let hasManualPending = false;

  const qMap = new Map(questions.map((q) => [q.id, q]));

  for (const res of results) {
    const q = qMap.get(res.questionId);
    if (q?.type === 'text') continue;
    const weight = scoringMethod === 'weighted_sections' ? (q?.section_weight ?? 1) : 1;
    maxScore += res.maxPoints * weight;
    if (res.requiresManualGrading || res.autoScore === null) {
      hasManualPending = true;
    } else {
      totalScore += res.autoScore * weight;
    }
  }

  const percentage = maxScore > 0 ? Number(((totalScore / maxScore) * 100).toFixed(2)) : 0;
  return {
    totalScore: Number(totalScore.toFixed(2)),
    maxScore: Number(maxScore.toFixed(2)),
    percentage,
    hasManualPending,
  };
}
