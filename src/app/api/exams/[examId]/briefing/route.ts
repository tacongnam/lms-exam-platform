import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ examId: string }> }
) {
  const { examId } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminSupabaseClient();

  const { data: exam, error: examErr } = await admin
    .from('exams')
    .select(
      'id, title, description, instructions_html, duration_minutes, max_attempts, open_at, close_at, password_protected, pdf_storage_path, status, class_id, subjects(name)'
    )
    .eq('id', examId)
    .single();

  if (examErr || !exam) {
    return NextResponse.json({ error: 'Không tìm thấy đề thi' }, { status: 404 });
  }

  const [{ data: sections }, { data: questions }, { data: attempts }] = await Promise.all([
    admin
      .from('exam_sections')
      .select('id, title, description, material_html, sort_order')
      .eq('exam_id', examId)
      .order('sort_order', { ascending: true }),
    admin
      .from('questions')
      .select('id, section_id, type, points')
      .eq('exam_id', examId),
    admin
      .from('exam_attempts')
      .select('id, status')
      .eq('exam_id', examId)
      .eq('student_id', user.id)
      .order('attempt_number', { ascending: false }),
  ]);

  const inProgress = (attempts ?? []).find((a) => a.status === 'in_progress');
  const sectionSummaries = (sections ?? []).map((sec) => {
    const secQs = (questions ?? []).filter((q) => q.section_id === sec.id);
    const gradableCount = secQs.filter((q) => q.type !== 'text').length;
    const totalPoints = secQs.reduce((sum, q) => sum + (q.type === 'text' ? 0 : Number(q.points ?? 0)), 0);
    return {
      id: sec.id,
      title: sec.title,
      description: sec.description ?? '',
      questionCount: gradableCount,
      totalPoints: Number(totalPoints.toFixed(2)),
      hasMaterial: Boolean(sec.material_html),
    };
  });

  return NextResponse.json({
    exam: {
      id: exam.id,
      title: exam.title,
      description: exam.description,
      instructions_html: exam.instructions_html,
      duration_minutes: exam.duration_minutes,
      max_attempts: exam.max_attempts,
      open_at: exam.open_at,
      close_at: exam.close_at,
      password_protected: exam.password_protected,
      hasPdf: Boolean(exam.pdf_storage_path),
      subjectName: (exam.subjects as unknown as { name?: string } | null)?.name ?? 'Chung',
    },
    sections: sectionSummaries,
    attemptsUsed: (attempts ?? []).length,
    inProgressAttemptId: inProgress?.id ?? null,
  });
}
