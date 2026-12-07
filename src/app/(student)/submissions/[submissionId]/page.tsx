'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, BookMarked, ChevronLeft, ChevronRight, Clock, FileCheck2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MathContent } from '@/components/exam-workspace/MathContent';
import {
  ReadableAnswerCard,
  buildCorrectPayload,
  type ReadableOptionItem,
} from '@/components/exam-workspace/ReadableAnswerCard';
import { ProgressiveLoadingOverlay } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';

interface SectionRow {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
}

interface AnswerRow {
  id: string;
  question_id: string;
  answer_payload: Record<string, unknown>;
  final_score: number | null;
  teacher_comment: string | null;
  questions: {
    id: string;
    section_id: string | null;
    prompt_html: string;
    type: string;
    points: number;
    explanation_html: string | null;
    answer_key: Record<string, unknown> | null;
    question_options: ReadableOptionItem[];
  } | null;
}

interface SubmissionMeta {
  id: string;
  exam_id?: string;
  submitted_at: string;
  client_receipt_hash: string;
  exams: { title: string; subjects: { name: string } | null } | null;
  exam_attempts: {
    attempt_number: number;
    started_at: string;
    grading_results: {
      total_score: number;
      max_score: number;
      percentage: number;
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
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) return `${hrs} giờ ${mins} phút ${secs} giây`;
  return `${mins} phút ${secs} giây`;
}

export default function StudentSubmissionDetailPage() {
  const { submissionId } = useParams<{ submissionId: string }>();
  const { toast } = useToast();

  const [loading, setLoading] = React.useState(true);
  const [submission, setSubmission] = React.useState<SubmissionMeta | null>(null);
  const [canViewResults, setCanViewResults] = React.useState(false);
  const [sections, setSections] = React.useState<SectionRow[]>([]);
  const [answers, setAnswers] = React.useState<AnswerRow[]>([]);
  const [activeSectionIdx, setActiveSectionIdx] = React.useState(0);

  React.useEffect(() => {
    fetch(`/api/submissions/${submissionId}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          toast({ title: 'Lỗi tải chi tiết bài làm', description: data.error, variant: 'destructive' });
          return;
        }
        setSubmission(data.submission);
        setCanViewResults(Boolean(data.canViewResults));
        setSections(data.sections ?? []);
        setAnswers(data.answers ?? []);
      })
      .catch(() => {
        toast({ title: 'Lỗi kết nối khi tải bài làm', variant: 'destructive' });
      })
      .finally(() => setLoading(false));
  }, [submissionId, toast]);

  const sectionPages = React.useMemo(() => {
    if (sections.length === 0) {
      return [{ id: 'all', title: 'Toàn bộ bài làm', items: answers }];
    }
    const groups = sections.map((s) => ({
      id: s.id,
      title: s.title,
      items: answers.filter((a) => a.questions?.section_id === s.id),
    }));
    const unsectioned = answers.filter(
      (a) => !a.questions?.section_id || !sections.some((s) => s.id === a.questions?.section_id)
    );
    if (unsectioned.length > 0) {
      groups.push({ id: 'other', title: 'Câu hỏi khác', items: unsectioned });
    }
    return groups.filter((g) => g.items.length > 0);
  }, [sections, answers]);

  const currentPage = sectionPages[activeSectionIdx] ?? sectionPages[0];
  const gr = submission?.exam_attempts?.grading_results;

  async function saveToMistakeNotebook(ans: AnswerRow) {
    if (!ans.questions || !submission?.exam_id) return;
    const res = await fetch('/api/mistakes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        examId: submission.exam_id,
        questionId: ans.question_id,
        submissionId: submission.id,
        studentAnswer: ans.answer_payload,
      }),
    });
    if (!res.ok) {
      toast({ title: 'Không thể lưu vào Sổ lỗi sai', variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã lưu câu hỏi vào Sổ lỗi sai', variant: 'success' });
  }

  return (
    <div className="space-y-6 w-full max-w-6xl mx-auto">
      <ProgressiveLoadingOverlay
        visible={loading}
        title="Đang tải chi tiết bài làm..."
        steps={[
          { label: 'Thông tin biên nhận & Thời gian', status: submission ? 'done' : 'loading' },
          { label: 'Cấu trúc Phần đề thi', status: sections.length > 0 || !loading ? 'done' : 'loading' },
          { label: 'Câu trả lời & Đáp án', status: answers.length > 0 || !loading ? 'done' : 'loading' },
        ]}
      />
      <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="space-y-1.5">
          <Link
            href="/submissions"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Quay lại lịch sử nộp bài
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">
            {submission?.exams?.title ?? 'Chi tiết bài làm'}
          </h1>
          {submission && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <FileCheck2 className="h-4 w-4" />
                Lần {submission.exam_attempts?.attempt_number ?? 1} · Biên nhận:{' '}
                <code className="font-mono text-xs">{submission.client_receipt_hash}</code>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4" />
                Bắt đầu:{' '}
                {submission.exam_attempts?.started_at
                  ? new Date(submission.exam_attempts.started_at).toLocaleString('vi-VN')
                  : '—'}
              </span>
              <span>
                Nộp bài: {new Date(submission.submitted_at).toLocaleString('vi-VN')}
              </span>
              <span className="font-semibold text-foreground">
                Thời gian làm:{' '}
                {formatDuration(submission.exam_attempts?.started_at, submission.submitted_at)}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {canViewResults && gr ? (
            <Badge variant="success" className="text-base px-4 py-1.5">
              Tổng điểm: {gr.total_score} / {gr.max_score} ({gr.percentage}%)
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-sm px-3 py-1">
              Chờ giáo viên công bố điểm
            </Badge>
          )}
        </div>
      </div>

      {canViewResults && gr?.feedback && (
        <div className="rounded-2xl border bg-emerald-500/10 p-4 text-sm">
          <strong>Nhận xét chung của giáo viên:</strong> {gr.feedback}
        </div>
      )}

      {/* Phân trang theo từng Phần */}
      {!loading && sectionPages.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-3">
          <div className="flex flex-wrap gap-2">
            {sectionPages.map((pg, idx) => (
              <Button
                key={pg.id}
                size="sm"
                variant={idx === activeSectionIdx ? 'default' : 'outline'}
                onClick={() => setActiveSectionIdx(idx)}
              >
                {pg.title} ({pg.items.length} câu)
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={activeSectionIdx === 0}
              onClick={() => setActiveSectionIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft className="h-4 w-4" /> Phần trước
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={activeSectionIdx >= sectionPages.length - 1}
              onClick={() => setActiveSectionIdx((i) => Math.min(sectionPages.length - 1, i + 1))}
            >
              Phần sau <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {!currentPage || currentPage.items.length === 0 ? (
        <p className="text-base text-muted-foreground">Không có dữ liệu câu trả lời.</p>
      ) : (
        <div className="space-y-4">
          {currentPage.items.map((a, idx) => {
            const q = a.questions;
            const opts = q?.question_options ?? [];
            const correctPayload =
              canViewResults && q ? buildCorrectPayload(q.type, q.answer_key, opts) : null;

            return (
              <Card key={a.id}>
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                  <CardTitle className="text-base">
                    Câu {idx + 1} · {q?.type ?? ''}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    {canViewResults && (
                      <Badge variant="outline" className="text-sm">
                        {a.final_score ?? 0} / {q?.points ?? 1} điểm
                      </Badge>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => saveToMistakeNotebook(a)}
                      className="gap-1.5"
                    >
                      <BookMarked className="h-3.5 w-3.5" />
                      Lưu vào Sổ lỗi sai
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-base">
                  <MathContent html={q?.prompt_html ?? ''} />

                  <div className={canViewResults && correctPayload ? 'grid gap-4 md:grid-cols-2' : ''}>
                    <div className="rounded-xl border bg-muted/25 p-4 space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Bài làm của bạn
                      </p>
                      <ReadableAnswerCard
                        type={q?.type ?? ''}
                        payload={a.answer_payload}
                        options={opts}
                        tone="student"
                      />
                    </div>

                    {canViewResults && correctPayload && (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2.5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                          Đáp án đúng
                        </p>
                        <ReadableAnswerCard
                          type={q?.type ?? ''}
                          payload={correctPayload}
                          options={opts}
                          tone="correct"
                        />
                      </div>
                    )}
                  </div>

                  {canViewResults && q?.explanation_html && (
                    <div className="rounded-xl border bg-background p-3.5 text-sm text-muted-foreground">
                      <strong>Giải thích:</strong> <MathContent html={q.explanation_html} />
                    </div>
                  )}

                  {canViewResults && a.teacher_comment && (
                    <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 text-sm">
                      <strong>Nhận xét của giáo viên:</strong> {a.teacher_comment}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
