'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Eraser,
  Flag,
  HardDrive,
  Infinity as InfinityIcon,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Send,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useConfirmModal } from '@/components/ui/metro-modal';
import { useToast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { ProgressiveLoadingOverlay } from '@/components/ui/skeleton';
import { QuestionRenderer } from './QuestionRenderer';
import { MathContent } from './MathContent';
import {
  clearLocalDraft,
  finalizeLocalDraftWithReceipt,
  loadLocalDraft,
  saveLocalDraft,
  type LocalSaveStatus,
} from '@/lib/local-autosave/indexeddb';
import { EXAM_FONT_STEPS, getExamFontPx, saveExamFontPx } from '@/lib/local-prefs';
import { getRemainingSeconds } from '@/lib/exam-time/deadline';
import type { AnswerPayload, ExamMonitoringEvent, ExamQuestion } from '@/types/exam';

interface SectionInfo {
  id: string;
  title: string;
  description: string;
  material_html: string;
}

interface WorkspaceProps {
  userId: string;
  examId: string;
  attemptId: string;
  examTitle: string;
  startedAt: string;
  effectiveDeadline: string;
  closeAt: string;
  durationMinutes?: number;
  pdfSignedUrl: string | null;
  sections?: SectionInfo[];
  questions: ExamQuestion[];
  defaultBreakMinutes: number;
  previewMode?: boolean;
  backToEditHref?: string;
}

const SAVE_STATUS_LABELS: Record<LocalSaveStatus, string> = {
  saving_locally: 'Đang lưu...',
  saved_on_device: 'Đã lưu trên máy',
  recovery_available: 'Đã khôi phục nháp',
  storage_unavailable: 'Không lưu được cục bộ',
};

const ExamTimerBadge = React.memo(function ExamTimerBadge({
  effectiveDeadline,
  isUnlimitedTime,
  previewMode,
}: {
  effectiveDeadline: string;
  isUnlimitedTime: boolean;
  previewMode: boolean;
}) {
  const [remainingSec, setRemainingSec] = React.useState(() =>
    getRemainingSeconds(new Date(effectiveDeadline))
  );

  React.useEffect(() => {
    if (previewMode || isUnlimitedTime) return;
    const interval = setInterval(() => {
      setRemainingSec(getRemainingSeconds(new Date(effectiveDeadline)));
    }, 1000);
    return () => clearInterval(interval);
  }, [previewMode, isUnlimitedTime, effectiveDeadline]);

  if (isUnlimitedTime) {
    return (
      <Badge variant="secondary" className="gap-1.5">
        <InfinityIcon className="h-3.5 w-3.5" />
        Không giới hạn
      </Badge>
    );
  }

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const timeDisplay = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <Badge
      variant={remainingSec < 300 ? 'destructive' : 'outline'}
      className="gap-1 font-mono text-sm px-2.5 py-1 border-white/30 text-white bg-white/10"
    >
      <Clock className="h-3.5 w-3.5" />
      {timeDisplay}
    </Badge>
  );
});

const SectionMaterialPanel = React.memo(function SectionMaterialPanel({
  title,
  materialHtml,
  pdfSignedUrl,
  widthPct,
}: {
  title: string;
  materialHtml: string;
  pdfSignedUrl: string | null;
  widthPct: number;
}) {
  return (
    <section
      style={{ width: `${widthPct}%` }}
      className="h-full border-r-2 border-border bg-muted/20 hidden md:flex flex-col overflow-y-auto p-4 space-y-4"
    >
      {materialHtml && (
        <div className="border border-border bg-card p-4 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[#008299]">
            Tài liệu {title}
          </p>
          <MathContent html={materialHtml} />
        </div>
      )}
      {pdfSignedUrl && (
        <iframe
          src={pdfSignedUrl}
          title="Tài liệu đề thi"
          className="w-full flex-1 min-h-[420px] border border-border bg-white"
        />
      )}
    </section>
  );
});

const QuestionCard = React.memo(function QuestionCard({
  question,
  index,
  total,
  answer,
  isFlagged,
  userId,
  attemptId,
  fontPx,
  onAnswerChange,
  onClearAnswer,
  onToggleFlag,
}: {
  question: ExamQuestion;
  index: number;
  total: number;
  answer: AnswerPayload | undefined;
  isFlagged: boolean;
  userId: string;
  attemptId: string;
  fontPx: number;
  onAnswerChange: (questionId: string, next: AnswerPayload) => void;
  onClearAnswer: (questionId: string) => void;
  onToggleFlag: (questionId: string) => void;
}) {
  const handleChange = React.useCallback(
    (next: AnswerPayload) => onAnswerChange(question.id, next),
    [onAnswerChange, question.id]
  );
  const handleClear = React.useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onClearAnswer(question.id);
    },
    [onClearAnswer, question.id]
  );
  const handleFlag = React.useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onToggleFlag(question.id);
    },
    [onToggleFlag, question.id]
  );

  return (
    <div
      id={`exam-q-${question.id}`}
      style={{ fontSize: `${fontPx}px`, lineHeight: 1.6 }}
      className={`exam-q-card border-2 p-5 space-y-4 scroll-mt-16 ${
        isFlagged ? 'border-[#D24726] bg-[#D24726]/5' : 'border-border bg-card'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <span className="h-7 px-2.5 bg-[#0050EF] text-white inline-flex items-center text-xs font-bold uppercase tracking-wide">
            Câu {index + 1} / {total}
          </span>
          <Badge variant="outline">{question.points} điểm</Badge>
        </div>
        <div className="flex items-center gap-2">
          {answer !== undefined && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClear}
              className="gap-1.5 text-muted-foreground hover:text-[#AC193D]"
            >
              <Eraser className="h-3.5 w-3.5" />
              Xóa đáp án
            </Button>
          )}
          <Button
            type="button"
            variant={isFlagged ? 'default' : 'outline'}
            size="sm"
            onClick={handleFlag}
            className={`gap-1.5 ${
              isFlagged ? 'bg-[#D24726] hover:bg-[#B33B1F] text-white border-[#D24726]' : ''
            }`}
          >
            <Flag className={`h-3.5 w-3.5 ${isFlagged ? 'fill-current' : ''}`} />
            {isFlagged ? 'Đã đánh dấu' : 'Đánh dấu'}
          </Button>
        </div>
      </div>

      <QuestionRenderer
        question={question}
        answer={answer}
        userId={userId}
        attemptId={attemptId}
        onChange={handleChange}
      />
    </div>
  );
});

export function ExamWorkspaceClient({
  userId,
  examId,
  attemptId,
  examTitle,
  startedAt,
  effectiveDeadline,
  closeAt,
  durationMinutes = 60,
  pdfSignedUrl,
  sections = [],
  questions,
  defaultBreakMinutes,
  previewMode = false,
  backToEditHref,
}: WorkspaceProps) {
  const router = useRouter();
  const { confirmModal } = useConfirmModal();
  const { toast } = useToast();
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const isUnlimitedTime = durationMinutes === 0;

  const sectionGroups = React.useMemo(() => {
    if (sections.length === 0) {
      return [
        { id: 'all', title: 'Phần 1', description: '', material_html: '', questions },
      ];
    }
    const groups = sections.map((s) => ({
      ...s,
      questions: questions.filter((q) => q.section_id === s.id),
    }));
    const unsectioned = questions.filter(
      (q) => !q.section_id || !sections.some((s) => s.id === q.section_id)
    );
    if (unsectioned.length > 0) {
      groups.push({ id: 'other', title: 'Câu hỏi khác', description: '', material_html: '', questions: unsectioned });
    }
    const nonEmpty = groups.filter((g) => g.questions.length > 0);
    return nonEmpty.length > 0 ? nonEmpty : groups;
  }, [sections, questions]);

  const [enteredExam, setEnteredExam] = React.useState(previewMode);
  const [stepDraftDone, setStepDraftDone] = React.useState(previewMode);
  const [fullscreenError, setFullscreenError] = React.useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  React.useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);
  const [activeSectionIdx, setActiveSectionIdx] = React.useState(0);
  const [sectionQuestionIdx, setSectionQuestionIdx] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<string, AnswerPayload>>({});
  const [flaggedIds, setFlaggedIds] = React.useState<string[]>([]);
  const [events, setEvents] = React.useState<ExamMonitoringEvent[]>([]);
  const [saveStatus, setSaveStatus] = React.useState<LocalSaveStatus>('saved_on_device');
  const [fontPx, setFontPx] = React.useState<number>(16);

  const activeSection = sectionGroups[activeSectionIdx] ?? sectionGroups[0];
  const sectionQuestions = activeSection?.questions ?? [];
  const hasLeftMaterial = Boolean(pdfSignedUrl || activeSection?.material_html);

  const [leftCollapsed, setLeftCollapsed] = React.useState(!hasLeftMaterial);
  const [leftWidthPct, setLeftWidthPct] = React.useState(45);

  const [breakModalOpen, setBreakModalOpen] = React.useState(false);
  const [breakMinutes, setBreakMinutes] = React.useState(
    Math.min(60, Math.max(30, defaultBreakMinutes || 45))
  );
  const [submitModalOpen, setSubmitModalOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [isSubmitted, setIsSubmitted] = React.useState(false);
  const submittedRef = React.useRef(false);
  const hadExistingDraftRef = React.useRef(false);
  const saveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [discardingPrep, setDiscardingPrep] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const flaggedSet = React.useMemo(() => new Set(flaggedIds), [flaggedIds]);

  React.useEffect(() => {
    const id = window.setTimeout(() => {
      setFontPx(getExamFontPx());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  React.useEffect(() => {
    const id = window.setTimeout(() => {
      setLeftCollapsed(!hasLeftMaterial);
    }, 0);
    return () => window.clearTimeout(id);
  }, [hasLeftMaterial, activeSectionIdx]);

  const requestFullscreenSafely = React.useCallback(async () => {
    setFullscreenError(null);
    try {
      const target = document.documentElement;
      if (target.requestFullscreen && !document.fullscreenElement) {
        await target.requestFullscreen();
      }
      setEnteredExam(true);
    } catch {
      setFullscreenError(
        'Trình duyệt không cho phép tự động toàn màn hình. Bạn có thể nhấn Tiếp tục để vào làm bài.'
      );
    }
  }, []);

  const toggleFullscreen = React.useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        const target = document.documentElement;
        if (target.requestFullscreen) {
          await target.requestFullscreen();
        }
      }
    } catch {
      // Ignore browser fullscreen denial
    }
  }, []);

  const handleExitExam = React.useCallback(async () => {
    const ok = await confirmModal({
      title: 'Thoát khỏi màn hình làm bài',
      content: (
        <p>
          Bạn muốn tạm rời khỏi bài thi <strong>{examTitle}</strong> và quay về danh sách kỳ thi?
        </p>
      ),
      note: 'Toàn bộ câu trả lời hiện tại sẽ được lưu tự động trên máy (IndexedDB). Đồng hồ tính giờ của hệ thống vẫn tiếp tục chạy cho đến khi hết hạn.',
      variant: 'warning',
      cancelLabel: 'Tiếp tục làm bài',
      confirmLabel: 'Lưu nháp & Thoát',
    });
    if (!ok) return;

    try {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      await saveLocalDraft({
        userId,
        examId,
        attemptId,
        currentQuestionIndex: sectionQuestionIdx,
        flaggedQuestionIds: flaggedIds,
        answers,
        events,
        attemptMetadata: { startedAt, effectiveDeadline, examTitle },
        status: 'in_progress',
      });
      toast({
        title: 'Đã lưu nháp bài làm trên thiết bị',
        description: 'Bạn có thể mở lại kỳ thi bất kỳ lúc nào trong thời gian làm bài để tiếp tục.',
        variant: 'success',
      });
    } catch {
      toast({
        title: 'Không thể lưu nháp cục bộ trước khi thoát',
        description: 'Bộ nhớ trình duyệt đang bị hạn chế hoặc đầy. Hãy kiểm tra lại bài làm khi quay lại.',
        variant: 'destructive',
      });
    }

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
    router.push('/exams');
  }, [confirmModal, examTitle, userId, examId, attemptId, sectionQuestionIdx, flaggedIds, answers, events, startedAt, effectiveDeadline, router, toast]);

  React.useEffect(() => {
    if (previewMode) {
      const id = window.setTimeout(() => setStepDraftDone(true), 0);
      return () => window.clearTimeout(id);
    }
    let mounted = true;
    loadLocalDraft(userId, examId, attemptId)
      .then((draft) => {
        if (!mounted) return;
        if (draft && draft.status === 'in_progress') {
          hadExistingDraftRef.current = Object.keys(draft.answers ?? {}).length > 0;
          setAnswers(draft.answers ?? {});
          setFlaggedIds(draft.flaggedQuestionIds ?? []);
          setEvents(draft.events ?? []);
          setSaveStatus('recovery_available');
        }
      })
      .catch(() => {
        if (mounted) setSaveStatus('storage_unavailable');
      })
      .finally(() => {
        if (mounted) setStepDraftDone(true);
      });
    return () => {
      mounted = false;
    };
  }, [previewMode, userId, examId, attemptId]);

  const isFirstSaveRef = React.useRef(true);
  React.useEffect(() => {
    if (previewMode || !stepDraftDone || !enteredExam || isSubmitted || submittedRef.current) return;
    if (isFirstSaveRef.current) {
      isFirstSaveRef.current = false;
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    const savingHintId = window.setTimeout(() => {
      if (!submittedRef.current) setSaveStatus('saving_locally');
    }, 0);
    saveTimerRef.current = setTimeout(() => {
      saveLocalDraft({
        userId,
        examId,
        attemptId,
        currentQuestionIndex: sectionQuestionIdx,
        flaggedQuestionIds: flaggedIds,
        answers,
        events,
        attemptMetadata: { startedAt, effectiveDeadline, examTitle },
        status: 'in_progress',
      })
        .then(() => setSaveStatus('saved_on_device'))
        .catch(() => setSaveStatus('storage_unavailable'));
    }, 600);
    return () => {
      window.clearTimeout(savingHintId);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [previewMode, stepDraftDone, enteredExam, isSubmitted, userId, examId, attemptId, sectionQuestionIdx, flaggedIds, answers, events, startedAt, effectiveDeadline, examTitle]);

  React.useEffect(() => {
    if (previewMode || isSubmitted) return;
    const ms = breakMinutes * 60 * 1000;
    const timer = setInterval(() => {
      if (!submittedRef.current && new Date() < new Date(closeAt)) {
        setBreakModalOpen(true);
      }
    }, ms);
    return () => clearInterval(timer);
  }, [previewMode, isSubmitted, breakMinutes, closeAt]);

  React.useEffect(() => {
    if (!enteredExam || previewMode || isSubmitted) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (submittedRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [enteredExam, previewMode, isSubmitted]);

  const startDraggingDivider = React.useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    function onMove(ev: MouseEvent) {
      const pct = (ev.clientX / window.innerWidth) * 100;
      setLeftWidthPct(Math.min(70, Math.max(25, pct)));
    }
    function onUp() {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  const handleAnswerChange = React.useCallback((questionId: string, next: AnswerPayload) => {
    setAnswers((prev) => ({ ...prev, [questionId]: next }));
  }, []);

  const handleClearAnswer = React.useCallback((questionId: string) => {
    setAnswers((prev) => {
      if (!(questionId in prev)) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  }, []);

  const handleToggleFlag = React.useCallback((questionId: string) => {
    setFlaggedIds((prev) =>
      prev.includes(questionId) ? prev.filter((id) => id !== questionId) : [...prev, questionId]
    );
  }, []);

  const switchSection = React.useCallback((nextIdx: number) => {
    setActiveSectionIdx(nextIdx);
    setSectionQuestionIdx(0);
  }, []);

  const stepFontSize = React.useCallback((delta: number) => {
    setFontPx((prev) => {
      const idx = EXAM_FONT_STEPS.findIndex((v) => v >= prev);
      const curIdx = idx === -1 ? 2 : idx;
      const nextIdx = Math.min(EXAM_FONT_STEPS.length - 1, Math.max(0, curIdx + delta));
      const nextPx = EXAM_FONT_STEPS[nextIdx];
      saveExamFontPx(nextPx);
      return nextPx;
    });
  }, []);

  const resetFontSize = React.useCallback(() => {
    setFontPx(16);
    saveExamFontPx(16);
  }, []);

  const recordEvent = React.useCallback(
    (eventType: ExamMonitoringEvent['event_type']) => {
      if (previewMode) return;
      setEvents((prev) => [...prev, { event_type: eventType, occurred_at: new Date().toISOString() }]);
    },
    [previewMode]
  );

  async function handleFinalSubmit() {
    if (previewMode) {
      setSubmitModalOpen(false);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch(`/api/attempts/${attemptId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers, events }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(
          data.error ?? 'Nộp bài thất bại. Câu trả lời của bạn vẫn được giữ an toàn trên thiết bị này.'
        );
        return;
      }

      submittedRef.current = true;
      setIsSubmitted(true);
      setBreakModalOpen(false);
      setSubmitModalOpen(false);
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      await finalizeLocalDraftWithReceipt({
        userId,
        examId,
        attemptId,
        submissionId: data.submissionId,
        submittedAt: data.submittedAt,
        receiptHash: data.receiptHash,
      }).catch(() => {});

      await clearLocalDraft(userId, examId, attemptId).catch(() => {});

      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
      }

      router.push(`/submissions/${data.submissionId}?submitted=${data.receiptHash}`);
      router.refresh();
    } catch {
      setSubmitError('Lỗi kết nối mạng. Bài làm vẫn được lưu cục bộ trên máy—vui lòng thử nộp lại.');
    } finally {
      setSubmitting(false);
    }
  }

  const gradableQuestions = React.useMemo(
    () => questions.filter((q) => q.type !== 'text'),
    [questions]
  );
  const answeredCount = React.useMemo(
    () => gradableQuestions.filter((q) => answers[q.id] !== undefined).length,
    [gradableQuestions, answers]
  );
  const unansweredCount = gradableQuestions.length - answeredCount;
  const workspaceLoading = !stepDraftDone;

  return (
    <div ref={containerRef} className="h-screen flex flex-col bg-background text-foreground overflow-hidden">
      {!previewMode && (
        <ProgressiveLoadingOverlay
          visible={workspaceLoading}
          title="Đang chuẩn bị phòng thi..."
          holdMs={150}
          steps={[{ label: 'Khôi phục bài làm nháp trên máy', status: stepDraftDone ? 'done' : 'loading' }]}
        />
      )}
      {!previewMode && (
        <ProgressiveLoadingOverlay
          visible={isSubmitted}
          title="Đã nộp bài thành công!"
          holdMs={0}
          steps={[
            { label: 'Đã ghi nhận bài làm trên hệ thống', status: 'done' },
            { label: 'Đang chuyển tới trang xem kết quả', status: 'loading' },
          ]}
        />
      )}

      {!enteredExam && !previewMode && (
        <div className="fixed inset-0 z-50 bg-[#1D1D1D] text-white flex items-center justify-center p-4">
          <div className="bg-[#008299] max-w-md w-full p-7 space-y-5 border-2 border-white/20">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-widest text-white/80">
                Chuẩn bị vào phòng thi
              </p>
              <h2 className="text-2xl font-light tracking-tight">{examTitle}</h2>
            </div>
            <p className="text-sm text-white/90 leading-relaxed">
              Kỳ thi gồm <strong>{sectionGroups.length}</strong> phần và{' '}
              <strong>{questions.length}</strong> câu hỏi. Thời lượng:{' '}
              <strong>{isUnlimitedTime ? 'Không giới hạn' : `${durationMinutes} phút`}</strong>.
              Hệ thống sẽ bật toàn màn hình ban đầu để bạn tập trung làm bài.
            </p>
            {fullscreenError && (
              <div className="bg-[#D24726] p-3 text-xs text-white font-medium">
                {fullscreenError}
              </div>
            )}
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={requestFullscreenSafely}
                  className="metro-tile flex-1 h-11 bg-white text-[#1D1D1D] font-bold text-sm hover:bg-white/90"
                >
                  Toàn màn hình &amp; Bắt đầu làm bài
                </button>
                <button
                  type="button"
                  disabled={discardingPrep}
                  onClick={async () => {
                    setDiscardingPrep(true);
                    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
                    if (!hadExistingDraftRef.current) {
                      try {
                        await fetch(`/api/attempts/${attemptId}/manage`, { method: 'DELETE' });
                      } catch {
                        // Ignore network errors when leaving
                      }
                      await clearLocalDraft(userId, examId, attemptId).catch(() => {});
                    }
                    router.push('/exams');
                    router.refresh();
                  }}
                  className="metro-tile px-5 h-11 bg-[#1D1D1D] border border-white/40 text-white font-bold text-sm hover:bg-black disabled:opacity-60"
                >
                  {discardingPrep ? 'Đang thoát...' : 'Thoát'}
                </button>
              </div>
              {fullscreenError && (
                <button
                  type="button"
                  onClick={() => setEnteredExam(true)}
                  className="metro-tile w-full h-10 bg-white/15 border border-white/40 text-white font-semibold text-xs"
                >
                  Tiếp tục không toàn màn hình
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {previewMode && (
        <div className="bg-[#D24726] text-white px-4 py-1.5 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs font-semibold">
            Chế độ xem thử toàn đề của Giáo viên (giao diện học sinh) — Không lưu bài làm.
          </span>
          {backToEditHref && (
            <Link href={backToEditHref}>
              <Button size="sm" variant="outline" className="gap-1.5 bg-white text-[#1D1D1D] border-0 h-7 text-xs">
                <ArrowLeft className="h-3.5 w-3.5" /> Quay lại Exam Builder
              </Button>
            </Link>
          )}
        </div>
      )}

      {/* Horizontal Flat Metro Header */}
      <header className="h-14 border-b-2 border-border px-4 flex items-center justify-between gap-3 bg-[#1D1D1D] text-white shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {hasLeftMaterial && (
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:bg-white/10"
              onClick={() => setLeftCollapsed((c) => !c)}
              title={leftCollapsed ? 'Hiện tài liệu' : 'Ẩn tài liệu'}
            >
              {leftCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </Button>
          )}
          <h1 className="font-light text-lg truncate">{examTitle}</h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Expanded 8-level Font Size Switcher (12px–26px) */}
          <div className="hidden sm:flex items-center border border-white/25">
            <button
              type="button"
              onClick={() => stepFontSize(-1)}
              disabled={fontPx <= EXAM_FONT_STEPS[0]}
              className="px-2 h-7 text-xs font-bold hover:bg-white/15 disabled:opacity-40"
              title="Giảm cỡ chữ"
            >
              A-
            </button>
            <button
              type="button"
              onClick={resetFontSize}
              className="px-2 h-7 text-[11px] font-bold bg-[#008299] text-white"
              title="Đặt lại 16px"
            >
              {fontPx}px
            </button>
            <button
              type="button"
              onClick={() => stepFontSize(1)}
              disabled={fontPx >= EXAM_FONT_STEPS[EXAM_FONT_STEPS.length - 1]}
              className="px-2 h-7 text-xs font-bold hover:bg-white/15 disabled:opacity-40"
              title="Tăng cỡ chữ"
            >
              A+
            </button>
          </div>

          {!previewMode && (
            <Badge
              variant={saveStatus === 'storage_unavailable' ? 'destructive' : 'secondary'}
              className="gap-1"
            >
              <HardDrive className="h-3 w-3" />
              <span className="hidden md:inline">{SAVE_STATUS_LABELS[saveStatus]}</span>
            </Badge>
          )}

          <ExamTimerBadge
            effectiveDeadline={effectiveDeadline}
            isUnlimitedTime={isUnlimitedTime}
            previewMode={previewMode}
          />

          <Button
            variant="ghost"
            size="icon"
            className="text-white hover:bg-white/10 rounded-none"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>

          {!previewMode && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={handleExitExam}
                className="gap-1.5 bg-transparent border-white/35 text-white hover:bg-white/15 rounded-none"
                title="Lưu nháp cục bộ và thoát về danh sách kỳ thi"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Thoát</span>
              </Button>
              <Button
                size="sm"
                onClick={() => setSubmitModalOpen(true)}
                className="gap-1.5 bg-[#008A00] hover:bg-[#006E00] text-white rounded-none"
              >
                <Send className="h-3.5 w-3.5" />
                Nộp bài
              </Button>
            </>
          )}
        </div>
      </header>

      {/* Horizontal Section Tabs Bar */}
      <div className="bg-card border-b border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {sectionGroups.map((sec, idx) => {
            const secAnswered = sec.questions.filter((q) => answers[q.id] !== undefined).length;
            const active = idx === activeSectionIdx;
            return (
              <button
                key={sec.id}
                onClick={() => switchSection(idx)}
                className={`px-3.5 py-1.5 text-sm font-semibold border transition-colors ${
                  active
                    ? 'bg-[#0050EF] text-white border-[#0050EF]'
                    : 'bg-background hover:bg-accent text-foreground border-border'
                }`}
              >
                {sec.title} ({secAnswered}/{sec.questions.length})
              </button>
            );
          })}
        </div>
        {!previewMode && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground shrink-0">
            <label className="hidden md:inline">Nhắc nghỉ:</label>
            <select
              value={breakMinutes}
              onChange={(e) => setBreakMinutes(Number(e.target.value))}
              className="border border-border bg-background px-2 py-0.5 text-xs"
            >
              <option value={30}>30 phút</option>
              <option value={45}>45 phút</option>
              <option value={60}>60 phút</option>
            </select>
          </div>
        )}
      </div>

      {/* Dual-Panel Split View Workspace */}
      <div className="flex-1 flex min-h-0 relative">
        {!leftCollapsed && hasLeftMaterial && (
          <>
            <SectionMaterialPanel
              title={activeSection?.title ?? ''}
              materialHtml={activeSection?.material_html ?? ''}
              pdfSignedUrl={pdfSignedUrl}
              widthPct={leftWidthPct}
            />
            <div
              onMouseDown={startDraggingDivider}
              className="hidden md:block w-1.5 cursor-col-resize bg-border hover:bg-[var(--role-primary)]"
            />
          </>
        )}

        <section className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto p-4 md:p-6">
          {activeSection?.description && (
            <p className="text-sm text-muted-foreground mb-3">{activeSection.description}</p>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pb-3 mb-4 border-b-2 border-border sticky top-0 bg-background z-10 pt-1">
            {sectionQuestions.map((q, idx) => {
              const isAnswered = answers[q.id] !== undefined;
              const isFlagged = flaggedSet.has(q.id);
              const isActive = idx === sectionQuestionIdx;
              return (
                <button
                  key={q.id}
                  onClick={() => {
                    setSectionQuestionIdx(idx);
                    document.getElementById(`exam-q-${q.id}`)?.scrollIntoView({
                      block: 'start',
                    });
                  }}
                  className={`inline-flex items-center justify-center gap-1 h-8 min-w-[2.2rem] px-2 text-xs font-bold border ${
                    isFlagged
                      ? 'bg-[#D24726] text-white border-[#D24726]'
                      : isActive
                      ? 'bg-[#0050EF] text-white border-[#0050EF]'
                      : isAnswered
                      ? 'bg-[#008A00] text-white border-[#008A00]'
                      : 'bg-card hover:bg-accent border-border'
                  }`}
                >
                  <span>{idx + 1}</span>
                  {isFlagged && <Flag className="h-3 w-3 fill-current" />}
                </button>
              );
            })}
            <span className="ml-auto text-xs font-semibold text-muted-foreground">
              Tổng bài: {answeredCount}/{gradableQuestions.length} câu
            </span>
          </div>

          {sectionQuestions.length > 0 ? (
            <div className="flex-1 space-y-5 max-w-3xl w-full mx-auto pb-8">
              {sectionQuestions.map((q, idx) => (
                <QuestionCard
                  key={q.id}
                  question={q}
                  index={idx}
                  total={sectionQuestions.length}
                  answer={answers[q.id]}
                  isFlagged={flaggedSet.has(q.id)}
                  userId={userId}
                  attemptId={attemptId}
                  fontPx={fontPx}
                  onAnswerChange={handleAnswerChange}
                  onClearAnswer={handleClearAnswer}
                  onToggleFlag={handleToggleFlag}
                />
              ))}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t-2 border-border">
                <div>
                  {activeSectionIdx > 0 && (
                    <Button variant="outline" onClick={() => switchSection(activeSectionIdx - 1)}>
                      <ChevronLeft className="h-4 w-4 mr-1" /> Quay lại {sectionGroups[activeSectionIdx - 1].title}
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {activeSectionIdx < sectionGroups.length - 1 ? (
                    <Button onClick={() => switchSection(activeSectionIdx + 1)}>
                      Sang {sectionGroups[activeSectionIdx + 1].title}{' '}
                      <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  ) : !previewMode ? (
                    <Button
                      className="bg-[#008A00] hover:bg-[#006E00] text-white"
                      onClick={() => setSubmitModalOpen(true)}
                    >
                      Xem lại & Nộp bài
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-base text-muted-foreground">Phần này chưa có câu hỏi nào.</p>
          )}
        </section>
      </div>

      {breakModalOpen && !previewMode && (
        <div className="fixed inset-0 z-40 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-card border-2 border-border max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center gap-2 text-[#008299]">
              <Coffee className="h-5 w-5" />
              <h3 className="font-semibold">Nhắc nhở nghỉ giải lao ({breakMinutes} phút)</h3>
            </div>
            <p className="text-sm text-muted-foreground">
              Hãy thư giãn mắt trong 30 giây. Lưu ý đồng hồ làm bài vẫn tiếp tục đếm ngược theo quy định kỳ thi.
            </p>
            <Button
              className="w-full"
              onClick={() => {
                recordEvent('break_taken');
                setBreakModalOpen(false);
              }}
            >
              Tiếp tục làm bài
            </Button>
          </div>
        </div>
      )}

      {submitModalOpen && !previewMode && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-card border-2 border-border max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-[#008A00]" />
              <h3 className="font-semibold text-lg">Xác nhận nộp bài thi</h3>
            </div>
            <div className="text-sm space-y-1 text-muted-foreground">
              <p>
                Đã trả lời: <strong className="text-foreground">{answeredCount}</strong> / {gradableQuestions.length} câu
              </p>
              <p>
                Chưa trả lời: <strong className="text-foreground">{unansweredCount}</strong> câu
              </p>
              <p>
                Đã đánh dấu xem lại: <strong className="text-foreground">{flaggedIds.length}</strong> câu
              </p>
            </div>
            {submitError && (
              <div className="bg-[#AC193D] text-white p-3 text-xs font-medium">
                {submitError}
              </div>
            )}
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setSubmitModalOpen(false)} disabled={submitting}>
                Quay lại làm tiếp
              </Button>
              <Button
                className="bg-[#008A00] hover:bg-[#006E00] text-white"
                onClick={handleFinalSubmit}
                disabled={submitting}
              >
                {submitting ? 'Đang nộp bài...' : 'Xác nhận nộp bài'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
