import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const manualGradeSchema = z.object({
  attemptId: z.string().uuid(),
  questionId: z.string().uuid(),
  manualScore: z.number().min(0),
  comment: z.string().max(2000).optional(),
  finalize: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  const admin = createAdminSupabaseClient();
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', user.id);

  const isTeacherOrAbove = (roles ?? []).some((r) =>
    ['super_admin', 'teacher'].includes(r.role)
  );
  if (!isTeacherOrAbove) {
    return NextResponse.json({ error: 'Yêu cầu quyền Giáo viên trở lên' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = manualGradeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dữ liệu chấm điểm không hợp lệ' }, { status: 400 });
  }

  const { attemptId, questionId, manualScore, comment, finalize } = parsed.data;
  const now = new Date().toISOString();

  await admin
    .from('attempt_answers')
    .update({
      manual_score: manualScore,
      final_score: manualScore,
      teacher_comment: comment ?? null,
      graded_by: user.id,
      graded_at: now,
    })
    .eq('attempt_id', attemptId)
    .eq('question_id', questionId);

  const { data: answers } = await admin
    .from('attempt_answers')
    .select('final_score')
    .eq('attempt_id', attemptId);

  const { data: attempt } = await admin
    .from('exam_attempts')
    .select('exam_id')
    .eq('id', attemptId)
    .single();

  const { data: questions } = await admin
    .from('questions')
    .select('points')
    .eq('exam_id', attempt?.exam_id ?? '');

  const totalScore = (answers ?? []).reduce((sum, a) => sum + Number(a.final_score ?? 0), 0);
  const maxScore = (questions ?? []).reduce((sum, q) => sum + Number(q.points ?? 0), 0);
  const percentage = maxScore > 0 ? Number(((totalScore / maxScore) * 100).toFixed(2)) : 0;

  await admin
    .from('grading_results')
    .update({
      total_score: totalScore,
      max_score: maxScore,
      percentage,
      status: finalize ? 'finalized' : 'pending_manual',
      graded_by: user.id,
      finalized_at: finalize ? now : null,
    })
    .eq('attempt_id', attemptId);

  if (finalize) {
    await admin.from('exam_attempts').update({ status: 'graded' }).eq('id', attemptId);
  }

  return NextResponse.json({ totalScore, maxScore, percentage, finalized: finalize });
}
