import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

async function requireSuperAdmin() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 }) };

  const admin = createAdminSupabaseClient();
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', user.id);
  const isSuperAdmin = (roles ?? []).some((r) => r.role === 'super_admin');
  if (!isSuperAdmin) {
    return {
      error: NextResponse.json(
        { error: 'Chỉ Quản trị cấp cao (super_admin) mới được thao tác tài khoản' },
        { status: 403 }
      ),
    };
  }
  return { user, admin };
}

const createUserSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
  fullName: z.string().min(2, 'Họ tên tối thiểu 2 ký tự'),
  studentCode: z.string().optional(),
  role: z.enum(['super_admin', 'teacher', 'student']),
});

const updateUserSchema = z.object({
  userId: z.string().uuid(),
  fullName: z.string().min(2).optional(),
  studentCode: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).optional(),
  role: z.enum(['super_admin', 'teacher', 'student']).optional(),
});

const deleteUserSchema = z.object({
  userId: z.string().uuid(),
});

export async function POST(req: NextRequest) {
  const auth = await requireSuperAdmin();
  if ('error' in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ' }, { status: 400 });
  }

  const { email, password, fullName, studentCode, role } = parsed.data;

  const { data: created, error: createErr } = await auth.admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (createErr || !created.user) {
    return NextResponse.json({ error: createErr?.message ?? 'Không thể tạo tài khoản' }, { status: 400 });
  }

  const newUserId = created.user.id;

  await auth.admin
    .from('profiles')
    .update({ full_name: fullName, student_code: studentCode || null })
    .eq('id', newUserId);

  await auth.admin.from('user_roles').delete().eq('user_id', newUserId);
  await auth.admin.from('user_roles').insert({ user_id: newUserId, role });

  await auth.admin.from('audit_logs').insert({
    actor_id: auth.user.id,
    action: 'create_user',
    resource_type: 'user',
    resource_id: newUserId,
    details: { email, role },
  });

  return NextResponse.json({ userId: newUserId }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireSuperAdmin();
  if ('error' in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ' }, { status: 400 });
  }

  const { userId, fullName, studentCode, isActive, password, role } = parsed.data;

  if (password) {
    const { error: pwErr } = await auth.admin.auth.admin.updateUserById(userId, { password });
    if (pwErr) return NextResponse.json({ error: pwErr.message }, { status: 400 });
  }

  const profilePatch: Record<string, unknown> = {};
  if (fullName !== undefined) profilePatch.full_name = fullName;
  if (studentCode !== undefined) profilePatch.student_code = studentCode || null;
  if (isActive !== undefined) profilePatch.is_active = isActive;

  if (Object.keys(profilePatch).length > 0) {
    const { error: pErr } = await auth.admin.from('profiles').update(profilePatch).eq('id', userId);
    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 400 });
  }

  if (role) {
    await auth.admin.from('user_roles').delete().eq('user_id', userId);
    const { error: rErr } = await auth.admin.from('user_roles').insert({ user_id: userId, role });
    if (rErr) return NextResponse.json({ error: rErr.message }, { status: 400 });
  }

  await auth.admin.from('audit_logs').insert({
    actor_id: auth.user.id,
    action: 'update_user',
    resource_type: 'user',
    resource_id: userId,
    details: { role, isActive },
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireSuperAdmin();
  if ('error' in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const parsed = deleteUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Thiếu userId hợp lệ' }, { status: 400 });
  }

  if (parsed.data.userId === auth.user.id) {
    return NextResponse.json({ error: 'Không thể tự xóa tài khoản đang đăng nhập' }, { status: 400 });
  }

  const { error: delErr } = await auth.admin.auth.admin.deleteUser(parsed.data.userId);
  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 400 });
  }

  await auth.admin.from('audit_logs').insert({
    actor_id: auth.user.id,
    action: 'delete_user',
    resource_type: 'user',
    resource_id: parsed.data.userId,
  });

  return NextResponse.json({ ok: true });
}
