'use client';

import * as React from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { useConfirmModal } from '@/components/ui/metro-modal';

interface AdminSubmissionRow {
  id: string;
  exam_id: string;
  submitted_at: string;
  client_receipt_hash: string;
  exams: { title: string } | null;
  profiles: { full_name: string; email: string } | null;
  exam_attempts: {
    attempt_number: number;
    grading_results: { total_score: number; max_score: number; percentage: number } | null;
  } | null;
}

export default function AdminSubmissionsPage() {
  const { toast } = useToast();
  const { confirmModal } = useConfirmModal();
  const [rows, setRows] = React.useState<AdminSubmissionRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [examFilter, setExamFilter] = React.useState('all');
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const ignoreLoadRef = React.useRef(false);

  async function loadRows() {
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('submissions')
      .select(
        'id, exam_id, submitted_at, client_receipt_hash, exams(title), profiles(full_name, email), exam_attempts(attempt_number, grading_results(total_score, max_score, percentage))'
      )
      .order('submitted_at', { ascending: false })
      .limit(200);
    if (!ignoreLoadRef.current) {
      setLoading(false);
      if (error) {
        toast({ title: 'Lỗi tải lịch sử nộp bài', description: error.message, variant: 'destructive' });
        return;
      }
      setRows((data as unknown as AdminSubmissionRow[]) ?? []);
    }
  }

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      await loadRows();
    })();
    return () => { ignoreLoadRef.current = true; };
  }, []);

  const examOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((r) => {
      if (r.exam_id && r.exams?.title) map.set(r.exam_id, r.exams.title);
    });
    return Array.from(map.entries());
  }, [rows]);

  async function handleDelete(id: string) {
    const ok = await confirmModal({
      title: 'Xóa lịch sử nộp bài',
      content: 'Bạn có chắc chắn muốn xóa vĩnh viễn bản ghi nộp bài này khỏi hệ thống?',
      note: 'Học sinh sẽ có thể thực hiện lại bài thi nếu kỳ thi vẫn còn mở và còn lượt làm bài.',
      variant: 'danger',
      confirmLabel: 'Xóa vĩnh viễn',
      cancelLabel: 'Hủy bỏ',
    });
    if (!ok) {
      return;
    }
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/submissions/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Xóa bài nộp thất bại', description: data.error, variant: 'destructive' });
        return;
      }
      setRows((prev) => prev.filter((r) => r.id !== id));
      toast({ title: 'Đã xóa lịch sử nộp bài', variant: 'success' });
    } finally {
      setDeletingId(null);
    }
  }

  const filtered = rows.filter((r) => {
    const q = search.toLowerCase();
    const matchText =
      (r.exams?.title ?? '').toLowerCase().includes(q) ||
      (r.profiles?.full_name ?? '').toLowerCase().includes(q) ||
      (r.profiles?.email ?? '').toLowerCase().includes(q) ||
      r.client_receipt_hash.toLowerCase().includes(q);

    const matchExam = examFilter === 'all' || r.exam_id === examFilter;

    const subTime = new Date(r.submitted_at).getTime();
    const matchFrom = !fromDate || subTime >= new Date(fromDate).getTime();
    const matchTo = !toDate || subTime <= new Date(`${toDate}T23:59:59`).getTime();

    return matchText && matchExam && matchFrom && matchTo;
  });

  function resetFilters() {
    setSearch('');
    setExamFilter('all');
    setFromDate('');
    setToDate('');
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Quản lý Lịch sử Nộp bài</h1>
        <p className="text-base text-muted-foreground">
          Lọc bài nộp theo tên học sinh, kỳ thi, thời gian nộp bài và xóa lịch sử khi cần thiết.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-5 items-end rounded-2xl border bg-card p-4">
        <div className="md:col-span-2">
          <label className="text-xs font-medium text-muted-foreground">Tìm theo tên, email hoặc mã biên nhận</label>
          <Input
            placeholder="Nhập tên học sinh, email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">Lọc theo bài thi</label>
          <select
            className="w-full rounded-md border bg-background px-3 py-2 text-sm h-10"
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
          >
            <option value="all">Tất cả bài thi</option>
            {examOptions.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">Từ ngày</label>
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="text-xs font-medium text-muted-foreground">Đến ngày</label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <Button type="button" variant="outline" size="icon" onClick={resetFilters} title="Xóa bộ lọc">
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Danh sách bài nộp ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <p className="text-base text-muted-foreground">Đang tải danh sách bài nộp...</p>
          ) : filtered.length === 0 ? (
            <p className="text-base text-muted-foreground py-4 text-center">Không có bài nộp nào phù hợp.</p>
          ) : (
            filtered.map((r) => {
              const gr = r.exam_attempts?.grading_results;
              return (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-base">
                      {r.profiles?.full_name ?? 'Học sinh'} — {r.exams?.title ?? 'Kỳ thi'}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {r.profiles?.email} · Lần {r.exam_attempts?.attempt_number ?? 1} · Nộp lúc{' '}
                      {new Date(r.submitted_at).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {gr ? (
                      <Badge variant="success">
                        {gr.total_score}/{gr.max_score} ({gr.percentage}%)
                      </Badge>
                    ) : (
                      <Badge variant="secondary">Chờ chấm</Badge>
                    )}
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={deletingId === r.id}
                      onClick={() => handleDelete(r.id)}
                      className="gap-1.5"
                    >
                      <Trash2 className="h-4 w-4" />
                      {deletingId === r.id ? 'Đang xóa...' : 'Xóa'}
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
