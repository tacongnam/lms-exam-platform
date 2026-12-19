'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Clock, FileCheck2, Timer } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  return `${mins}p ${secs}s`;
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
  const [viewMode, setViewMode] = React.useState<'history' | 'by_exam'>('by_exam');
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
    <div className="space-y-5 w-full">
      {/* Metro Header & Summary Tiles */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-foreground/15 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#008299]">
            Kết quả & Lịch sử
          </p>
          <h1 className="text-3xl font-light tracking-tight mt-0.5">Các lần nộp bài của bạn</h1>
        </div>

        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant={viewMode === 'by_exam' ? 'default' : 'outline'}
            onClick={() => setViewMode('by_exam')}
          >
            Nhóm theo đề thi
          </Button>
          <Button
            size="sm"
            variant={viewMode === 'history' ? 'default' : 'outline'}
            onClick={() => setViewMode('history')}
          >
            Theo thời gian
          </Button>
        </div>
      </div>

      {/* Interactive Status Filter Tiles */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => setStatusTab('all')}
          className={`metro-tile p-4 text-left flex items-center justify-between ${
            statusTab === 'all' ? 'bg-[#0050EF] text-white' : 'bg-card border-2 border-border hover:border-[#0050EF]'
          }`}
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider opacity-85">Tất cả</p>
            <p className="text-3xl font-light mt-1">{rows.length}</p>
          </div>
          <FileCheck2 className="h-7 w-7 opacity-80 hidden sm:block" />
        </button>

        <button
          type="button"
          onClick={() => setStatusTab('pending')}
          className={`metro-tile p-4 text-left flex items-center justify-between ${
            statusTab === 'pending' ? 'bg-[#D24726] text-white' : 'bg-card border-2 border-border hover:border-[#D24726]'
          }`}
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider opacity-85">Chờ chấm</p>
            <p className="text-3xl font-light mt-1">{pendingCount}</p>
          </div>
          <Clock className="h-7 w-7 opacity-80 hidden sm:block" />
        </button>

        <button
          type="button"
          onClick={() => setStatusTab('graded')}
          className={`metro-tile p-4 text-left flex items-center justify-between ${
            statusTab === 'graded' ? 'bg-[#008A00] text-white' : 'bg-card border-2 border-border hover:border-[#008A00]'
          }`}
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider opacity-85">Đã có điểm</p>
            <p className="text-3xl font-light mt-1">{gradedCount}</p>
          </div>
          <CheckCircle2 className="h-7 w-7 opacity-80 hidden sm:block" />
        </button>
      </div>

      <Input
        className="max-w-md h-10"
        placeholder="Tìm theo tên kỳ thi..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {loading ? (
        <p className="text-sm text-muted-foreground">Đang tải lịch sử nộp bài...</p>
      ) : filtered.length === 0 ? (
        <div className="border-2 border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Không có bài nộp nào trong mục này.
        </div>
      ) : viewMode === 'by_exam' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {groupedByExam.map(([examId, group]) => (
            <div key={examId} className="border-2 border-border bg-card flex flex-col">
              <div className="bg-[#1D1D1D] text-white px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wider text-[#00ABA9] font-bold">
                    {group.subject}
                  </p>
                  <h2 className="font-semibold text-sm truncate">{group.title}</h2>
                </div>
                <span className="bg-white/15 px-2.5 py-0.5 text-xs font-bold shrink-0">
                  {group.items.length} lần nộp
                </span>
              </div>

              <div className="divide-y divide-border">
                {group.items.map((r) => {
                  const pending = isPendingGrading(r);
                  const gr = r.exam_attempts?.grading_results;
                  const allowed = canViewScore(r);
                  const pct = gr?.percentage ?? 0;

                  return (
                    <Link
                      key={r.id}
                      href={`/submissions/${r.id}`}
                      className="flex items-center gap-3 p-3.5 hover:bg-muted/60 transition-colors"
                    >
                      <div
                        className={`h-11 w-14 flex flex-col items-center justify-center text-white shrink-0 font-bold ${
                          pending ? 'bg-[#D24726]' : 'bg-[#008A00]'
                        }`}
                      >
                        <span className="text-[10px] uppercase opacity-85">Lần</span>
                        <span className="text-base leading-none">#{r.exam_attempts?.attempt_number ?? 1}</span>
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Timer className="h-3.5 w-3.5" />
                            {formatDuration(r.exam_attempts?.started_at, r.submitted_at)}
                          </span>
                          <span>{new Date(r.submitted_at).toLocaleString('vi-VN')}</span>
                        </div>

                        {pending ? (
                          <p className="text-xs font-bold text-[#D24726]">Đang chờ giáo viên chấm điểm</p>
                        ) : allowed && gr ? (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span className="text-[#008A00]">
                                {gr.total_score} / {gr.max_score} điểm ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-muted overflow-hidden">
                              <div
                                className="h-full bg-[#008A00]"
                                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs font-semibold text-muted-foreground">Đã chấm — chờ công bố</p>
                        )}
                      </div>

                      <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((r) => {
            const gr = r.exam_attempts?.grading_results;
            const pending = isPendingGrading(r);
            const allowed = canViewScore(r);
            return (
              <Link
                key={r.id}
                href={`/submissions/${r.id}`}
                className={`border-2 bg-card p-4 flex flex-col justify-between gap-3 transition-colors ${
                  pending ? 'border-[#D24726]/60 hover:border-[#D24726]' : 'border-border hover:border-[#008A00]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block bg-[#1D1D1D] text-white text-[10px] font-bold px-2 py-0.5 uppercase mb-1.5">
                      Lần #{r.exam_attempts?.attempt_number ?? 1}
                    </span>
                    <p className="font-bold text-sm leading-snug line-clamp-2">
                      {r.exams?.title ?? 'Kỳ thi'}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(r.submitted_at).toLocaleString('vi-VN')} ·{' '}
                      {formatDuration(r.exam_attempts?.started_at, r.submitted_at)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border">
                  {pending ? (
                    <Badge variant="warning">Chờ giáo viên chấm</Badge>
                  ) : allowed && gr ? (
                    <Badge variant="success">
                      {gr.total_score}/{gr.max_score} ({gr.percentage}%)
                    </Badge>
                  ) : (
                    <Badge variant="secondary">Chờ công bố</Badge>
                  )}
                  <span className="text-xs font-bold text-[#0050EF] inline-flex items-center gap-1">
                    Xem kết quả <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
