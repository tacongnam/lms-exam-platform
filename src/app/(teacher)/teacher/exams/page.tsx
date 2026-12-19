'use client';

import * as React from 'react';
import Link from 'next/link';
import { Archive, CheckCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { useConfirmModal } from '@/components/ui/metro-modal';

interface ExamRow {
  id: string;
  title: string;
  status: 'draft' | 'published' | 'archived';
  open_at: string;
  close_at: string;
  duration_minutes: number;
  total_points?: number;
}

const PAGE_SIZE = 15;

export default function TeacherExamsManagePage() {
  const { toast } = useToast();
  const { confirmModal } = useConfirmModal();
  const [exams, setExams] = React.useState<ExamRow[]>([]);
  const [page, setPage] = React.useState(0);
  const [totalCount, setTotalCount] = React.useState(0);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'draft' | 'published' | 'archived'>('all');

  async function loadExams(targetPage = page) {
    const supabase = createClient();
    const from = targetPage * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const { data, count, error } = await supabase
      .from('exams')
      .select('id, title, status, open_at, close_at, duration_minutes, total_points', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      toast({ title: 'Lỗi tải danh sách đề thi', description: error.message, variant: 'destructive' });
      return;
    }
    setExams((data as ExamRow[]) ?? []);
    setTotalCount(count ?? 0);
  }

  React.useEffect(() => {
    let ignore = false;
    (async () => {
      await loadExams(page);
    })();
    return () => { ignore = true; };
  }, [page]);

  async function updateStatus(examId: string, status: 'draft' | 'published' | 'archived') {
    const supabase = createClient();
    const { error } = await supabase
      .from('exams')
      .update({
        status,
        published_at: status === 'published' ? new Date().toISOString() : null,
      })
      .eq('id', examId);

    if (error) {
      toast({ title: 'Cập nhật trạng thái thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã cập nhật trạng thái đề thi', variant: 'success' });
    loadExams(page);
  }

  async function deleteExam(exam: ExamRow) {
    const ok = await confirmModal({
      title: 'Xóa vĩnh viễn đề thi',
      content: `Bạn có chắc chắn muốn xóa vĩnh viễn đề thi "${exam.title}"?`,
      note: 'Toàn bộ phần thi, câu hỏi và dữ liệu liên quan đến đề thi này sẽ bị xóa khỏi hệ thống.',
      variant: 'danger',
      confirmLabel: 'Xóa đề thi',
      cancelLabel: 'Hủy bỏ',
    });
    if (!ok) return;
    const supabase = createClient();
    const { error } = await supabase.from('exams').delete().eq('id', exam.id);
    if (error) {
      toast({ title: 'Xóa đề thi thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã xóa đề thi', variant: 'success' });
    loadExams(page);
  }

  const filtered = exams.filter((ex) => {
    const matchSearch = ex.title.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || ex.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Quản lý Đề thi</h1>
          <p className="text-sm text-muted-foreground">
            Tạo mới và chỉnh sửa đề thi trực tiếp trong Exam Builder.
          </p>
        </div>
        <Link href="/teacher/exams/new">
          <Button className="gap-1.5">
            <Plus className="h-4 w-4" /> Tạo đề thi mới
          </Button>
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Input
            className="max-w-xs"
            placeholder="Lọc nhanh theo tên đề thi..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="rounded-md border bg-background px-3 py-2 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'draft' | 'published' | 'archived')}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="draft">Bản nháp</option>
            <option value="published">Đã xuất bản</option>
            <option value="archived">Đã lưu trữ</option>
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

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Chưa có đề thi nào. Bấm &ldquo;Tạo đề thi mới&rdquo; để bắt đầu.
            </CardContent>
          </Card>
        ) : (
          filtered.map((ex) => (
            <Card key={ex.id}>
              <CardContent className="pt-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-base">{ex.title}</p>
                    <Badge variant={ex.status === 'published' ? 'success' : 'secondary'}>
                      {ex.status === 'published'
                        ? 'Đã xuất bản'
                        : ex.status === 'draft'
                        ? 'Bản nháp'
                        : 'Lưu trữ'}
                    </Badge>
                    <Badge variant="outline">{ex.total_points ?? 0} điểm</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {ex.duration_minutes} phút · {new Date(ex.open_at).toLocaleString('vi-VN')} →{' '}
                    {new Date(ex.close_at).toLocaleString('vi-VN')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/teacher/exams/${ex.id}/edit`}>
                    <Button size="sm" variant="outline" className="gap-1.5">
                      <Pencil className="h-3.5 w-3.5" />
                      Chỉnh sửa đề thi
                    </Button>
                  </Link>
                  {ex.status !== 'published' && (
                    <Button size="sm" variant="outline" onClick={() => updateStatus(ex.id, 'published')} className="gap-1">
                      <CheckCircle className="h-3.5 w-3.5" /> Xuất bản
                    </Button>
                  )}
                  {ex.status !== 'archived' && (
                    <Button size="sm" variant="outline" onClick={() => updateStatus(ex.id, 'archived')} className="gap-1">
                      <Archive className="h-3.5 w-3.5" /> Lưu trữ
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => deleteExam(ex)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
