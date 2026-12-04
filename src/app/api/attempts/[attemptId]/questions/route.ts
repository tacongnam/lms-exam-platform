import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

/**
 * Authoritative endpoint returning sanitized exam sections & questions for an active attempt.
 * NEVER exposes answer_key, is_correct, or explanation_html to students.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { attemptId } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  const admin = createAdminSupabaseClient();
  const { data: attempt, error: attErr } = await admin
    .from('exam_attempts')
    .select('id, exam_id, student_id, status, question_order, exams(status, open_at, class_id)')
    .eq('id', attemptId)
    .single();

  if (attErr || !attempt) {
    return NextResponse.json({ error: 'Không tìm thấy lượt thi' }, { status: 404 });
  }

  if (attempt.student_id !== user.id) {
    return NextResponse.json({ error: 'Không có quyền truy cập lượt thi này' }, { status: 403 });
  }

  const examMeta = attempt.exams as unknown as {
    status: string;
    open_at: string;
    class_id: string;
  } | null;

  if (!examMeta || examMeta.status !== 'published') {
    return NextResponse.json({ error: 'Đề thi chưa được xuất bản' }, { status: 403 });
  }

  if (new Date() < new Date(examMeta.open_at)) {
    return NextResponse.json({ error: 'Đề thi chưa đến giờ mở' }, { status: 403 });
  }

  const [{ data: sections }, { data: rawQuestions, error: qErr }] = await Promise.all([
    admin
      .from('exam_sections')
      .select('id, title, description, weight, sort_order')
      .eq('exam_id', attempt.exam_id)
      .order('sort_order', { ascending: true }),
    admin
      .from('questions')
      .select(
        'id, section_id, type, prompt_html, media_urls, points, sort_order, question_options(id, label, content_html, match_target, sort_order)'
      )
      .eq('exam_id', attempt.exam_id)
      .order('sort_order', { ascending: true }),
  ]);

  if (qErr) {
    return NextResponse.json({ error: qErr.message }, { status: 500 });
  }

  const orderMap = new Map<string, number>(
    ((attempt.question_order as string[]) ?? []).map((id, idx) => [id, idx])
  );

  const sanitizedQuestions = (rawQuestions ?? [])
    .map((q) => ({
      id: q.id,
      section_id: q.section_id,
      type: q.type,
      prompt_html: q.prompt_html,
      media_urls: q.media_urls ?? [],
      points: Number(q.points),
      sort_order: q.sort_order,
      options: ((q.question_options as Array<Record<string, unknown>>) ?? []).sort(
        (a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0)
      ),
    }))
    .sort((a, b) => (orderMap.get(a.id) ?? a.sort_order) - (orderMap.get(b.id) ?? b.sort_order));

  return NextResponse.json({
    sections: sections ?? [],
    questions: sanitizedQuestions,
  });
}
