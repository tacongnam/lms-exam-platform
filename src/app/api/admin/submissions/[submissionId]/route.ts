import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

export async function DELETE(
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
  const { data: roles } = await admin
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id);

  const isSuperAdmin = (roles ?? []).some((r) => r.role === 'super_admin');
  if (!isSuperAdmin) {
    return NextResponse.json({ error: 'Chỉ Super Admin mới có quyền xóa lịch sử nộp bài' }, { status: 403 });
  }

  const { data: sub, error: findErr } = await admin
    .from('submissions')
    .select('id, attempt_id, exam_id, student_id')
    .eq('id', submissionId)
    .single();

  if (findErr || !sub) {
    return NextResponse.json({ error: 'Không tìm thấy bài nộp' }, { status: 404 });
  }

  // Delete exam_attempt so attempt_answers, grading_results, and submissions cascade cleanly
  const { error: delErr } = await admin
    .from('exam_attempts')
    .delete()
    .eq('id', sub.attempt_id);

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  await admin.from('audit_logs').insert({
    actor_id: user.id,
    actor_role: 'super_admin',
    action: 'admin_delete_submission',
    resource_type: 'submission',
    resource_id: submissionId,
    description: 'Admin xóa lịch sử nộp bài của học sinh',
    status: 'success',
    details: { exam_id: sub.exam_id, student_id: sub.student_id, attempt_id: sub.attempt_id },
  });

  return NextResponse.json({ ok: true });
}
