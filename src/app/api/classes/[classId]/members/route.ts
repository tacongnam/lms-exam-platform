import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

async function requireStaff() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 }) };

  const admin = createAdminSupabaseClient();
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', user.id);
  const roleList = (roles ?? []).map((r) => r.role as string);
  const isStaff = roleList.some((r) => r === 'super_admin' || r === 'teacher');
  if (!isStaff) {
    return { error: NextResponse.json({ error: 'Yêu cầu quyền Giáo viên hoặc Super Admin' }, { status: 403 }) };
  }
  return { user, admin, actorRole: roleList[0] ?? 'teacher' };
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ classId: string }> }
) {
  const auth = await requireStaff();
  if ('error' in auth) return auth.error;
  const { classId } = await context.params;

  const [{ data: members }, { data: allProfiles }, { data: allRoles }] = await Promise.all([
    auth.admin
      .from('class_members')
      .select('id, user_id, member_role, joined_at, profiles(id, full_name, email, student_code, is_active)')
      .eq('class_id', classId)
      .order('joined_at', { ascending: false }),
    auth.admin.from('profiles').select('id, full_name, email, student_code, is_active').order('full_name'),
    auth.admin.from('user_roles').select('user_id, role'),
  ]);

  const memberIds = new Set((members ?? []).map((m) => m.user_id as string));
  const studentRoleIds = new Set(
    (allRoles ?? []).filter((r) => r.role === 'student').map((r) => r.user_id as string)
  );

  // Chỉ trả về học sinh có role 'student' và CHƯA thuộc lớp này
  const availableStudents = (allProfiles ?? []).filter(
    (p) => studentRoleIds.has(p.id) && !memberIds.has(p.id)
  );

  return NextResponse.json({
    members: members ?? [],
    availableStudents,
  });
}

const addMembersSchema = z.object({
  userIds: z.array(z.string().uuid()).min(1, 'Chọn ít nhất 1 học sinh'),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ classId: string }> }
) {
  const auth = await requireStaff();
  if ('error' in auth) return auth.error;
  const { classId } = await context.params;

  const body = await req.json().catch(() => null);
  const parsed = addMembersSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Danh sách học sinh không hợp lệ' }, { status: 400 });
  }

  // Ngăn chặn duplicate class membership
  const { data: existing } = await auth.admin
    .from('class_members')
    .select('user_id')
    .eq('class_id', classId)
    .in('user_id', parsed.data.userIds);

  const existingSet = new Set((existing ?? []).map((e) => e.user_id as string));
  const toInsert = parsed.data.userIds
    .filter((uid) => !existingSet.has(uid))
    .map((uid) => ({
      class_id: classId,
      user_id: uid,
      member_role: 'student',
    }));

  if (toInsert.length === 0) {
    return NextResponse.json({ error: 'Các học sinh đã thuộc lớp này' }, { status: 409 });
  }

  const { error } = await auth.admin.from('class_members').insert(toInsert);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await auth.admin.from('audit_logs').insert({
    actor_id: auth.user.id,
    actor_role: auth.actorRole,
    action: 'ADD_CLASS_STUDENTS',
    resource_type: 'class',
    resource_id: classId,
    description: `Thêm ${toInsert.length} học sinh vào lớp`,
    status: 'success',
    after_data: { added_user_ids: toInsert.map((t) => t.user_id) },
  });

  return NextResponse.json({ added: toInsert.length }, { status: 201 });
}

const removeMemberSchema = z.object({
  userId: z.string().uuid(),
});

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ classId: string }> }
) {
  const auth = await requireStaff();
  if ('error' in auth) return auth.error;
  const { classId } = await context.params;

  const body = await req.json().catch(() => null);
  const parsed = removeMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Thiếu userId hợp lệ' }, { status: 400 });
  }

  const { error } = await auth.admin
    .from('class_members')
    .delete()
    .eq('class_id', classId)
    .eq('user_id', parsed.data.userId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await auth.admin.from('audit_logs').insert({
    actor_id: auth.user.id,
    actor_role: auth.actorRole,
    action: 'REMOVE_CLASS_STUDENT',
    resource_type: 'class',
    resource_id: classId,
    description: 'Xóa học sinh khỏi lớp',
    status: 'success',
    before_data: { removed_user_id: parsed.data.userId },
  });

  return NextResponse.json({ ok: true });
}
