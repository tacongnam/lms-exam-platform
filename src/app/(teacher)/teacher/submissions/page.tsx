'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';

interface TeacherSubmissionRow {
  id: string;
  attempt_id: string;
  exam_id: string;
  submitted_at: string;
  exams: { title: string } | null;
  profiles: { full_name: string; email: string } | null;
  exam_attempts: {
    attempt_number: number;
    status: string;
    grading_results: { total_score: number; max_score: number; percentage: number } | null;
  } | null;
}

const PAGE_SIZE = 20;

export default function TeacherSubmissionsPage() {
  const { toast } = useToast();
  const [rows, setRows] = React.useState<TeacherSubmissionRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(0);
  const [totalCount, setTotalCount] = React.useState(0);
  const [viewMode, setViewMode] = React.useState<'history' | 'by_exam'>('history');
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'awaiting_grading' | 'graded'>('all');

  const ignoreLoadRef = React.useRef(false);

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      if (!ignoreLoadRef.current) {
        setLoading(true);
        setErrorMsg(null);
      }
      const supabase = createClient();
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, count, error } = await supabase
        .from('submissions')
        .select(
          'id, attempt_id, exam_id, submitted_at, exams(title), profiles(full_name, email), exam_attempts(attempt_number, status, grading_results(total_score, max_score, percentage))',
          { count: 'exact' }
        )
        .order('submitted_at', { ascending: false })
        .range(from, to);
      if (!ignoreLoadRef.current) {
        setLoading(false);
        if (error) {
          setErrorMsg(error.message);
          toast({ title: 'Lỗi tải danh sách bài nộp', description: error.message, variant: 'destructive' });
          return;
        }
        setRows((data as unknown as TeacherSubmissionRow[]) ?? []);
        setTotalCount(count ?? 0);
      }
    })();
    return () => { ignoreLoadRef.current = true; };
  }, [page]);

  const filtered = rows.filter((r) => {
    const q = search.toLowerCase();
    const matchSearch =
      (r.profiles?.full_name ?? '').toLowerCase().includes(q) ||
      (r.exams?.title ?? '').toLowerCase().includes(q);
    const st = r.exam_attempts?.status ?? '';
    const matchStatus = statusFilter === 'all' || st === statusFilter;
    return matchSearch && matchStatus;
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bài nộp & Chấm bài</h1>
          <p className="text-sm text-muted-foreground">
            Xem danh sách bài nộp của học sinh và mở chi tiết để chấm điểm trực tiếp.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant={viewMode === 'history' ? 'default' : 'outline'} onClick={() => setViewMode('history')}>
            Theo lịch sử nộp
          </Button>
          <Button size="sm" variant={viewMode === 'by_exam' ? 'default' : 'outline'} onClick={() => setViewMode('by_exam')}>
            Theo bài thi
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-destructive/15 p-3 text-sm text-destructive">
          Không thể tải dữ liệu từ Supabase: {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2">
          <Input
            className="w-64"
            placeholder="Tìm học sinh hoặc đề thi..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="rounded-md border bg-background px-3 py-2 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'awaiting_grading' | 'graded')}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="awaiting_grading">Chờ chấm</option>
            <option value="graded">Đã chấm</option>
          </select>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Trước
          </Button>
          <span>
            Trang {page + 1} / {totalPages}
          </span>
          <Button size="sm" variant="outline" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Sau
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Danh sách bài nộp ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {loading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Đang tải dữ liệu...</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Chưa có bài nộp nào.</p>
          ) : (
            filtered.map((r) => {
              const gr = r.exam_attempts?.grading_results;
              const status = r.exam_attempts?.status ?? 'submitted';
              return (
                <Link
                  key={r.id}
                  href={`/teacher/submissions/${r.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-sm hover:border-[var(--role-primary)]"
                >
                  <div>
                    <p className="font-semibold">
                      {r.profiles?.full_name ?? 'Học sinh'} — {r.exams?.title ?? 'Kỳ thi'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Lần {r.exam_attempts?.attempt_number ?? 1} · Nộp{' '}
                      {new Date(r.submitted_at).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {gr && (
                      <Badge variant="outline">
                        {gr.total_score}/{gr.max_score} ({gr.percentage}%)
                      </Badge>
                    )}
                    <Badge variant={status === 'graded' ? 'success' : 'warning'}>
                      {status === 'graded' ? 'Đã chấm' : 'Chờ chấm'}
                    </Badge>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                </Link>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
