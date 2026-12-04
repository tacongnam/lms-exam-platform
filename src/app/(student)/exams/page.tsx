'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Clock, Lock, Play, Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { resolveExamDisplayStatus } from '@/lib/exam-time/deadline';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import type { ExamDisplayStatus } from '@/types/exam';

interface ExamItem {
  id: string;
  title: string;
  status: 'draft' | 'published' | 'archived';
  priority: string;
  open_at: string;
  close_at: string;
  published_at: string | null;
  duration_minutes: number;
  max_attempts: number;
  password_protected: boolean;
  subjects?: { name: string } | null;
}

const STATUS_LABELS: Record<ExamDisplayStatus, string> = {
  draft: 'Bản nháp',
  upcoming: 'Sắp mở',
  available: 'Đang mở',
  in_progress: 'Đang làm bài',
  submitted: 'Đã nộp bài',
  awaiting_grading: 'Chờ chấm',
  grading: 'Đang chấm',
  graded: 'Đã có điểm',
  expired: 'Hết giờ',
  missed: 'Đã bỏ lỡ',
};

const PAGE_SIZE = 12;

export default function StudentExamsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const receipt = searchParams.get('submitted');
  const { toast } = useToast();

  const [exams, setExams] = React.useState<ExamItem[]>([]);
  const [page, setPage] = React.useState(0);
  const [totalCount, setTotalCount] = React.useState(0);

  // Lọc và sắp xếp local
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [sortBy, setSortBy] = React.useState<'open_at' | 'close_at' | 'title'>('open_at');
  const [startingId, setStartingId] = React.useState<string | null>(null);
  const [passwordInput, setPasswordInput] = React.useState('');
  const [passwordExamId, setPasswordExamId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const supabase = createClient();
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    supabase
      .from('exams')
      .select(
        'id, title, status, priority, open_at, close_at, published_at, duration_minutes, max_attempts, password_protected, subjects(name)',
        { count: 'exact' }
      )
      .order('open_at', { ascending: true })
      .range(from, to)
      .then(({ data, count, error }) => {
        if (error) {
          toast({ title: 'Lỗi tải danh sách kỳ thi', description: error.message, variant: 'destructive' });
          return;
        }
        setExams((data as unknown as ExamItem[]) ?? []);
        setTotalCount(count ?? 0);
      });
  }, [page]);

  async function startExam(examId: string, password?: string) {
    setStartingId(examId);
    try {
      const res = await fetch(`/api/exams/${examId}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Không thể vào thi', description: data.error, variant: 'destructive' });
        return;
      }
      router.push(`/workspace/${data.attempt.id}`);
    } finally {
      setStartingId(null);
    }
  }

  const enriched = exams
    .map((ex) => {
      const displayStatus: ExamDisplayStatus = resolveExamDisplayStatus({
        dbStatus: ex.status,
        openAt: new Date(ex.open_at),
        closeAt: new Date(ex.close_at),
      });
      return { ...ex, displayStatus };
    })
    .filter((ex) => {
      const matchesSearch = ex.title.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === 'all' || ex.displayStatus === statusFilter;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return new Date(a[sortBy]).getTime() - new Date(b[sortBy]).getTime();
    });

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Danh sách Kỳ thi</h1>
        <p className="text-sm text-muted-foreground">Lọc, sắp xếp và bắt đầu các bài kiểm tra đang mở.</p>
      </div>

      {receipt && (
        <div className="rounded-md bg-emerald-100 dark:bg-emerald-950 p-3 text-sm text-emerald-900 dark:text-emerald-200">
          Đã xác nhận nộp bài chính thức. Mã biên nhận trên thiết bị: <code>{receipt}</code>
        </div>
      )}

      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Tìm kiếm kỳ thi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="rounded-md border bg-background px-3 py-2 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="upcoming">Sắp mở</option>
            <option value="available">Đang mở</option>
            <option value="in_progress">Đang làm bài</option>
            <option value="submitted">Đã nộp bài</option>
            <option value="graded">Đã có điểm</option>
            <option value="missed">Đã bỏ lỡ</option>
          </select>
          <select
            className="rounded-md border bg-background px-3 py-2 text-sm"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'open_at' | 'close_at' | 'title')}
          >
            <option value="open_at">Sắp xếp theo giờ mở</option>
            <option value="close_at">Sắp xếp theo hạn chót</option>
            <option value="title">Sắp xếp theo tên</option>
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

      <div className="grid gap-4 md:grid-cols-2">
        {enriched.map((ex) => (
          <Card key={ex.id}>
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle className="text-base">{ex.title}</CardTitle>
                <p className="text-xs text-muted-foreground mt-1">
                  {ex.subjects?.name ?? 'Chung'} • {ex.duration_minutes} phút • Tối đa {ex.max_attempts} lượt
                </p>
              </div>
              <Badge variant={ex.displayStatus === 'available' ? 'success' : 'secondary'}>
                {STATUS_LABELS[ex.displayStatus]}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-xs text-muted-foreground flex items-center gap-2">
                <Clock className="h-3.5 w-3.5" />
                <span>
                  Thời gian: {new Date(ex.open_at).toLocaleString('vi-VN')} →{' '}
                  {new Date(ex.close_at).toLocaleString('vi-VN')}
                </span>
              </div>

              {passwordExamId === ex.id ? (
                <div className="flex gap-2">
                  <Input
                    type="password"
                    placeholder="Nhập mật khẩu đề thi"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                  />
                  <Button
                    size="sm"
                    onClick={() => startExam(ex.id, passwordInput)}
                    disabled={startingId === ex.id}
                  >
                    Mở khóa
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  className="gap-1.5"
                  disabled={ex.displayStatus !== 'available' || startingId === ex.id}
                  onClick={() => {
                    if (ex.password_protected) {
                      setPasswordExamId(ex.id);
                    } else {
                      startExam(ex.id);
                    }
                  }}
                >
                  {ex.password_protected ? <Lock className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {startingId === ex.id ? 'Đang khởi tạo...' : 'Bắt đầu làm bài'}
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
