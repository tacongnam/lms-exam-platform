import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export async function DELETE(
  _req: NextRequest,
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

  const admin = createAdminSupabaseClient();
  const { data: attempt, error: findErr } = await admin
    .from('exam_attempts')
    .select('id, student_id, status')
    .eq('id', attemptId)
    .single();

  if (findErr || !attempt) {
    return NextResponse.json({ error: 'Không tìm thấy tác vụ làm bài' }, { status: 404 });
  }

  if (attempt.student_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (attempt.status !== 'in_progress' && attempt.status !== 'expired') {
    return NextResponse.json(
      { error: 'Chỉ có thể xóa bài đang làm dở hoặc đã quá hạn chưa nộp' },
      { status: 409 }
    );
  }

  const { error: delErr } = await admin
    .from('exam_attempts')
    .delete()
    .eq('id', attemptId);

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
