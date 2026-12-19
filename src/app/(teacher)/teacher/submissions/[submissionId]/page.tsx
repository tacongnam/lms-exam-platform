'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Lock, Unlock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MathContent } from '@/components/exam-workspace/MathContent';
import { QrPdfSubmissionCard, extractQrPdfCode, parseQrPdfPrompt } from '@/components/exam-workspace/QrPdfSubmissionCard';
import {
  ReadableAnswerCard,
  buildCorrectPayload,
  type ReadableOptionItem,
} from '@/components/exam-workspace/ReadableAnswerCard';
import { isAutoGradable } from '@/lib/scoring/auto-grader';
import { useUnsavedChanges } from '@/components/layout/UnsavedChangesProvider';
import { ProgressiveLoadingOverlay } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import type { QuestionType } from '@/types/exam';

interface SectionRow {
  id: string;
  title: string;
  sort_order: number;
}

interface AnswerDetail {
  id: string;
  question_id: string;
  answer_payload: Record<string, unknown>;
  auto_score: number | null;
  manual_score: number | null;
  final_score: number | null;
  teacher_comment: string | null;
  questions: {
    id: string;
    section_id: string | null;
    prompt_html: string;
    type: QuestionType;
    points: number;
    sort_order: number;
    answer_key: Record<string, unknown>;
    question_options: ReadableOptionItem[];
  } | null;
}

export default function TeacherSubmissionDetailPage() {
  const { submissionId } = useParams<{ submissionId: string }>();
  const { toast } = useToast();
  const { setDirty } = useUnsavedChanges();

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [attemptId, setAttemptId] = React.useState('');
  const [studentName, setStudentName] = React.useState('');
  const [examTitle, setExamTitle] = React.useState('');
  const [timeMeta, setTimeMeta] = React.useState('');
  const [sections, setSections] = React.useState<SectionRow[]>([]);
  const [activeSectionIdx, setActiveSectionIdx] = React.useState(0);
  const [answers, setAnswers] = React.useState<AnswerDetail[]>([]);
  const [scores, setScores] = React.useState<Record<string, number>>({});
  const [comments, setComments] = React.useState<Record<string, string>>({});
  const [unlockedAutoIds, setUnlockedAutoIds] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    const supabase = createClient();
    supabase
      .from('submissions')
      .select('attempt_id, exam_id, submitted_at, exams(title), profiles(full_name), exam_attempts(started_at)')
      .eq('id', submissionId)
      .single()
      .then(async ({ data: sub, error: subErr }) => {
        if (subErr || !sub) {
          setLoading(false);
          toast({ title: 'Lỗi tải bài nộp', description: subErr?.message, variant: 'destructive' });
          return;
        }
        setAttemptId(sub.attempt_id);
        setExamTitle((sub.exams as unknown as { title?: string } | null)?.title ?? 'Kỳ thi');
        setStudentName((sub.profiles as unknown as { full_name?: string } | null)?.full_name ?? 'Học sinh');

        const startedAt = (sub.exam_attempts as unknown as { started_at?: string } | null)?.started_at;
        if (startedAt && sub.submitted_at) {
          const sec = Math.max(
            0,
            Math.floor((new Date(sub.submitted_at).getTime() - new Date(startedAt).getTime()) / 1000)
          );
          setTimeMeta(`Thời gian làm: ${Math.floor(sec / 60)} phút ${sec % 60} giây · Nộp lúc ${new Date(sub.submitted_at).toLocaleString('vi-VN')}`);
        }

        const [secRes, ansRes] = await Promise.all([
          supabase
            .from('exam_sections')
            .select('id, title, sort_order')
            .eq('exam_id', sub.exam_id)
            .order('sort_order', { ascending: true }),
          supabase
            .from('attempt_answers')
            .select(
              'id, question_id, answer_payload, auto_score, manual_score, final_score, teacher_comment, questions(id, section_id, prompt_html, type, points, sort_order, answer_key, question_options(id, label, content_html, match_target, is_correct))'
            )
            .eq('attempt_id', sub.attempt_id),
        ]);

        setLoading(false);
        if (ansRes.error) {
          toast({ title: 'Lỗi tải câu trả lời', description: ansRes.error.message, variant: 'destructive' });
          return;
        }

        setSections((secRes.data as SectionRow[]) ?? []);
        const list = ((ansRes.data as unknown as AnswerDetail[]) ?? []).sort(
          (a, b) => (a.questions?.sort_order ?? 0) - (b.questions?.sort_order ?? 0)
        );
        setAnswers(list);
        const sMap: Record<string, number> = {};
        const cMap: Record<string, string> = {};
        list.forEach((a) => {
          sMap[a.question_id] = Number(a.final_score ?? a.auto_score ?? 0);
          cMap[a.question_id] = a.teacher_comment ?? '';
        });
        setScores(sMap);
        setComments(cMap);
        setDirty(false);
      });
  }, [submissionId, toast, setDirty]);

  React.useEffect(() => {
    return () => setDirty(false);
  }, [setDirty]);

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

  async function saveAndFinalizeAll() {
    for (const a of answers) {
      const maxPts = Number(a.questions?.points ?? 1);
      const val = scores[a.question_id] ?? 0;
      if (val < 0 || val > maxPts) {
        toast({
          title: 'Điểm không hợp lệ',
          description: `Điểm câu hỏi phải từ 0 đến ${maxPts}.`,
          variant: 'destructive',
        });
        return;
      }
    }

    setSaving(true);
    try {
      let lastRes: { totalScore?: number; maxScore?: number } = {};
      for (let i = 0; i < answers.length; i++) {
        const a = answers[i];
        const isLast = i === answers.length - 1;
        const res = await fetch('/api/grading/manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attemptId,
            questionId: a.question_id,
            manualScore: scores[a.question_id] ?? 0,
            comment: comments[a.question_id] ?? '',
            finalize: isLast,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast({ title: 'Lưu điểm thất bại', description: data.error, variant: 'destructive' });
          return;
        }
        lastRes = data;
      }
      setDirty(false);
      toast({
        title: 'Đã lưu & hoàn tất chấm bài',
        description: `Tổng điểm: ${lastRes.totalScore ?? 0}/${lastRes.maxScore ?? 0}`,
        variant: 'success',
      });
    } finally {
      setSaving(false);
    }
  }

  const totalAssigned = answers.reduce((sum, a) => sum + Number(scores[a.question_id] ?? 0), 0);
  const totalMax = answers.reduce((sum, a) => sum + Number(a.questions?.points ?? 1), 0);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <Link
            href="/teacher/submissions"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Quay lại danh sách bài nộp
          </Link>
          <h1 className="text-2xl font-bold tracking-tight mt-1">
            Chấm bài: {studentName} — {examTitle}
          </h1>
          {timeMeta && <p className="text-sm text-muted-foreground mt-0.5">{timeMeta}</p>}
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="text-sm px-3 py-1">
            Tổng: {totalAssigned.toFixed(2)} / {totalMax.toFixed(2)} điểm
          </Badge>
          <Button onClick={saveAndFinalizeAll} disabled={saving || loading} className="gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            {saving ? 'Đang lưu...' : 'Lưu và Hoàn tất chấm bài'}
          </Button>
        </div>
      </div>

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
        <p className="text-base text-muted-foreground">Không có câu trả lời nào.</p>
      ) : (
        <div className="space-y-4">
          {currentPage.items.map((a, idx) => {
            const q = a.questions;
            const maxPts = Number(q?.points ?? 1);
            const autoGraded = q ? isAutoGradable(q.type) : false;
            const isLocked = autoGraded && !unlockedAutoIds[a.question_id];
            const opts = q?.question_options ?? [];
            const correctPayload = q ? buildCorrectPayload(q.type, q.answer_key, opts) : null;

            return (
              <Card key={a.id}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                  <CardTitle className="text-base">
                    Câu {idx + 1} ({q?.type}) · Tối đa {maxPts} điểm
                  </CardTitle>
                  {autoGraded && (
                    <div className="flex items-center gap-2">
                      <Badge variant={isLocked ? 'secondary' : 'outline'}>
                        {isLocked ? 'Chấm tự động (Đã khóa)' : 'Đang mở sửa tay'}
                      </Badge>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="gap-1 h-8"
                        onClick={() =>
                          setUnlockedAutoIds((prev) => ({
                            ...prev,
                            [a.question_id]: !prev[a.question_id],
                          }))
                        }
                      >
                        {isLocked ? (
                          <>
                            <Unlock className="h-3.5 w-3.5" /> Mở khóa sửa điểm
                          </>
                        ) : (
                          <>
                            <Lock className="h-3.5 w-3.5" /> Khóa lại
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </CardHeader>

                <CardContent className="space-y-4 text-base">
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

                  <div className={correctPayload ? 'grid gap-4 md:grid-cols-2' : ''}>
                    <div className="rounded-xl border bg-muted/25 p-4 space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Bài làm của học sinh
                      </p>
                      <ReadableAnswerCard
                        type={q?.type ?? ''}
                        payload={a.answer_payload}
                        options={opts}
                        tone="student"
                      />
                    </div>

                    {correctPayload && (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2.5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                          Đáp án đúng (tham chiếu)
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

                  <div className="grid gap-3 sm:grid-cols-3 items-end">
                    <div>
                      <label className="text-xs font-medium">Điểm (0 – {maxPts})</label>
                      <Input
                        type="number"
                        min={0}
                        max={maxPts}
                        step={0.25}
                        disabled={isLocked}
                        value={String(scores[a.question_id] ?? 0)}
                        onChange={(e) => {
                          setDirty(true);
                          setScores((prev) => ({ ...prev, [a.question_id]: Number(e.target.value) }));
                        }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-medium">Nhận xét của giáo viên</label>
                      <Input
                        placeholder="Nhập nhận xét cho câu trả lời..."
                        value={String(comments[a.question_id] ?? '')}
                        onChange={(e) => {
                          setDirty(true);
                          setComments((prev) => ({ ...prev, [a.question_id]: e.target.value }));
                        }}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
