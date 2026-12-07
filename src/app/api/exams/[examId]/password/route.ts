import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const setPasswordSchema = z.object({
  password: z.string().min(1, 'Vui lòng nhập mật khẩu').max(128),
});

async function authorizeExamManager(examId: string) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const admin = createAdminSupabaseClient();
  const [{ data: userRoles }, { data: exam }] = await Promise.all([
    admin.from('user_roles').select('role').eq('user_id', user.id),
    admin.from('exams').select('id, created_by').eq('id', examId).single(),
  ]);

  if (!exam) {
    return { error: NextResponse.json({ error: 'Không tìm thấy kỳ thi' }, { status: 404 }) };
  }

  const roles = (userRoles ?? []).map((r) => r.role);
  const isSuperAdmin = roles.includes('super_admin');
  const isTeacher = roles.includes('teacher');
  if (!isSuperAdmin && !isTeacher) {
    return { error: NextResponse.json({ error: 'Bạn không có quyền cài đặt mật khẩu đề thi này' }, { status: 403 }) };
  }

  // Giáo viên chỉ được cài đặt mật khẩu cho đề thi tự tạo; super_admin quản lý tất cả.
  if (isTeacher && !isSuperAdmin && exam.created_by !== user.id) {
    return {
      error: NextResponse.json(
        { error: 'Bạn không phải người tạo đề thi này, không được cài đặt mật khẩu' },
        { status: 403 }
      ),
    };
  }

  return { admin };
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ examId: string }> }
) {
  const { examId } = await context.params;
  const auth = await authorizeExamManager(examId);
  if ('error' in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const parsed = setPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Mật khẩu không hợp lệ' },
      { status: 400 }
    );
  }

  const passwordHash = crypto
    .createHash('sha256')
    .update(parsed.data.password)
    .digest('hex');

  const { error: upsertErr } = await auth.admin
    .from('exam_passwords')
    .upsert({ exam_id: examId, password_hash: passwordHash }, { onConflict: 'exam_id' });

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 500 });
  }

  const { error: updateErr } = await auth.admin
    .from('exams')
    .update({ password_protected: true })
    .eq('id', examId);

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  return NextResponse.json({ passwordProtected: true });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ examId: string }> }
) {
  const { examId } = await context.params;
  const auth = await authorizeExamManager(examId);
  if ('error' in auth) return auth.error;

  await auth.admin.from('exam_passwords').delete().eq('exam_id', examId);

  const { error: updateErr } = await auth.admin
    .from('exams')
    .update({ password_protected: false })
    .eq('id', examId);

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  return NextResponse.json({ passwordProtected: false });
}
