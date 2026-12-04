import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import crypto from 'crypto';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { isSubmissionWithinDeadline } from '@/lib/exam-time/deadline';
import {
  gradeQuestion,
  calculateExamTotals,
  type GradableOption,
  type GradableQuestion,
} from '@/lib/scoring/auto-grader';
import type { AnswerPayload, ScoringMethod } from '@/types/exam';

const submitSchema = z.object({
  answers: z.record(z.string(), z.any()),
  events: z
    .array(
      z.object({
        event_type: z.enum([
          'fullscreen_exit',
          'tab_hidden',
          'window_blur',
          'break_taken',
          'file_picker_open',
          'file_picker_close',
        ]),
        occurred_at: z.string(),
        metadata: z.record(z.any()).optional(),
      })
    )
    .default([]),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { attemptId } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = submitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid submission payload' }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();

  const { data: attempt, error: attemptErr } = await admin
    .from('exam_attempts')
    .select('*, exams(*)')
    .eq('id', attemptId)
    .single();

  if (attemptErr || !attempt) {
    return NextResponse.json({ error: 'Attempt not found' }, { status: 404 });
  }

  if (attempt.student_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (attempt.status !== 'in_progress') {
    return NextResponse.json({ error: 'Attempt has already been submitted' }, { status: 409 });
  }

  const submittedAt = new Date();
  const effectiveDeadline = new Date(attempt.effective_deadline);
  const withinDeadline = isSubmissionWithinDeadline(effectiveDeadline, submittedAt);

  if (!withinDeadline) {
    await admin
      .from('exam_attempts')
      .update({ status: 'expired' })
      .eq('id', attemptId);
    return NextResponse.json({ error: 'Submission rejected: deadline expired' }, { status: 403 });
  }

  const receiptHash = crypto
    .createHash('sha256')
    .update(`${attemptId}:${user.id}:${submittedAt.toISOString()}`)
    .digest('hex')
    .slice(0, 16);

  // 1. Insert official submission
  const { data: submission, error: subErr } = await admin
    .from('submissions')
    .insert({
      attempt_id: attemptId,
      exam_id: attempt.exam_id,
      student_id: user.id,
      submitted_at: submittedAt.toISOString(),
      client_receipt_hash: receiptHash,
      is_late: false,
      raw_payload: parsed.data.answers,
    })
    .select('*')
    .single();

  if (subErr || !submission) {
    return NextResponse.json({ error: 'Failed to record official submission' }, { status: 500 });
  }

  // 2. Record monitoring events
  if (parsed.data.events.length > 0) {
    await admin.from('exam_events').insert(
      parsed.data.events.map((ev) => ({
        attempt_id: attemptId,
        event_type: ev.event_type,
        occurred_at: ev.occurred_at,
        metadata: ev.metadata ?? {},
      }))
    );
  }

  // 3. Server-side automatic grading (including question_options for content-based ordering grading)
  const { data: questionRows } = await admin
    .from('questions')
    .select(
      'id, type, points, partial_credit_enabled, answer_key, exam_sections(weight), question_options(id, label, content_html, match_target)'
    )
    .eq('exam_id', attempt.exam_id);

  const gradableQuestions: GradableQuestion[] = (questionRows ?? []).map((q) => {
    const sectionRel = q.exam_sections as unknown as { weight?: number } | null;
    const opts = (q.question_options as unknown as GradableOption[] | null) ?? [];
    return {
      id: q.id,
      type: q.type,
      points: Number(q.points),
      partial_credit_enabled: q.partial_credit_enabled,
      section_weight: sectionRel?.weight ? Number(sectionRel.weight) : 1,
      answer_key: q.answer_key as Record<string, unknown>,
      options: opts,
    };
  });

  const scoringMethod = (attempt.exams?.scoring_method ?? 'per_question') as ScoringMethod;
  const gradeResults = gradableQuestions.map((q) =>
    gradeQuestion(q, parsed.data.answers[q.id] as AnswerPayload | undefined, scoringMethod)
  );

  // Save attempt_answers
  const answerRows = gradableQuestions.map((q) => {
    const res = gradeResults.find((r) => r.questionId === q.id);
    return {
      attempt_id: attemptId,
      question_id: q.id,
      answer_payload: parsed.data.answers[q.id] ?? {},
      auto_score: res?.autoScore ?? null,
      final_score: res?.autoScore ?? null,
    };
  });

  if (answerRows.length > 0) {
    await admin.from('attempt_answers').upsert(answerRows, {
      onConflict: 'attempt_id,question_id',
    });
  }

  const totals = calculateExamTotals(gradableQuestions, gradeResults, scoringMethod);
  const nextAttemptStatus = totals.hasManualPending ? 'awaiting_grading' : 'graded';

  await admin.from('grading_results').insert({
    submission_id: submission.id,
    attempt_id: attemptId,
    total_score: totals.totalScore,
    max_score: totals.maxScore,
    percentage: totals.percentage,
    status: totals.hasManualPending ? 'pending_manual' : 'auto_graded',
    finalized_at: totals.hasManualPending ? null : submittedAt.toISOString(),
  });

  await admin
    .from('exam_attempts')
    .update({
      status: nextAttemptStatus,
      submitted_at: submittedAt.toISOString(),
    })
    .eq('id', attemptId);

  await admin.from('audit_logs').insert({
    actor_id: user.id,
    action: 'exam_submitted',
    resource_type: 'exam_attempt',
    resource_id: attemptId,
    details: { exam_id: attempt.exam_id, receipt_hash: receiptHash },
  });

  return NextResponse.json({
    submissionId: submission.id,
    submittedAt: submittedAt.toISOString(),
    receiptHash,
    status: nextAttemptStatus,
  });
}
