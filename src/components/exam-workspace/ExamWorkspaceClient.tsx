'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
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
  PanelLeftClose,
  PanelLeftOpen,
  Send,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ProgressiveLoadingOverlay } from '@/components/ui/skeleton';
import { QuestionRenderer } from './QuestionRenderer';
import { MathContent } from './MathContent';
import {
  finalizeLocalDraftWithReceipt,
  loadLocalDraft,
  saveLocalDraft,
  type LocalSaveStatus,
} from '@/lib/local-autosave/indexeddb';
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
  saving_locally: 'Đang lưu trên máy...',
  saved_on_device: 'Đã lưu trên thiết bị',
  recovery_available: 'Đã khôi phục bài làm cục bộ',
  storage_unavailable: 'Không thể lưu cục bộ',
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
    <Badge variant={remainingSec < 300 ? 'destructive' : 'outline'} className="gap-1 font-mono">
      <Clock className="h-3 w-3" />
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
      className="h-full border-r bg-muted/20 hidden md:flex flex-col overflow-y-auto p-5 space-y-4"
    >
      {materialHtml && (
        <div className="rounded-xl border bg-card p-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Tài liệu {title}
          </p>
          <MathContent html={materialHtml} />
        </div>
      )}
      {pdfSignedUrl && (
        <iframe
          src={pdfSignedUrl}
          title="Tài liệu đề thi"
          className="w-full flex-1 min-h-[400px] border-0 rounded-xl"
        />
      )}
    </section>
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
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  const isUnlimitedTime = durationMinutes === 0;

  const sectionGroups = React.useMemo(() => {
    if (sections.length === 0) {
      return [
        {
          id: 'all',
          title: 'Phần 1',
          description: '',
          material_html: '',
          questions,
        },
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
      groups.push({
        id: 'other',
        title: 'Câu hỏi khác',
        description: '',
        material_html: '',
        questions: unsectioned,
      });
    }
    const nonEmpty = groups.filter((g) => g.questions.length > 0);
    return nonEmpty.length > 0 ? nonEmpty : groups;
  }, [sections, questions]);

  const [enteredExam, setEnteredExam] = React.useState(previewMode);
  const [stepQuestionsDone, setStepQuestionsDone] = React.useState(false);
  const [stepMaterialDone, setStepMaterialDone] = React.useState(false);
  const [stepDraftDone, setStepDraftDone] = React.useState(previewMode);
  const [fullscreenError, setFullscreenError] = React.useState<string | null>(null);
  const [activeSectionIdx, setActiveSectionIdx] = React.useState(0);
  const [sectionQuestionIdx, setSectionQuestionIdx] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<string, AnswerPayload>>({});
  const [flaggedIds, setFlaggedIds] = React.useState<string[]>([]);
  const [events, setEvents] = React.useState<ExamMonitoringEvent[]>([]);
  const [saveStatus, setSaveStatus] = React.useState<LocalSaveStatus>('saved_on_device');

  const activeSection = sectionGroups[activeSectionIdx] ?? sectionGroups[0];
  const sectionQuestions = activeSection?.questions ?? [];
  const activeQuestion = sectionQuestions[sectionQuestionIdx] ?? sectionQuestions[0];
  const hasLeftMaterial = Boolean(pdfSignedUrl || activeSection?.material_html);

  const [leftCollapsed, setLeftCollapsed] = React.useState(!hasLeftMaterial);
  const [leftWidthPct, setLeftWidthPct] = React.useState(45);
  const draggingRef = React.useRef(false);



  const filePickerOpenRef = React.useRef(false);
  const [interactionPausedReason, setInteractionPausedReason] = React.useState<string | null>(null);
  const [breakModalOpen, setBreakModalOpen] = React.useState(false);
  const [breakMinutes, setBreakMinutes] = React.useState(
    Math.min(60, Math.max(30, defaultBreakMinutes || 45))
  );
  const [submitModalOpen, setSubmitModalOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let ignore = false;
    (async () => {
      if (!ignore) setLeftCollapsed(!hasLeftMaterial);
    })();
    return () => { ignore = true; };
  }, [hasLeftMaterial, activeSectionIdx]);

  async function requestFullscreenSafely() {
    setFullscreenError(null);
    try {
      const target = containerRef.current ?? document.documentElement;
      if (target.requestFullscreen && !document.fullscreenElement) {
        await target.requestFullscreen();
      }
      setEnteredExam(true);
    } catch {
      setFullscreenError(
        'Trình duyệt không cho phép tự động toàn màn hình. Bạn có thể thử lại hoặc tiếp tục làm bài.'
      );
    }
  }

  React.useEffect(() => {
    const ignore = false;
    (async () => {
      if (!ignore) setStepQuestionsDone(true);
    })();
    const matTimer = setTimeout(() => setStepMaterialDone(true), 250);
    return () => clearTimeout(matTimer);
  }, []);

  React.useEffect(() => {
    let ignore = false;
    (async () => {
      if (previewMode) {
        if (!ignore) setStepDraftDone(true);
        return;
      }
      let mounted = true;
      loadLocalDraft(userId, examId, attemptId)
        .then((draft) => {
          if (!mounted) return;
          if (draft && draft.status === 'in_progress') {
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
    })();
    return () => { ignore = true; };
  }, [previewMode, userId, examId, attemptId]);

  React.useEffect(() => {
    if (previewMode) return;
    const ignore = false;
    (async () => {
      if (!ignore) setSaveStatus('saving_locally');
    })();
    const timer = setTimeout(() => {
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
    }, 450);

    return () => clearTimeout(timer);
  }, [previewMode, userId, examId, attemptId, sectionQuestionIdx, flaggedIds, answers, events, startedAt, effectiveDeadline, examTitle]);



  React.useEffect(() => {
    if (previewMode) return;
    const ms = breakMinutes * 60 * 1000;
    const timer = setInterval(() => {
      if (new Date() < new Date(closeAt)) {
        setBreakModalOpen(true);
      }
    }, ms);
    return () => clearInterval(timer);
  }, [previewMode, breakMinutes, closeAt]);

  const recordEvent = React.useCallback(
    (eventType: ExamMonitoringEvent['event_type']) => {
      if (previewMode) return;
      setEvents((prev) => [...prev, { event_type: eventType, occurred_at: new Date().toISOString() }]);
    },
    [previewMode]
  );

  React.useEffect(() => {
    if (!enteredExam || previewMode) return;

    function handleVisibility() {
      if (document.hidden && !filePickerOpenRef.current) {
        recordEvent('tab_hidden');
        setInteractionPausedReason('Bạn vừa chuyển sang tab hoặc cửa sổ khác.');
      }
    }
    function handleBlur() {
      if (!filePickerOpenRef.current) {
        recordEvent('window_blur');
        setInteractionPausedReason('Cửa sổ làm bài vừa mất tiêu điểm (blur).');
      }
    }
    function handleFullscreenChange() {
      if (!document.fullscreenElement && !filePickerOpenRef.current) {
        recordEvent('fullscreen_exit');
        setInteractionPausedReason('Bạn đã thoát chế độ toàn màn hình.');
      }
    }
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [enteredExam, previewMode, recordEvent]);

  React.useEffect(() => {
    function onMove(e: MouseEvent) {
      if (!draggingRef.current) return;
      const pct = (e.clientX / window.innerWidth) * 100;
      setLeftWidthPct(Math.min(70, Math.max(25, pct)));
    }
    function onUp() {
      draggingRef.current = false;
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  function handleFilePickerToggle(isOpen: boolean) {
    filePickerOpenRef.current = isOpen;
    recordEvent(isOpen ? 'file_picker_open' : 'file_picker_close');
  }

  function toggleFlag(questionId: string) {
    setFlaggedIds((prev) =>
      prev.includes(questionId) ? prev.filter((id) => id !== questionId) : [...prev, questionId]
    );
  }

  function switchSection(nextIdx: number) {
    setActiveSectionIdx(nextIdx);
    setSectionQuestionIdx(0);
  }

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

      await finalizeLocalDraftWithReceipt({
        userId,
        examId,
        attemptId,
        submissionId: data.submissionId,
        submittedAt: data.submittedAt,
        receiptHash: data.receiptHash,
      });

      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
      }

      router.push(`/submissions?submitted=${data.receiptHash}`);
      router.refresh();
    } catch {
      setSubmitError('Lỗi kết nối mạng. Bài làm vẫn được lưu cục bộ trên máy—vui lòng thử nộp lại.');
    } finally {
      setSubmitting(false);
    }
  }

  const gradableQuestions = questions.filter((q) => q.type !== 'text');
  const answeredCount = gradableQuestions.filter((q) => answers[q.id] !== undefined).length;
  const unansweredCount = gradableQuestions.length - answeredCount;


  const workspaceLoading = !(stepQuestionsDone && stepMaterialDone && stepDraftDone);

  return (
    <div ref={containerRef} className="h-screen flex flex-col bg-background text-foreground overflow-hidden">
      {!previewMode && (
        <ProgressiveLoadingOverlay
          visible={workspaceLoading}
          title="Đang chuẩn bị phòng thi..."
          holdMs={1200}
          steps={[
            { label: 'Tải đề thi, các phần & câu hỏi', status: stepQuestionsDone ? 'done' : 'loading' },
            { label: 'Chuẩn bị tài liệu & công thức toán', status: stepMaterialDone ? 'done' : stepQuestionsDone ? 'loading' : 'pending' },
            { label: 'Khôi phục bài làm nháp trên thiết bị', status: stepDraftDone ? 'done' : stepMaterialDone ? 'loading' : 'pending' },
          ]}
        />
      )}
      {!enteredExam && !previewMode && (
        <div className="fixed inset-0 z-50 bg-background/95 flex items-center justify-center p-4">
          <div className="bg-card border rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-bold">{examTitle}</h2>
            <p className="text-sm text-muted-foreground">
              Kỳ thi gồm <strong>{sectionGroups.length}</strong> phần và{' '}
              <strong>{questions.length}</strong> câu hỏi. Thời lượng:{' '}
              <strong>{isUnlimitedTime ? 'Không giới hạn' : `${durationMinutes} phút`}</strong>. Nhấn xác
              nhận để chuyển sang chế độ toàn màn hình tập trung.
            </p>
            {fullscreenError && (
              <div className="rounded-lg bg-amber-500/15 p-3 text-xs text-amber-700 dark:text-amber-300">
                {fullscreenError}
              </div>
            )}
            <div className="flex gap-2">
              <Button className="flex-1" onClick={requestFullscreenSafely}>
                Toàn màn hình & Bắt đầu
              </Button>
              {fullscreenError && (
                <Button variant="outline" onClick={() => setEnteredExam(true)}>
                  Tiếp tục không toàn màn hình
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {previewMode && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 flex items-center justify-between gap-3 shrink-0">
          <span className="text-sm font-medium text-amber-900 dark:text-amber-200">
            Chế độ xem thử toàn đề của Giáo viên (giao diện học sinh) — Không lưu bài làm.
          </span>
          {backToEditHref && (
            <Link href={backToEditHref}>
              <Button size="sm" variant="outline" className="gap-1.5">
                <ArrowLeft className="h-4 w-4" /> Quay lại Exam Builder
              </Button>
            </Link>
          )}
        </div>
      )}

      <header className="h-14 border-b px-4 flex items-center justify-between gap-3 bg-card shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {hasLeftMaterial && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLeftCollapsed((c) => !c)}
              title={leftCollapsed ? 'Hiện tài liệu' : 'Ẩn tài liệu'}
            >
              {leftCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </Button>
          )}
          <h1 className="font-semibold text-base truncate">{examTitle}</h1>
        </div>

        <div className="flex items-center gap-2 md:gap-3 shrink-0">
          {!previewMode && (
            <Badge variant={saveStatus === 'storage_unavailable' ? 'destructive' : 'secondary'} className="gap-1">
              <HardDrive className="h-3 w-3" />
              <span className="hidden sm:inline">{SAVE_STATUS_LABELS[saveStatus]}</span>
            </Badge>
          )}

          <ExamTimerBadge
            effectiveDeadline={effectiveDeadline}
            isUnlimitedTime={isUnlimitedTime}
            previewMode={previewMode}
          />

          <Button variant="ghost" size="icon" onClick={requestFullscreenSafely} title="Toàn màn hình">
            <Maximize2 className="h-4 w-4" />
          </Button>

          {!previewMode && (
            <Button size="sm" onClick={() => setSubmitModalOpen(true)} className="gap-1">
              <Send className="h-3.5 w-3.5" />
              Nộp bài
            </Button>
          )}
        </div>
      </header>

      {/* Thanh chuyển Phần (Section Tabs) tách biệt từng phần */}
      <div className="bg-muted/40 border-b px-4 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {sectionGroups.map((sec, idx) => {
            const secAnswered = sec.questions.filter((q) => answers[q.id] !== undefined).length;
            const active = idx === activeSectionIdx;
            return (
              <button
                key={sec.id}
                onClick={() => switchSection(idx)}
                className={`rounded-xl px-3.5 py-1.5 text-sm font-medium border transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background hover:bg-accent text-foreground'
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
              className="rounded border bg-background px-1.5 py-0.5 text-xs"
            >
              <option value={30}>30 phút</option>
              <option value={45}>45 phút</option>
              <option value={60}>60 phút</option>
            </select>
          </div>
        )}
      </div>

      {/* Dual-Panel Workspace */}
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
              onMouseDown={() => {
                draggingRef.current = true;
              }}
              className="hidden md:block w-1.5 cursor-col-resize bg-border hover:bg-primary/50"
            />
          </>
        )}

        <section className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto p-5 md:p-7">
          {activeSection?.description && (
            <p className="text-sm text-muted-foreground mb-3">{activeSection.description}</p>
          )}

          {/* Bảng số câu hỏi thuộc Phần đang chọn (đổi màu + icon cờ khi đánh dấu) */}
          <div className="flex flex-wrap items-center gap-2 pb-4 mb-5 border-b sticky top-0 bg-background/95 backdrop-blur-xs z-10 pt-1">
            {sectionQuestions.map((q, idx) => {
              const isAnswered = answers[q.id] !== undefined;
              const isFlagged = flaggedIds.includes(q.id);
              const isActive = idx === sectionQuestionIdx;
              return (
                <button
                  key={q.id}
                  onClick={() => {
                    setSectionQuestionIdx(idx);
                    document.getElementById(`exam-q-${q.id}`)?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'start',
                    });
                  }}
                  className={`inline-flex items-center justify-center gap-1 h-9 min-w-[2.4rem] px-2 rounded-lg text-sm font-semibold border transition-colors ${
                    isFlagged
                      ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                      : isActive
                      ? 'bg-primary text-primary-foreground border-primary'
                      : isAnswered
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200'
                      : 'bg-background hover:bg-accent'
                  }`}
                >
                  <span>{idx + 1}</span>
                  {isFlagged && <Flag className="h-3.5 w-3.5 fill-current" />}
                </button>
              );
            })}
            <span className="ml-auto text-sm text-muted-foreground">
              Tổng bài: {answeredCount}/{gradableQuestions.length} câu
            </span>
          </div>

          {/* Hiển thị đồng thời toàn bộ câu hỏi trong cùng 1 Phần */}
          {sectionQuestions.length > 0 ? (
            <div className="flex-1 space-y-6 max-w-3xl w-full mx-auto pb-8">
              {sectionQuestions.map((q, idx) => {
                const isFlagged = flaggedIds.includes(q.id);
                return (
                  <div
                    key={q.id}
                    id={`exam-q-${q.id}`}

                    className={`rounded-2xl border p-5 md:p-6 space-y-4 transition-colors scroll-mt-20 ${
                      isFlagged ? 'border-amber-400 bg-amber-500/5' : 'bg-card'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="text-base font-bold">
                          Câu {idx + 1} / {sectionQuestions.length}
                        </span>
                        <Badge variant="outline">{q.points} điểm</Badge>
                      </div>
                      <div className="flex items-center gap-2">
                        {answers[q.id] !== undefined && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAnswers((prev) => {
                                const next = { ...prev };
                                delete next[q.id];
                                return next;
                              });
                            }}
                            className="gap-1.5 text-muted-foreground hover:text-destructive"
                          >
                            <Eraser className="h-3.5 w-3.5" />
                            Xóa đáp án
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant={isFlagged ? 'default' : 'outline'}
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFlag(q.id);
                          }}
                          className={`gap-1.5 ${
                            isFlagged ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600' : ''
                          }`}
                        >
                          <Flag className={`h-3.5 w-3.5 ${isFlagged ? 'fill-current' : ''}`} />
                          {isFlagged ? 'Đã đánh dấu' : 'Đánh dấu'}
                        </Button>
                      </div>
                    </div>

                    <QuestionRenderer
                      question={q}
                      answer={answers[q.id]}
                      userId={userId}
                      attemptId={attemptId}
                      onChange={(next) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: next }))
                      }
                      onFilePickerToggle={handleFilePickerToggle}
                    />
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t">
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
                    <Button onClick={() => setSubmitModalOpen(true)}>Xem lại & Nộp bài</Button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-base text-muted-foreground">Phần này chưa có câu hỏi nào.</p>
          )}
        </section>
      </div>

      {interactionPausedReason && !previewMode && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-card border rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="font-semibold">Tạm dừng tương tác</h3>
            </div>
            <p className="text-sm text-muted-foreground">{interactionPausedReason}</p>
            <Button
              className="w-full"
              onClick={() => {
                setInteractionPausedReason(null);
                requestFullscreenSafely();
              }}
            >
              Quay lại toàn màn hình & Tiếp tục
            </Button>
          </div>
        </div>
      )}

      {breakModalOpen && !previewMode && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-card border rounded-2xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center gap-2 text-primary">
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
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-card border rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              <h3 className="font-semibold text-lg">Xác nhận nộp bài thi</h3>
            </div>
            <div className="text-sm space-y-1 text-muted-foreground">
              <p>
                Đã trả lời: <strong>{answeredCount}</strong> / {gradableQuestions.length} câu
              </p>
              <p>
                Chưa trả lời: <strong>{unansweredCount}</strong> câu
              </p>
              <p>
                Đã đánh dấu xem lại: <strong>{flaggedIds.length}</strong> câu
              </p>
            </div>
            {submitError && (
              <div className="rounded-lg bg-destructive/15 p-3 text-xs text-destructive">
                {submitError}
              </div>
            )}
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setSubmitModalOpen(false)} disabled={submitting}>
                Quay lại làm tiếp
              </Button>
              <Button onClick={handleFinalSubmit} disabled={submitting}>
                {submitting ? 'Đang nộp bài...' : 'Xác nhận nộp bài'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
