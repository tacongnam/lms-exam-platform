'use client';

import * as React from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { useConfirmModal } from '@/components/ui/metro-modal';
import type { AppRole } from '@/types/exam';

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  student_code: string | null;
  is_active: boolean;
  role: AppRole;
}

const ROLE_OPTIONS: Array<{ value: AppRole; label: string }> = [
  { value: 'student', label: 'Học sinh' },
  { value: 'teacher', label: 'Giáo viên' },
  { value: 'super_admin', label: 'Quản trị cấp cao' },
];

const PAGE_SIZE = 20;

export default function AdminUsersPage() {
  const { toast } = useToast();
  const { confirmModal } = useConfirmModal();
  const [users, setUsers] = React.useState<UserRow[]>([]);
  const [page, setPage] = React.useState(0);
  const [totalCount, setTotalCount] = React.useState(0);

  // Lọc local
  const [search, setSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<'all' | AppRole>('all');

  // Form thêm tài khoản mới
  const [newEmail, setNewEmail] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [newFullName, setNewFullName] = React.useState('');
  const [newCode, setNewCode] = React.useState('');
  const [newRole, setNewRole] = React.useState<AppRole>('student');
  const [creating, setCreating] = React.useState(false);

  // Form sửa tài khoản
  const [editing, setEditing] = React.useState<UserRow | null>(null);
  const [editFullName, setEditFullName] = React.useState('');
  const [editCode, setEditCode] = React.useState('');
  const [editPassword, setEditPassword] = React.useState('');
  const [editRole, setEditRole] = React.useState<AppRole>('student');
  const [editActive, setEditActive] = React.useState(true);

  async function loadUsers(targetPage = page) {
    const supabase = createClient();
    const from = targetPage * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    const [{ data: profileRows, count, error: pErr }, { data: roleRows, error: rErr }] =
      await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, email, student_code, is_active', { count: 'exact' })
          .order('created_at', { ascending: false })
          .range(from, to),
        supabase.from('user_roles').select('user_id, role'),
      ]);

    if (pErr || rErr) {
      toast({
        title: 'Lỗi tải danh sách người dùng',
        description: pErr?.message ?? rErr?.message,
        variant: 'destructive',
      });
      return;
    }

    const roleMap = new Map<string, AppRole>();
    (roleRows ?? []).forEach((r) => roleMap.set(r.user_id as string, r.role as AppRole));

    const merged: UserRow[] = (profileRows ?? []).map((p) => ({
      id: p.id,
      full_name: p.full_name,
      email: p.email,
      student_code: p.student_code,
      is_active: p.is_active,
      role: roleMap.get(p.id) ?? 'student',
    }));

    setUsers(merged);
    setTotalCount(count ?? merged.length);
  }

  React.useEffect(() => {
    let ignore = false;
    (async () => {
      await loadUsers(page);
    })();
    return () => { ignore = true; };
  }, [page]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch('/api/super-admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: newEmail.trim(),
          password: newPassword,
          fullName: newFullName.trim(),
          studentCode: newCode.trim() || undefined,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Tạo tài khoản thất bại', description: data.error, variant: 'destructive' });
        return;
      }
      toast({ title: 'Đã tạo tài khoản thành công', variant: 'success' });
      setNewEmail('');
      setNewPassword('');
      setNewFullName('');
      setNewCode('');
      loadUsers(page);
    } finally {
      setCreating(false);
    }
  }

  function startEdit(u: UserRow) {
    setEditing(u);
    setEditFullName(u.full_name);
    setEditCode(u.student_code ?? '');
    setEditPassword('');
    setEditRole(u.role);
    setEditActive(u.is_active);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const res = await fetch('/api/super-admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: editing.id,
        fullName: editFullName.trim(),
        studentCode: editCode.trim() || null,
        isActive: editActive,
        role: editRole,
        ...(editPassword ? { password: editPassword } : {}),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: 'Cập nhật thất bại', description: data.error, variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã cập nhật thông tin tài khoản', variant: 'success' });
    setEditing(null);
    loadUsers(page);
  }

  async function handleDeleteUser(u: UserRow) {
    const ok = await confirmModal({
      title: 'Xóa tài khoản người dùng',
      content: `Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản ${u.email}?`,
      note: 'Thao tác này không thể hoàn tác. Toàn bộ quyền truy cập của tài khoản này sẽ bị thu hồi ngay lập tức.',
      variant: 'danger',
      confirmLabel: 'Xóa tài khoản',
      cancelLabel: 'Hủy bỏ',
    });
    if (!ok) return;
    const res = await fetch('/api/super-admin/users', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: u.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: 'Xóa tài khoản thất bại', description: data.error, variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã xóa tài khoản', variant: 'success' });
    loadUsers(page);
  }

  const filtered = users.filter((u) => {
    const matchesSearch =
      u.full_name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      (u.student_code ?? '').toLowerCase().includes(search.toLowerCase());
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Quản lý Tài khoản & Phân quyền</h1>
        <p className="text-sm text-muted-foreground">
          Chỉ Quản trị cấp cao (super_admin) có quyền thêm, sửa, phân quyền và xóa tài khoản.
        </p>
      </div>

      {/* Form Thêm tài khoản */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thêm tài khoản mới</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateUser} className="grid gap-3 sm:grid-cols-6">
            <Input
              placeholder="Họ và tên"
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              required
            />
            <Input
              type="email"
              placeholder="Email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
            />
            <Input
              type="password"
              placeholder="Mật khẩu (≥8 ký tự)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
            />
            <Input
              placeholder="Mã HS/GV (tùy chọn)"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
            />
            <select
              className="rounded-md border bg-background px-3 py-2 text-sm"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as AppRole)}
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <Button type="submit" disabled={creating} className="gap-1">
              <Plus className="h-4 w-4" />
              {creating ? 'Đang tạo...' : 'Thêm'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Form Sửa tài khoản */}
      {editing && (
        <Card className="border-primary">
          <CardHeader>
            <CardTitle className="text-base">Chỉnh sửa tài khoản: {editing.email}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveEdit} className="grid gap-3 sm:grid-cols-5 items-center">
              <Input
                placeholder="Họ và tên"
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                required
              />
              <Input
                placeholder="Mã HS/GV"
                value={editCode}
                onChange={(e) => setEditCode(e.target.value)}
              />
              <Input
                type="password"
                placeholder="Mật khẩu mới (để trống nếu giữ)"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
              />
              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as AppRole)}
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                Đang hoạt động
              </label>
              <div className="sm:col-span-5 flex gap-2">
                <Button type="submit">Lưu thay đổi</Button>
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Hủy
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Lọc local + Phân trang server */}
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2">
          <Input
            placeholder="Lọc nhanh theo tên, email, mã..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
          <select
            className="rounded-md border bg-background px-3 py-2 text-sm"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | AppRole)}
          >
            <option value="all">Tất cả vai trò</option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Trang trước
          </Button>
          <span>
            Trang {page + 1} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Trang sau
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Danh sách tài khoản ({filtered.length} / {totalCount})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {filtered.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"
            >
              <div>
                <p className="font-medium">
                  {u.full_name} {u.student_code ? `(${u.student_code})` : ''}
                </p>
                <p className="text-xs text-muted-foreground">{u.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline">
                  {ROLE_OPTIONS.find((r) => r.value === u.role)?.label ?? u.role}
                </Badge>
                <Badge variant={u.is_active ? 'success' : 'destructive'}>
                  {u.is_active ? 'Hoạt động' : 'Đã khóa'}
                </Badge>
                <Button size="icon" variant="ghost" onClick={() => startEdit(u)} title="Sửa thông tin">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" onClick={() => handleDeleteUser(u)} title="Xóa tài khoản">
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
