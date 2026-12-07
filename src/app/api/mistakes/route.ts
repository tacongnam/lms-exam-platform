import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { calculateNextReview, type ReviewRating } from '@/lib/learning/spaced-repetition';

const addMistakeSchema = z.object({
  examId: z.string().uuid(),
  questionId: z.string().uuid(),
  submissionId: z.string().uuid().optional(),
  studentAnswer: z.record(z.any()).optional(),
  topic: z.string().optional(),
});

const reviewSchema = z.object({
  mistakeId: z.string().uuid(),
  rating: z.enum(['again', 'hard', 'good', 'easy']).optional(),
  personalNote: z.string().optional(),
  isUnderstood: z.boolean().optional(),
});

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminSupabaseClient();
  const { data: rows, error } = await admin
    .from('mistake_notebook')
    .select(
      '*, exams(id, title, show_results_immediately, answers_release_at, subjects(name)), questions(id, type, prompt_html, explanation_html, answer_key, question_options(id, label, content_html, match_target, is_correct))'
    )
    .eq('student_id', user.id)
    .order('next_review_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Strip answer_key & is_correct when exam review policy does not permit it yet
  const sanitized = (rows ?? []).map((row) => {
    const ex = row.exams as unknown as {
      id: string;
      title: string;
      show_results_immediately: boolean;
      answers_release_at: string | null;
      subjects: { name: string } | null;
    } | null;
    const canReveal =
      Boolean(ex?.show_results_immediately) ||
      Boolean(ex?.answers_release_at && new Date() >= new Date(ex.answers_release_at));

    const q = row.questions as unknown as {
      id: string;
      type: string;
      prompt_html: string;
      explanation_html: string | null;
      answer_key: Record<string, unknown>;
      question_options: Array<{
        id: string;
        label: string;
        content_html: string;
        match_target: string | null;
        is_correct: boolean;
      }>;
    } | null;

    return {
      ...row,
      canRevealAnswer: canReveal,
      questions: q
        ? {
            id: q.id,
            type: q.type,
            prompt_html: q.prompt_html,
            explanation_html: canReveal ? q.explanation_html : null,
            answer_key: canReveal ? q.answer_key : null,
            question_options: (q.question_options ?? []).map((o) => ({
              id: o.id,
              label: o.label,
              content_html: o.content_html,
              match_target: canReveal ? o.match_target : null,
              is_correct: canReveal ? o.is_correct : false,
            })),
          }
        : null,
    };
  });

  return NextResponse.json({ items: sanitized });
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = addMistakeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Dữ liệu không hợp lệ' }, { status: 400 });

  const admin = createAdminSupabaseClient();
  const { data: exam } = await admin
    .from('exams')
    .select('id, subject_id')
    .eq('id', parsed.data.examId)
    .single();

  const { error } = await admin.from('mistake_notebook').upsert(
    {
      student_id: user.id,
      exam_id: parsed.data.examId,
      question_id: parsed.data.questionId,
      submission_id: parsed.data.submissionId ?? null,
      subject_id: exam?.subject_id ?? null,
      topic: parsed.data.topic ?? null,
      student_answer: parsed.data.studentAnswer ?? {},
      next_review_at: new Date().toISOString(),
    },
    { onConflict: 'student_id,question_id' }
  );

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Dữ liệu không hợp lệ' }, { status: 400 });

  const admin = createAdminSupabaseClient();
  const { data: existing } = await admin
    .from('mistake_notebook')
    .select('*')
    .eq('id', parsed.data.mistakeId)
    .eq('student_id', user.id)
    .single();

  if (!existing) return NextResponse.json({ error: 'Không tìm thấy mục trong Sổ lỗi sai' }, { status: 404 });

  const patch: Record<string, unknown> = {};
  if (parsed.data.personalNote !== undefined) patch.personal_note = parsed.data.personalNote;
  if (parsed.data.isUnderstood !== undefined) patch.is_understood = parsed.data.isUnderstood;

  if (parsed.data.rating) {
    const next = calculateNextReview({
      rating: parsed.data.rating as ReviewRating,
      intervalDays: existing.interval_days ?? 1,
      easeFactor: Number(existing.ease_factor ?? 2.5),
      repetitions: existing.repetitions ?? 0,
    });
    patch.interval_days = next.nextIntervalDays;
    patch.ease_factor = next.nextEaseFactor;
    patch.repetitions = next.nextRepetitions;
    patch.next_review_at = next.nextReviewAt;
    patch.last_reviewed_at = new Date().toISOString();
  }

  const { error } = await admin
    .from('mistake_notebook')
    .update(patch)
    .eq('id', parsed.data.mistakeId)
    .eq('student_id', user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, ...patch });
}
