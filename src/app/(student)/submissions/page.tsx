'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';

interface SubmissionRow {
  id: string;
  attempt_id: string;
  exam_id: string;
  submitted_at: string;
  client_receipt_hash: string;
  exams: {
    id: string;
    title: string;
    show_results_immediately: boolean;
    answers_release_at: string | null;
    subjects: { name: string } | null;
  } | null;
  exam_attempts: {
    attempt_number: number;
    started_at: string;
    status: string;
    grading_results: {
      total_score: number;
      max_score: number;
      percentage: number;
      status: string;
      feedback: string | null;
    } | null;
  } | null;
}

function formatDuration(startedAt?: string, submittedAt?: string): string {
  if (!startedAt || !submittedAt) return '—';
  const diffSec = Math.max(
    0,
    Math.floor((new Date(submittedAt).getTime() - new Date(startedAt).getTime()) / 1000)
  );
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins} phút ${secs} giây`;
}

function isPendingGrading(r: SubmissionRow): boolean {
  const attemptStatus = r.exam_attempts?.status;
  const grStatus = r.exam_attempts?.grading_results?.status;
  return (
    grStatus === 'pending_manual' ||
    attemptStatus === 'awaiting_grading' ||
    attemptStatus === 'grading'
  );
}

export default function StudentSubmissionsPage() {
  const { toast } = useToast();
  const [rows, setRows] = React.useState<SubmissionRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [statusTab, setStatusTab] = React.useState<'all' | 'pending' | 'graded'>('all');
  const [viewMode, setViewMode] = React.useState<'history' | 'by_exam'>('history');
  const [search, setSearch] = React.useState('');

  React.useEffect(() => {
    const supabase = createClient();
    supabase
      .from('submissions')
      .select(
        'id, attempt_id, exam_id, submitted_at, client_receipt_hash, exams(id, title, show_results_immediately, answers_release_at, subjects(name)), exam_attempts(attempt_number, started_at, status, grading_results(total_score, max_score, percentage, status, feedback))'
      )
      .order('submitted_at', { ascending: false })
      .then(({ data, error }) => {
        setLoading(false);
        if (error) {
          toast({ title: 'Lỗi tải lịch sử nộp bài', description: error.message, variant: 'destructive' });
          return;
        }
        setRows((data as unknown as SubmissionRow[]) ?? []);
      });
  }, [toast]);

  const pendingCount = React.useMemo(() => rows.filter(isPendingGrading).length, [rows]);
  const gradedCount = React.useMemo(() => rows.filter((r) => !isPendingGrading(r)).length, [rows]);

  const filtered = rows.filter((r) => {
    const matchText = (r.exams?.title ?? '').toLowerCase().includes(search.toLowerCase());
    if (!matchText) return false;
    if (statusTab === 'pending') return isPendingGrading(r);
    if (statusTab === 'graded') return !isPendingGrading(r);
    return true;
  });

  const groupedByExam = React.useMemo(() => {
    const map = new Map<string, { title: string; subject: string; items: SubmissionRow[] }>();
    filtered.forEach((r) => {
      const key = r.exam_id;
      const existing = map.get(key) ?? {
        title: r.exams?.title ?? 'Kỳ thi',
        subject: r.exams?.subjects?.name ?? 'Chung',
        items: [],
      };
      existing.items.push(r);
      map.set(key, existing);
    });
    return Array.from(map.entries());
  }, [filtered]);

  function canViewScore(r: SubmissionRow) {
    if (!r.exams) return false;
    if (r.exams.show_results_immediately) return true;
    if (r.exams.answers_release_at && new Date() >= new Date(r.exams.answers_release_at)) return true;
    return false;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Lịch sử nộp bài</h1>
          <p className="text-base text-muted-foreground">
            Tách bạch rõ bài đang chờ giáo viên chấm và bài đã hoàn tất chấm điểm.
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            size="lg"
            variant={viewMode === 'history' ? 'default' : 'outline'}
            onClick={() => setViewMode('history')}
            className="rounded-2xl"
          >
            Theo lịch sử nộp bài
          </Button>
          <Button
            size="lg"
            variant={viewMode === 'by_exam' ? 'default' : 'outline'}
            onClick={() => setViewMode('by_exam')}
            className="rounded-2xl"
          >
            Theo bài thi
          </Button>
        </div>
      </div>

      {/* Tabs tách bạch: Tất cả | Chờ chấm | Đã chấm */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          size="lg"
          variant={statusTab === 'all' ? 'default' : 'outline'}
          onClick={() => setStatusTab('all')}
          className="rounded-2xl gap-2"
        >
          Tất cả ({rows.length})
        </Button>
        <Button
          size="lg"
          variant={statusTab === 'pending' ? 'default' : 'outline'}
          onClick={() => setStatusTab('pending')}
          className={`rounded-2xl gap-2 ${
            statusTab === 'pending' ? 'bg-amber-500 hover:bg-amber-600 text-white' : ''
          }`}
        >
          <Clock className="h-4 w-4" />
          Chờ chấm ({pendingCount})
        </Button>
        <Button
          size="lg"
          variant={statusTab === 'graded' ? 'default' : 'outline'}
          onClick={() => setStatusTab('graded')}
          className={`rounded-2xl gap-2 ${
            statusTab === 'graded' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          Đã chấm ({gradedCount})
        </Button>
      </div>

      <Input
        className="max-w-sm h-11 rounded-2xl"
        placeholder="Tìm theo tên kỳ thi..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {loading ? (
        <p className="text-base text-muted-foreground">Đang tải lịch sử nộp bài...</p>
      ) : viewMode === 'history' ? (
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="text-lg">Các lần nộp bài ({filtered.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {filtered.length === 0 ? (
              <p className="text-base text-muted-foreground py-6 text-center">
                Không có bài nộp nào trong mục này.
              </p>
            ) : (
              filtered.map((r) => {
                const gr = r.exam_attempts?.grading_results;
                const pending = isPendingGrading(r);
                const allowed = canViewScore(r);
                return (
                  <Link
                    key={r.id}
                    href={`/submissions/${r.id}`}
                    className="w-full text-left flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 p-4 hover:border-primary hover:-translate-y-0.5 hover:shadow-md transition-all duration-200"
                  >
                    <div className="space-y-1">
                      <p className="font-bold text-base">{r.exams?.title ?? 'Kỳ thi'}</p>
                      <p className="text-sm text-muted-foreground">
                        Lần {r.exam_attempts?.attempt_number ?? 1} · Nộp lúc{' '}
                        {new Date(r.submitted_at).toLocaleString('vi-VN')} · Thời gian làm:{' '}
                        {formatDuration(r.exam_attempts?.started_at, r.submitted_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {pending ? (
                        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 text-sm px-3 py-1 gap-1.5">
                          <Clock className="h-3.5 w-3.5" />
                          Chờ giáo viên chấm
                        </Badge>
                      ) : allowed && gr ? (
                        <Badge variant="success" className="text-sm px-3 py-1 gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Đã chấm: {gr.total_score}/{gr.max_score} ({gr.percentage}%)
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-sm px-3 py-1">
                          Đã chấm (chờ công bố)
                        </Badge>
                      )}
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {groupedByExam.map(([examId, group]) => (
            <Card key={examId} className="rounded-3xl">
              <CardHeader>
                <CardTitle className="text-lg">
                  {group.title}{' '}
                  <span className="text-sm font-normal text-muted-foreground">({group.subject})</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {group.items.map((r) => {
                  const pending = isPendingGrading(r);
                  const gr = r.exam_attempts?.grading_results;
                  return (
                    <Link
                      key={r.id}
                      href={`/submissions/${r.id}`}
                      className="w-full text-left flex items-center justify-between rounded-2xl border p-3.5 text-base hover:border-primary transition-all"
                    >
                      <span>
                        Lần làm bài #{r.exam_attempts?.attempt_number ?? 1} ·{' '}
                        {formatDuration(r.exam_attempts?.started_at, r.submitted_at)}
                      </span>
                      <div className="flex items-center gap-2">
                        <Badge variant={pending ? 'secondary' : 'success'}>
                          {pending ? 'Chờ chấm' : gr ? `${gr.total_score}/${gr.max_score}` : 'Đã chấm'}
                        </Badge>
                        <span className="text-sm text-muted-foreground">
                          {new Date(r.submitted_at).toLocaleDateString('vi-VN')} →
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
