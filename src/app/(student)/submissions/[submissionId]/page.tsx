'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  Timer,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MathContent } from '@/components/exam-workspace/MathContent';
import { QrPdfSubmissionCard, extractQrPdfCode, parseQrPdfPrompt } from '@/components/exam-workspace/QrPdfSubmissionCard';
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
  if (hrs > 0) return `${hrs}g ${mins}p ${secs}s`;
  return `${mins}p ${secs}s`;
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
    <div className="w-full">
      <ProgressiveLoadingOverlay
        visible={loading}
        title="Đang tải chi tiết bài làm..."
        holdMs={150}
        steps={[
          { label: 'Thông tin biên nhận & Thời gian', status: submission ? 'done' : 'loading' },
          { label: 'Cấu trúc Phần đề thi', status: sections.length > 0 || !loading ? 'done' : 'loading' },
          { label: 'Câu trả lời & Đáp án', status: answers.length > 0 || !loading ? 'done' : 'loading' },
        ]}
      />

      <div className="flex flex-col md:flex-row gap-5 items-start">
        {/* Sticky Left Sidebar: Exam Info, Score, Section Tabs & Question Map */}
        <aside className="w-full md:w-72 lg:w-80 shrink-0 md:sticky md:top-4 space-y-3 bg-[#1D1D1D] text-white p-4 border-2 border-black">
          <Link
            href="/submissions"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/75 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Quay lại lịch sử nộp bài
          </Link>

          <div className="border-b border-white/15 pb-3 space-y-1">
            {submission?.exams?.subjects?.name && (
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#00ABA9]">
                {submission.exams.subjects.name}
              </p>
            )}
            <h1 className="text-lg font-semibold leading-snug">
              {submission?.exams?.title ?? 'Chi tiết bài làm'}
            </h1>
          </div>

          {/* Score Tile */}
          {canViewResults && gr ? (
            <div className="bg-[#008A00] p-3.5 space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider opacity-90">
                  Tổng điểm
                </span>
                <span className="text-2xl font-light">
                  {gr.total_score} / {gr.max_score}
                </span>
              </div>
              <div className="h-1.5 w-full bg-white/25 overflow-hidden">
                <div
                  className="h-full bg-white"
                  style={{ width: `${Math.min(100, Math.max(0, gr.percentage ?? 0))}%` }}
                />
              </div>
              <p className="text-xs font-semibold text-right">{gr.percentage}%</p>
            </div>
          ) : (
            <div className="bg-[#D24726] p-3 text-xs font-bold uppercase tracking-wide text-center">
              Chờ giáo viên chấm / công bố điểm
            </div>
          )}

          {/* Exam Submission Meta */}
          {submission && (
            <div className="space-y-1.5 text-xs text-white/80 border-b border-white/15 pb-3">
              <p className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <FileCheck2 className="h-3.5 w-3.5 text-[#00ABA9]" /> Lần nộp
                </span>
                <strong className="text-white">#{submission.exam_attempts?.attempt_number ?? 1}</strong>
              </p>
              <p className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Timer className="h-3.5 w-3.5 text-[#00ABA9]" /> Thời gian làm
                </span>
                <strong className="text-white">
                  {formatDuration(submission.exam_attempts?.started_at, submission.submitted_at)}
                </strong>
              </p>
              <p className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#00ABA9]" /> Nộp lúc
                </span>
                <span className="text-white text-right">
                  {new Date(submission.submitted_at).toLocaleString('vi-VN')}
                </span>
              </p>
              <p className="flex items-center justify-between gap-2">
                <span>Biên nhận</span>
                <code className="font-mono text-[11px] bg-white/10 px-1.5 py-0.5 text-white">
                  {submission.client_receipt_hash}
                </code>
              </p>
            </div>
          )}

          {/* Section Switcher Tabs (Stacked cleanly in Sticky Sidebar) */}
          {!loading && sectionPages.length > 0 && (
            <div className="space-y-1.5 border-b border-white/15 pb-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/60">
                Các phần bài thi
              </p>
              <div className="space-y-1">
                {sectionPages.map((pg, idx) => (
                  <button
                    key={pg.id}
                    type="button"
                    onClick={() => setActiveSectionIdx(idx)}
                    className={`w-full text-left px-3 py-2 text-xs font-semibold flex items-center justify-between transition-colors ${
                      idx === activeSectionIdx
                        ? 'bg-[#008299] text-white'
                        : 'bg-white/5 hover:bg-white/15 text-white/85'
                    }`}
                  >
                    <span className="truncate pr-2">{pg.title}</span>
                    <span className="font-mono text-[11px] shrink-0">{pg.items.length} câu</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Question Status Grid inside current section */}
          {currentPage && currentPage.items.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/60">
                Nhảy nhanh câu hỏi
              </p>
              <div className="grid grid-cols-5 gap-1">
                {currentPage.items.map((a, idx) => {
                  const pts = a.questions?.points ?? 1;
                  const score = a.final_score;
                  const bg = !canViewResults
                    ? 'bg-white/15 text-white'
                    : score === null || score === undefined
                    ? 'bg-[#D24726] text-white'
                    : score >= pts
                    ? 'bg-[#008A00] text-white'
                    : score > 0
                    ? 'bg-[#008299] text-white'
                    : 'bg-[#AC193D] text-white';

                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() =>
                        document.getElementById(`sub-q-${a.id}`)?.scrollIntoView({ block: 'start' })
                      }
                      className={`h-8 text-xs font-bold hover:opacity-85 ${bg}`}
                      title={`Câu ${idx + 1}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* Main Right Scrollable Answers Area */}
        <section className="flex-1 min-w-0 space-y-4 w-full">
          {canViewResults && gr?.feedback && (
            <div className="border-l-4 border-[#008A00] bg-card border border-border p-4 text-sm">
              <strong>Nhận xét chung của giáo viên:</strong> {gr.feedback}
            </div>
          )}

          {!loading && sectionPages.length > 1 && (
            <div className="flex items-center justify-between gap-2 bg-card border border-border px-3 py-2">
              <span className="text-sm font-bold">{currentPage?.title}</span>
              <div className="flex items-center gap-1.5">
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
                  <Card key={a.id} id={`sub-q-${a.id}`} className="border-2 scroll-mt-4">
                    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                      <CardTitle className="text-base flex items-center gap-2">
                        <span className="bg-[#0050EF] text-white text-xs font-bold px-2 py-0.5 uppercase">
                          Câu {idx + 1}
                        </span>
                        <span className="text-xs font-normal text-muted-foreground">{q?.type ?? ''}</span>
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        {canViewResults && (
                          <Badge variant={a.final_score === null ? 'warning' : (a.final_score ?? 0) >= (q?.points ?? 1) ? 'success' : 'outline'}>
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
                          Lưu Sổ lỗi sai
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4 text-base pt-4">
                      {(() => {
                        const qrCfg = parseQrPdfPrompt(q?.prompt_html ?? '');
                        if (qrCfg.isQrPdf) {
                          return (
                            <QrPdfSubmissionCard
                              config={qrCfg}
                              value={extractQrPdfCode(a.answer_payload, qrCfg.blankLabel)}
                              readOnly
                            />
                          );
                        }
                        return <MathContent html={q?.prompt_html ?? ''} />;
                      })()}

                      <div className={canViewResults && correctPayload ? 'grid gap-4 md:grid-cols-2' : ''}>
                        <div className="border border-border bg-muted/25 p-4 space-y-2.5">
                          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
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
                          <div className="border border-[#008A00]/40 bg-[#008A00]/5 p-4 space-y-2.5">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#008A00]">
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
                        <div className="border-l-4 border-[#008299] bg-muted/30 p-3.5 text-sm text-muted-foreground">
                          <strong>Giải thích:</strong> <MathContent html={q.explanation_html} />
                        </div>
                      )}

                      {canViewResults && a.teacher_comment && (
                        <div className="border-l-4 border-[#0050EF] bg-[#0050EF]/5 p-3.5 text-sm">
                          <strong>Nhận xét của giáo viên:</strong> {a.teacher_comment}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
