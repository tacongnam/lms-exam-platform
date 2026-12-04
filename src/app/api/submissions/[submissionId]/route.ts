import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  const { submissionId } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdminSupabaseClient();

  const { data: sub, error: subErr } = await admin
    .from('submissions')
    .select(
      'id, attempt_id, exam_id, student_id, submitted_at, client_receipt_hash, exams(id, title, show_results_immediately, answers_release_at, subjects(name)), exam_attempts(attempt_number, started_at, status, grading_results(total_score, max_score, percentage, status, feedback))'
    )
    .eq('id', submissionId)
    .single();

  if (subErr || !sub) {
    return NextResponse.json({ error: 'Không tìm thấy bài nộp' }, { status: 404 });
  }

  const { data: roles } = await admin
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id);

  const isStaff = (roles ?? []).some((r) =>
    ['super_admin', 'teacher', 'admin'].includes(r.role)
  );

  if (sub.student_id !== user.id && !isStaff) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const examRel = sub.exams as unknown as {
    id: string;
    title: string;
    show_results_immediately: boolean;
    answers_release_at: string | null;
    subjects: { name: string } | null;
  } | null;

  const canViewResults =
    isStaff ||
    Boolean(examRel?.show_results_immediately) ||
    Boolean(examRel?.answers_release_at && new Date() >= new Date(examRel.answers_release_at));

  const [{ data: sections }, { data: ansRows }] = await Promise.all([
    admin
      .from('exam_sections')
      .select('id, title, description, sort_order')
      .eq('exam_id', sub.exam_id)
      .order('sort_order', { ascending: true }),
    admin
      .from('attempt_answers')
      .select(
        'id, question_id, answer_payload, auto_score, manual_score, final_score, teacher_comment, questions(id, section_id, prompt_html, type, points, explanation_html, answer_key, sort_order, question_options(id, label, content_html, match_target, is_correct, sort_order))'
      )
      .eq('attempt_id', sub.attempt_id),
  ]);

  const sanitizedAnswers = (ansRows ?? [])
    .map((a) => {
      const q = a.questions as unknown as {
        id: string;
        section_id: string | null;
        prompt_html: string;
        type: string;
        points: number;
        explanation_html: string | null;
        answer_key: Record<string, unknown>;
        sort_order: number;
        question_options: Array<{
          id: string;
          label: string;
          content_html: string;
          match_target: string | null;
          is_correct: boolean;
          sort_order: number;
        }>;
      } | null;

      return {
        id: a.id,
        question_id: a.question_id,
        answer_payload: a.answer_payload,
        final_score: canViewResults ? a.final_score : null,
        teacher_comment: canViewResults ? a.teacher_comment : null,
        questions: q
          ? {
              id: q.id,
              section_id: q.section_id,
              prompt_html: q.prompt_html,
              type: q.type,
              points: Number(q.points),
              sort_order: q.sort_order,
              explanation_html: canViewResults ? q.explanation_html : null,
              answer_key: canViewResults ? q.answer_key : null,
              question_options: (q.question_options ?? [])
                .sort((x, y) => x.sort_order - y.sort_order)
                .map((o) => ({
                  id: o.id,
                  label: o.label,
                  content_html: o.content_html,
                  match_target: canViewResults ? o.match_target : null,
                  is_correct: canViewResults ? o.is_correct : false,
                })),
            }
          : null,
      };
    })
    .sort((a, b) => (a.questions?.sort_order ?? 0) - (b.questions?.sort_order ?? 0));

  return NextResponse.json({
    submission: sub,
    canViewResults,
    sections: sections ?? [],
    answers: sanitizedAnswers,
  });
}
