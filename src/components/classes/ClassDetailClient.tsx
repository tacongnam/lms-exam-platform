'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Megaphone, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/toast';
import { useConfirmModal } from '@/components/ui/metro-modal';

interface MemberProfile {
  id: string;
  full_name: string;
  email: string;
  student_code: string | null;
  is_active: boolean;
}

interface ClassMember {
  id: string;
  user_id: string;
  member_role: string;
  joined_at: string;
  profiles: MemberProfile | null;
}

export interface ClassDetailInfo {
  id: string;
  name: string;
  academic_year: string;
  is_archived: boolean;
  created_at: string;
}

const PAGE_SIZE = 15;

export function ClassDetailClient({
  classInfo,
  backHref,
}: {
  classInfo: ClassDetailInfo;
  backHref: string;
}) {
  const { toast } = useToast();
  const { confirmModal } = useConfirmModal();
  const [members, setMembers] = React.useState<ClassMember[]>([]);
  const [availableStudents, setAvailableStudents] = React.useState<MemberProfile[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Table search, filter, sort, pagination
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'inactive'>('all');
  const [sortBy, setSortBy] = React.useState<'name' | 'joined_at'>('name');
  const [page, setPage] = React.useState(0);

  // Add Student Dropdown / Modal
  const [addModalOpen, setAddModalOpen] = React.useState(false);
  const [studentSearch, setStudentSearch] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [savingAdd, setSavingAdd] = React.useState(false);

  // Class Announcements
  const [announcements, setAnnouncements] = React.useState<
    Array<{ id: string; title: string; body_html: string; published_at: string }>
  >([]);
  const [annTitle, setAnnTitle] = React.useState('');
  const [annBody, setAnnBody] = React.useState('');
  const [savingAnn, setSavingAnn] = React.useState(false);

  const loadAnnouncements = React.useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('announcements')
      .select('id, title, body_html, published_at')
      .eq('class_id', classInfo.id)
      .order('published_at', { ascending: false });
    if (error) {
      toast({ title: 'Không thể tải thông báo lớp', description: error.message, variant: 'destructive' });
      return;
    }
    setAnnouncements(data ?? []);
  }, [classInfo.id, toast]);

  async function loadMembers() {
    setLoading(true);
    try {
      const res = await fetch(`/api/classes/${classInfo.id}/members`);
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Lỗi tải danh sách lớp', description: data.error, variant: 'destructive' });
        return;
      }
      setMembers(data.members ?? []);
      setAvailableStudents(data.availableStudents ?? []);
    } finally {
      setLoading(false);
    }
  }

  React.useEffect(() => {
    let ignore = false;
    (async () => {
      await loadMembers();
      await loadAnnouncements();
    })();
    return () => { ignore = true; };
  }, [classInfo.id, loadAnnouncements]);

  async function handleCreateAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!annTitle.trim()) return;
    setSavingAnn(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase.from('announcements').insert({
        author_id: user.id,
        class_id: classInfo.id,
        title: annTitle.trim(),
        body_html: annBody.trim() || annTitle.trim(),
      });
      if (error) {
        toast({ title: 'Đăng thông báo thất bại', description: error.message, variant: 'destructive' });
        return;
      }
      setAnnTitle('');
      setAnnBody('');
      toast({ title: 'Đã đăng thông báo lớp', variant: 'success' });
      loadAnnouncements();
    } finally {
      setSavingAnn(false);
    }
  }

  async function handleDeleteAnnouncement(id: string) {
    const ok = await confirmModal({
      title: 'Xóa thông báo lớp học',
      content: 'Bạn có chắc chắn muốn xóa thông báo này khỏi lớp học?',
      note: 'Học sinh trong lớp sẽ không còn nhìn thấy thông báo này sau khi xóa.',
      variant: 'danger',
      confirmLabel: 'Xóa thông báo',
      cancelLabel: 'Hủy bỏ',
    });
    if (!ok) return;
    const supabase = createClient();
    const { error } = await supabase.from('announcements').delete().eq('id', id);
    if (error) {
      toast({ title: 'Xóa thông báo thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    toast({ title: 'Đã xóa thông báo lớp', variant: 'success' });
  }

  async function handleConfirmAdd() {
    if (selectedIds.length === 0) return;
    setSavingAdd(true);
    try {
      const res = await fetch(`/api/classes/${classInfo.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Thêm học sinh thất bại', description: data.error, variant: 'destructive' });
        return;
      }
      toast({ title: `Đã thêm ${data.added} học sinh vào lớp`, variant: 'success' });
      setSelectedIds([]);
      setAddModalOpen(false);
      loadMembers();
    } finally {
      setSavingAdd(false);
    }
  }

  async function handleRemoveStudent(userId: string, name: string) {
    const ok = await confirmModal({
      title: 'Xóa học sinh khỏi lớp',
      content: `Bạn có chắc chắn muốn xóa học sinh "${name}" khỏi lớp ${classInfo.name}?`,
      note: 'Tài khoản học sinh vẫn tồn tại trên hệ thống nhưng sẽ không còn thuộc danh sách lớp này.',
      variant: 'danger',
      confirmLabel: 'Xóa khỏi lớp',
      cancelLabel: 'Hủy bỏ',
    });
    if (!ok) return;
    const res = await fetch(`/api/classes/${classInfo.id}/members`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: 'Xóa học sinh thất bại', description: data.error, variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã xóa học sinh khỏi lớp', variant: 'success' });
    loadMembers();
  }

  const studentsOnly = members
    .filter((m) => m.member_role === 'student' && m.profiles)
    .filter((m) => {
      const p = m.profiles!;
      const q = search.toLowerCase();
      const matchSearch =
        p.full_name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.student_code ?? '').toLowerCase().includes(q);
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && p.is_active) ||
        (statusFilter === 'inactive' && !p.is_active);
      return matchSearch && matchStatus;
    })
    .sort((a, b) => {
      if (sortBy === 'name') {
        return (a.profiles?.full_name ?? '').localeCompare(b.profiles?.full_name ?? '');
      }
      return new Date(b.joined_at).getTime() - new Date(a.joined_at).getTime();
    });

  const totalPages = Math.max(1, Math.ceil(studentsOnly.length / PAGE_SIZE));
  const pagedStudents = studentsOnly.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const filteredAvailable = availableStudents.filter((s) => {
    const q = studentSearch.toLowerCase();
    return (
      s.full_name.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.student_code ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link href={backHref} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại danh sách lớp
          </Link>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">{classInfo.name}</h1>
            <Badge variant={classInfo.is_archived ? 'secondary' : 'success'}>
              {classInfo.is_archived ? 'Đã lưu trữ' : 'Đang hoạt động'}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Năm học: {classInfo.academic_year} · Sĩ số: {studentsOnly.length} học sinh · Ngày tạo:{' '}
            {new Date(classInfo.created_at).toLocaleDateString('vi-VN')}
          </p>
        </div>

        <Button onClick={() => setAddModalOpen(true)} className="gap-1.5">
          <UserPlus className="h-4 w-4" />
          Thêm học sinh
        </Button>
      </div>

      {/* Bộ lọc & Tìm kiếm */}
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input
              className="pl-9 w-64"
              placeholder="Tìm tên, mã HS, email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <select
            className="rounded-md border bg-background px-3 py-2 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          >
            <option value="all">Mọi trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Đã khóa</option>
          </select>
          <select
            className="rounded-md border bg-background px-3 py-2 text-sm"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'joined_at')}
          >
            <option value="name">Sắp xếp theo tên</option>
            <option value="joined_at">Mới tham gia</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Trước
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
            Sau
          </Button>
        </div>
      </div>

      {/* Thông báo của lớp (Giáo viên xem / tạo / xóa) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-[var(--role-primary)]" />
            Thông báo của lớp ({announcements.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleCreateAnnouncement} className="space-y-2 rounded-xl border bg-muted/20 p-3.5">
            <Input
              placeholder="Tiêu đề thông báo mới cho lớp..."
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
            />
            <textarea
              rows={2}
              className="w-full rounded-md border bg-background p-2.5 text-sm"
              placeholder="Nội dung chi tiết thông báo..."
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={savingAnn} className="gap-1">
              <Plus className="h-4 w-4" />
              {savingAnn ? 'Đang đăng...' : 'Đăng thông báo'}
            </Button>
          </form>

          {announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có thông báo nào cho lớp này.</p>
          ) : (
            <div className="space-y-2.5">
              {announcements.map((a) => (
                <div key={a.id} className="flex items-start justify-between gap-3 rounded-xl border p-3.5">
                  <div className="space-y-1">
                    <p className="font-semibold text-sm">{a.title}</p>
                    <p className="text-sm text-muted-foreground">{a.body_html.replace(/<[^>]+>/g, '')}</p>
                    <p className="text-xs text-muted-foreground">
                      Đăng lúc {new Date(a.published_at).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => handleDeleteAnnouncement(a.id)}
                    title="Xóa thông báo"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bảng danh sách học sinh */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Danh sách học sinh ({studentsOnly.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Đang tải danh sách học sinh...</p>
          ) : pagedStudents.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Chưa có học sinh nào phù hợp trong lớp này.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2.5 pr-4">Học sinh</th>
                    <th className="py-2.5 pr-4">Mã HS</th>
                    <th className="py-2.5 pr-4">Email</th>
                    <th className="py-2.5 pr-4">Ngày tham gia</th>
                    <th className="py-2.5 pr-4">Trạng thái</th>
                    <th className="py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedStudents.map((m) => {
                    const p = m.profiles!;
                    return (
                      <tr key={m.id} className="border-b last:border-0">
                        <td className="py-3 pr-4 flex items-center gap-2.5 font-medium">
                          <span className="h-7 w-7 rounded-full bg-[var(--role-primary)] text-white flex items-center justify-center text-xs font-bold shrink-0">
                            {p.full_name.slice(0, 1).toUpperCase()}
                          </span>
                          <Link href={`/teacher/students/${p.id}`} className="hover:underline text-[var(--role-primary)]">
                            {p.full_name}
                          </Link>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs">{p.student_code ?? '—'}</td>
                        <td className="py-3 pr-4 text-xs text-muted-foreground">{p.email}</td>
                        <td className="py-3 pr-4 text-xs">
                          {new Date(m.joined_at).toLocaleDateString('vi-VN')}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={p.is_active ? 'success' : 'destructive'}>
                            {p.is_active ? 'Hoạt động' : 'Đã khóa'}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleRemoveStudent(p.id, p.full_name)}
                            title="Xóa khỏi lớp"
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal chọn nhiều học sinh từ danh sách có sẵn (không nhập tay email) */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-card border rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="font-semibold text-base">Thêm học sinh vào {classInfo.name}</h2>
              <button onClick={() => setAddModalOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <Input
              placeholder="Tìm học sinh chưa vào lớp (tên, mã HS, email)..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
            />

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedIds.map((id) => {
                  const s = availableStudents.find((x) => x.id === id);
                  return (
                    <Badge key={id} variant="secondary" className="gap-1">
                      {s?.full_name ?? id}
                      <button onClick={() => setSelectedIds((prev) => prev.filter((x) => x !== id))}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            )}

            <div className="max-h-64 overflow-y-auto space-y-1.5 border rounded-xl p-2">
              {filteredAvailable.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  Không còn học sinh nào chưa thuộc lớp này.
                </p>
              ) : (
                filteredAvailable.map((s) => {
                  const checked = selectedIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-muted cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              checked ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                            )
                          }
                        />
                        <div>
                          <p className="font-medium">{s.full_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {s.student_code ? `${s.student_code} · ` : ''}
                            {s.email}
                          </p>
                        </div>
                      </div>
                      <Plus className="h-4 w-4 text-muted-foreground" />
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAddModalOpen(false)}>
                Hủy
              </Button>
              <Button disabled={selectedIds.length === 0 || savingAdd} onClick={handleConfirmAdd}>
                {savingAdd ? 'Đang thêm...' : `Xác nhận thêm (${selectedIds.length})`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
