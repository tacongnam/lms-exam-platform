'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  Play,
  Search,
  Send,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatTimeUntilClose, resolveExamDisplayStatus } from '@/lib/exam-time/deadline';
import { loadLocalDraft, clearLocalDraft } from '@/lib/local-autosave/indexeddb';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProgressiveLoadingOverlay } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useConfirmModal } from '@/components/ui/metro-modal';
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

interface StudentAttemptRow {
  id: string;
  exam_id: string;
  attempt_number: number;
  status: 'in_progress' | 'submitted' | 'awaiting_grading' | 'grading' | 'graded' | 'expired';
  started_at: string;
  effective_deadline: string;
}

interface InProgressTaskInfo {
  attempt: StudentAttemptRow;
  examTitle: string;
  answeredCount: number;
}

interface BriefingData {
  exam: {
    id: string;
    title: string;
    description: string | null;
    instructions_html: string | null;
    duration_minutes: number;
    max_attempts: number;
    open_at: string;
    close_at: string;
    password_protected: boolean;
    hasPdf: boolean;
    subjectName: string;
  };
  sections: Array<{
    id: string;
    title: string;
    description: string;
    questionCount: number;
    totalPoints: number;
    hasMaterial: boolean;
  }>;
  attemptsUsed: number;
  inProgressAttemptId: string | null;
}

const ClosingCountdownBadge = React.memo(function ClosingCountdownBadge({
  closeAt,
}: {
  closeAt: string;
}) {
  const [label, setLabel] = React.useState(() => formatTimeUntilClose(new Date(closeAt)));
  const [diffMs, setDiffMs] = React.useState(0);

  React.useEffect(() => {
    const update = () => {
      setLabel(formatTimeUntilClose(new Date(closeAt)));
      setDiffMs(new Date(closeAt).getTime() - Date.now());
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [closeAt]);

  const isUrgent = diffMs > 0 && diffMs <= 3600 * 1000;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-none px-3 py-1 text-xs font-bold ${
        diffMs <= 0
          ? 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
          : isUrgent
          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 animate-pulse'
          : 'bg-blue-50 text-[#1668FF] dark:bg-blue-950/60 dark:text-blue-300'
      }`}
    >
      <Clock className="h-3.5 w-3.5" />
      {diffMs <= 0 ? 'Đã đóng' : `Còn ${label}`}
    </span>
  );
});

const STATUS_LABELS: Record<ExamDisplayStatus, string> = {
  draft: 'Bản nháp',
  upcoming: 'Sắp mở',
  available: 'Đang mở',
  in_progress: 'Đang làm dở',
  submitted: 'Đã nộp bài',
  awaiting_grading: 'Chờ chấm',
  grading: 'Đang chấm',
  graded: 'Đã có điểm',
  expired: 'Hết giờ',
  missed: 'Đã bỏ lỡ',
};

const PAGE_SIZE = 12;
const OVERDUE_SETTING_KEY = 'scholarexam:overdue-task-hours';

export default function StudentExamsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const receipt = searchParams.get('submitted');
  const { toast } = useToast();
  const { confirmModal } = useConfirmModal();

  const [loading, setLoading] = React.useState(true);
  const [stepAuthDone, setStepAuthDone] = React.useState(false);
  const [stepExamsDone, setStepExamsDone] = React.useState(false);
  const [stepDraftsDone, setStepDraftsDone] = React.useState(false);
  const [userId, setUserId] = React.useState<string | null>(null);
  const [exams, setExams] = React.useState<ExamItem[]>([]);
  const [attempts, setAttempts] = React.useState<StudentAttemptRow[]>([]);
  const [inProgressTasks, setInProgressTasks] = React.useState<InProgressTaskInfo[]>([]);
  const [page, setPage] = React.useState(0);
  const [totalCount, setTotalCount] = React.useState(0);

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [sortBy, setSortBy] = React.useState<'open_at' | 'close_at' | 'title'>('open_at');
  const [startingId, setStartingId] = React.useState<string | null>(null);
  const [enteringExam, setEnteringExam] = React.useState(false);
  const [busyTaskId, setBusyTaskId] = React.useState<string | null>(null);

  // Local Overdue Task Setting (saved in localStorage only)
  const [overdueHours, setOverdueHours] = React.useState<number>(24);
  const [showOverdueSetting, setShowOverdueSetting] = React.useState(false);
  const [nowMsState, setNowMsState] = React.useState(0);

  // Pre-exam briefing state (before timer starts)
  const [briefing, setBriefing] = React.useState<BriefingData | null>(null);
  const [loadingBriefing, setLoadingBriefing] = React.useState(false);
  const [passwordInput, setPasswordInput] = React.useState('');
  const [checkInfo, setCheckInfo] = React.useState(false);
  const [checkReady, setCheckReady] = React.useState(false);

  React.useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const saved = window.localStorage.getItem(OVERDUE_SETTING_KEY);
        if (!ignore && saved) setOverdueHours(Math.max(1, Number(saved)));
      } catch {
        // Ignore
      }
    })();
    return () => { ignore = true; };
  }, []);

  React.useEffect(() => {
    const interval = setInterval(() => setNowMsState(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const loadExamsAndAttempts = React.useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }
    setUserId(user.id);
    setStepAuthDone(true);

    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    const [exRes, attRes] = await Promise.all([
      supabase
        .from('exams')
        .select(
          'id, title, status, priority, open_at, close_at, published_at, duration_minutes, max_attempts, password_protected, subjects(name)',
          { count: 'exact' }
        )
        .order('open_at', { ascending: false })
        .range(from, to),
      supabase
        .from('exam_attempts')
        .select('id, exam_id, attempt_number, status, started_at, effective_deadline')
        .eq('student_id', user.id)
        .order('attempt_number', { ascending: false }),
    ]);

    if (exRes.error) {
      toast({ title: 'Lỗi tải danh sách kỳ thi', description: exRes.error.message, variant: 'destructive' });
      return;
    }

    const exList = (exRes.data as unknown as ExamItem[]) ?? [];
    const attList = (attRes.data as StudentAttemptRow[]) ?? [];
    setExams(exList);
    setAttempts(attList);
    setTotalCount(exRes.count ?? 0);
    setStepExamsDone(true);

    // Build in-progress task summaries using local IndexedDB progress
    const activeAttempts = attList.filter((a) => a.status === 'in_progress');
    const examTitleMap = new Map(exList.map((e) => [e.id, e.title]));
    const taskInfos: InProgressTaskInfo[] = await Promise.all(
      activeAttempts.map(async (att) => {
        let answeredCount = 0;
        let title = examTitleMap.get(att.exam_id) ?? 'Kỳ thi';
        try {
          const draft = await loadLocalDraft(user.id, att.exam_id, att.id);
          if (draft) {
            answeredCount = Object.keys(draft.answers ?? {}).length;
            if (draft.attemptMetadata?.examTitle) title = draft.attemptMetadata.examTitle;
          }
        } catch {
          // Ignore
        }
        return { attempt: att, examTitle: title, answeredCount };
      })
    );
    setInProgressTasks(taskInfos);
    setStepDraftsDone(true);
    setLoading(false);
  }, [page, toast]);

  React.useEffect(() => {
    let ignore = false;
    (async () => {
      await loadExamsAndAttempts();
    })();
    return () => { ignore = true; };
  }, [loadExamsAndAttempts]);

  function saveOverdueSetting(hours: number) {
    const safe = Math.max(1, hours);
    setOverdueHours(safe);
    try {
      window.localStorage.setItem(OVERDUE_SETTING_KEY, String(safe));
    } catch {
      // Ignore
    }
    toast({ title: `Đã lưu cài đặt: tác vụ quá hạn sau ${safe} giờ`, variant: 'success' });
  }

  async function handleSubmitInProgressTask(task: InProgressTaskInfo) {
    if (!userId) return;
    const ok = await confirmModal({
      title: 'Xác nhận nộp bài ngay',
      content: `Bạn muốn nộp bài ngay cho kỳ thi "${task.examTitle}" (hiện đã trả lời ${task.answeredCount} câu)?`,
      note: 'Sau khi nộp bài, bạn sẽ không thể chỉnh sửa lại câu trả lời của lượt làm bài này.',
      variant: 'warning',
      confirmLabel: 'Nộp bài ngay',
      cancelLabel: 'Xem lại bài',
    });
    if (!ok) {
      return;
    }
    setBusyTaskId(task.attempt.id);
    try {
      const draft = await loadLocalDraft(userId, task.attempt.exam_id, task.attempt.id).catch(() => null);
      const res = await fetch(`/api/attempts/${task.attempt.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers: draft?.answers ?? {},
          events: draft?.events ?? [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Không thể nộp bài', description: data.error, variant: 'destructive' });
        return;
      }
      await clearLocalDraft(userId, task.attempt.exam_id, task.attempt.id).catch(() => {});
      toast({ title: 'Đã nộp bài thành công!', variant: 'success' });
      router.push(`/submissions/${data.submissionId}?submitted=${data.receiptHash}`);
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleDeleteInProgressTask(task: InProgressTaskInfo) {
    if (!userId) return;
    const ok = await confirmModal({
      title: 'Xóa bài đang làm dở',
      content: `Bạn có chắc chắn muốn xóa tác vụ đang làm dở "${task.examTitle}"?`,
      note: 'Dữ liệu nháp đã lưu trên thiết bị cho lượt này sẽ bị xóa và không thể khôi phục.',
      variant: 'danger',
      confirmLabel: 'Xóa tác vụ',
      cancelLabel: 'Giữ lại',
    });
    if (!ok) {
      return;
    }
    setBusyTaskId(task.attempt.id);
    try {
      const res = await fetch(`/api/attempts/${task.attempt.id}/manage`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Xóa tác vụ thất bại', description: data.error, variant: 'destructive' });
        return;
      }
      await clearLocalDraft(userId, task.attempt.exam_id, task.attempt.id).catch(() => {});
      toast({ title: 'Đã xóa tác vụ đang làm dở', variant: 'success' });
      loadExamsAndAttempts();
    } finally {
      setBusyTaskId(null);
    }
  }

  async function openBriefing(examId: string) {
    setLoadingBriefing(true);
    setCheckInfo(false);
    setCheckReady(false);
    setPasswordInput('');
    try {
      const res = await fetch(`/api/exams/${examId}/briefing`);
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Không thể tải thông tin đề thi', description: data.error, variant: 'destructive' });
        return;
      }
      setBriefing(data as BriefingData);
    } finally {
      setLoadingBriefing(false);
    }
  }

  async function confirmStartExam() {
    if (!briefing || enteringExam || startingId === briefing.exam.id) return;
    if (briefing.inProgressAttemptId) {
      setEnteringExam(true);
      setStartingId(briefing.exam.id);
      router.push(`/workspace/${briefing.inProgressAttemptId}`);
      return;
    }

    setStartingId(briefing.exam.id);
    let succeeded = false;
    try {
      const res = await fetch(`/api/exams/${briefing.exam.id}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Không thể vào thi', description: data.error, variant: 'destructive' });
        return;
      }
      succeeded = true;
      setEnteringExam(true);
      router.push(`/workspace/${data.attempt.id}`);
    } finally {
      if (!succeeded) {
        setStartingId(null);
      }
    }
  }

  const enriched = exams
    .map((ex) => {
      const examAttempts = attempts.filter((a) => a.exam_id === ex.id);
      const inProgress = examAttempts.find((a) => a.status === 'in_progress');
      const now = new Date();
      const isWithinWindow =
        ex.status === 'published' && now >= new Date(ex.open_at) && now <= new Date(ex.close_at);
      const canStartMore = isWithinWindow && (ex.max_attempts === 0 || examAttempts.length < ex.max_attempts);

      // Only pass attemptStatus when in_progress OR no more attempts remain,
      // so students with remaining attempts (e.g. 1/10) still see 'available' and can start another attempt!
      const displayStatus: ExamDisplayStatus = resolveExamDisplayStatus({
        dbStatus: ex.status,
        openAt: new Date(ex.open_at),
        closeAt: new Date(ex.close_at),
        attemptStatus: inProgress
          ? 'in_progress'
          : !canStartMore && examAttempts[0]
          ? examAttempts[0].status
          : undefined,
        now,
      });
      return {
        ...ex,
        displayStatus,
        isWithinWindow,
        canStartMore,
        attemptsCount: examAttempts.length,
        hasInProgress: Boolean(inProgress),
        inProgressAttemptId: inProgress?.id ?? null,
      };
    })
    .filter((ex) => {
      const matchesSearch = ex.title.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === 'all' || ex.displayStatus === statusFilter;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'open_at') {
        // Mặc định: đưa bài thi có thời gian mở mới nhất lên đầu
        return new Date(b.open_at).getTime() - new Date(a.open_at).getTime();
      }
      return new Date(a.close_at).getTime() - new Date(b.close_at).getTime();
    });

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-5 w-full">
      <ProgressiveLoadingOverlay
        visible={loading}
        title="Đang tải Phòng thi & Tác vụ..."
        steps={[
          { label: 'Xác thực tài khoản học sinh', status: stepAuthDone ? 'done' : 'loading' },
          { label: 'Danh sách kỳ thi & Lượt làm bài', status: stepExamsDone ? 'done' : stepAuthDone ? 'loading' : 'pending' },
          { label: 'Kiểm tra bài làm dở (IndexedDB)', status: stepDraftsDone ? 'done' : stepExamsDone ? 'loading' : 'pending' },
        ]}
      />
      <ProgressiveLoadingOverlay
        visible={enteringExam}
        title="Đang vào phòng thi..."
        steps={[
          { label: 'Đã khởi tạo lượt làm bài trên hệ thống', status: 'done' },
          { label: 'Đang chuyển vào giao diện làm bài', status: 'loading' },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Danh sách Kỳ thi</h1>
          <p className="text-base text-muted-foreground">
            Theo dõi số lượt đã làm, thời gian đóng đề theo thời gian thực và quản lý bài thi đang làm dở.
          </p>
        </div>
        <Button
          size="lg"
          variant="outline"
          onClick={() => setShowOverdueSetting((s) => !s)}
          className="rounded-none gap-2"
        >
          <Settings2 className="h-4 w-4" />
          Cài đặt quá hạn ({overdueHours}h)
        </Button>
      </div>

      {showOverdueSetting && (
        <div className="rounded-none border-2 bg-card p-5 flex flex-wrap items-center justify-between gap-4 ">
          <div>
            <p className="font-bold text-base">Cài đặt ngưỡng quá hạn tác vụ (lưu cục bộ trên máy)</p>
            <p className="text-sm text-muted-foreground">
              Tác vụ đang làm dở quá số giờ này hoặc vượt quá hạn chót sẽ được đánh dấu Quá hạn.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {[2, 6, 12, 24, 48].map((h) => (
              <Button
                key={h}
                size="sm"
                variant={overdueHours === h ? 'default' : 'outline'}
                onClick={() => saveOverdueSetting(h)}
                className="rounded-none"
              >
                {h} giờ
              </Button>
            ))}
          </div>
        </div>
      )}

      {receipt && (
        <div className="rounded-none bg-emerald-100 dark:bg-emerald-950 p-4 text-sm text-emerald-900 dark:text-emerald-200 font-medium">
          Đã xác nhận nộp bài chính thức. Mã biên nhận trên thiết bị: <code>{receipt}</code>
        </div>
      )}

      {/* Quản lý các tác vụ đang làm dở */}
      {inProgressTasks.length > 0 && (
        <Card className="rounded-none border-2 border-amber-400/70 bg-amber-50/40 dark:bg-amber-950/20 ">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2 text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-5 w-5" />
              Bài thi đang làm dở ({inProgressTasks.length} tác vụ)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {inProgressTasks.map((task) => {
              const nowMs = nowMsState;
              const startedMs = new Date(task.attempt.started_at).getTime();
              const deadlineMs = new Date(task.attempt.effective_deadline).getTime();
              const localOverdueMs = startedMs + overdueHours * 3600 * 1000;
              const isOverdue = nowMs > deadlineMs || nowMs > localOverdueMs;

              return (
                <div
                  key={task.attempt.id}
                  className="rounded-none bg-card border p-4 flex flex-wrap items-center justify-between gap-4 "
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-base">{task.examTitle}</p>
                      <Badge variant={isOverdue ? 'destructive' : 'secondary'}>
                        {isOverdue ? 'Quá hạn' : 'Đang làm dở'}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Lần #{task.attempt.attempt_number} · Đã trả lời{' '}
                      <strong className="text-foreground">{task.answeredCount} câu</strong> · Bắt đầu{' '}
                      {new Date(task.attempt.started_at).toLocaleString('vi-VN')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="lg"
                      onClick={() => router.push(`/workspace/${task.attempt.id}`)}
                      className="rounded-none gap-1.5"
                    >
                      <Play className="h-4 w-4" /> Tiếp tục
                    </Button>
                    <Button
                      size="lg"
                      variant="outline"
                      disabled={busyTaskId === task.attempt.id}
                      onClick={() => handleSubmitInProgressTask(task)}
                      className="rounded-none gap-1.5"
                    >
                      <Send className="h-4 w-4" /> Nộp bài
                    </Button>
                    <Button
                      size="lg"
                      variant="destructive"
                      disabled={busyTaskId === task.attempt.id}
                      onClick={() => handleDeleteInProgressTask(task)}
                      className="rounded-none gap-1.5"
                    >
                      <Trash2 className="h-4 w-4" /> Xóa tác vụ
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-4 w-4 absolute left-3.5 top-3.5 text-muted-foreground" />
            <Input
              className="pl-10 h-11 rounded-none"
              placeholder="Tìm kiếm kỳ thi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="rounded-none border bg-card px-4 h-11 text-sm font-medium"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="available">Đang mở</option>
            <option value="in_progress">Đang làm dở</option>
            <option value="upcoming">Sắp mở</option>
            <option value="missed">Đã bỏ lỡ</option>
          </select>
          <select
            className="rounded-none border bg-card px-4 h-11 text-sm font-medium"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'open_at' | 'close_at' | 'title')}
          >
            <option value="open_at">Mở mới nhất trước (Mặc định)</option>
            <option value="close_at">Sắp xếp theo hạn chót</option>
            <option value="title">Sắp xếp theo tên</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded-none">
            Trang trước
          </Button>
          <span className="font-medium">
            {page + 1} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-none"
          >
            Trang sau
          </Button>
        </div>
      </div>

      {/* Split Exams clearly: Open/Active vs Closed/Expired (3-4 cards per row) */}
      {(() => {
        const nowMs = nowMsState;
        const isClosedExam = (ex: (typeof enriched)[number]) =>
          ex.status === 'archived' ||
          (nowMs > 0 && new Date(ex.close_at).getTime() <= nowMs) ||
          ex.displayStatus === 'missed' ||
          ex.displayStatus === 'expired';
        const openList = statusFilter === 'all' ? enriched.filter((e) => !isClosedExam(e)) : enriched;
        const closedList = statusFilter === 'all' ? enriched.filter((e) => isClosedExam(e)) : [];

        const renderExamCard = (ex: (typeof enriched)[number]) => {
          const canEnter = ex.hasInProgress || ex.canStartMore;
          const closed = isClosedExam(ex);

          return (
            <Card
              key={ex.id}
              className={`border-2 transition-colors overflow-hidden flex flex-col justify-between ${
                ex.hasInProgress
                  ? 'border-[#D24726]'
                  : closed
                  ? 'border-border opacity-80'
                  : 'border-border hover:border-[#0050EF]'
              }`}
            >
              <CardHeader className="pb-2.5 space-y-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <Badge
                    variant={ex.hasInProgress ? 'warning' : ex.attemptsCount > 0 ? 'success' : 'secondary'}
                    className="px-2 py-0.5 text-[11px] font-bold"
                  >
                    {ex.hasInProgress
                      ? 'Đang làm dở'
                      : ex.max_attempts === 0
                      ? `Đã làm ${ex.attemptsCount} lượt`
                      : `Lượt: ${ex.attemptsCount}/${ex.max_attempts}`}
                  </Badge>
                  <ClosingCountdownBadge closeAt={ex.close_at} />
                </div>

                <div>
                  <CardTitle className="text-base font-bold leading-snug line-clamp-2">{ex.title}</CardTitle>
                  <p className="text-xs text-muted-foreground mt-1">
                    {ex.subjects?.name ?? 'Chung'} ·{' '}
                    {ex.duration_minutes === 0 ? 'Không giới hạn' : `${ex.duration_minutes} phút`}
                  </p>
                </div>
              </CardHeader>

              <CardContent className="space-y-3 p-4 pt-0">
                <div className="bg-muted/50 px-3 py-2 text-[11px] text-muted-foreground space-y-0.5">
                  <p>Mở: {new Date(ex.open_at).toLocaleString('vi-VN')}</p>
                  <p>Đóng: {new Date(ex.close_at).toLocaleString('vi-VN')}</p>
                </div>

                {ex.hasInProgress && ex.inProgressAttemptId ? (
                  <Button
                    size="default"
                    onClick={() => router.push(`/workspace/${ex.inProgressAttemptId}`)}
                    className="w-full h-10 text-xs font-bold gap-1.5 bg-[#D24726] hover:bg-[#B33B1F] text-white"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Tiếp tục bài đang dở
                  </Button>
                ) : (
                  <Button
                    size="default"
                    className="w-full h-10 text-xs font-bold gap-1.5"
                    disabled={!canEnter || loadingBriefing}
                    onClick={() => openBriefing(ex.id)}
                  >
                    {ex.password_protected ? <Lock className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {ex.max_attempts > 0 && ex.attemptsCount >= ex.max_attempts
                      ? 'Đã hết lượt làm'
                      : !ex.isWithinWindow
                      ? 'Đã đóng / Chưa mở'
                      : ex.attemptsCount > 0
                      ? 'Làm lượt tiếp theo'
                      : 'Xem thông tin & Bắt đầu'}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        };

        return (
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b-2 border-[#0050EF] pb-1.5">
                <h2 className="text-base font-bold uppercase tracking-wide text-[#0050EF]">
                  Kỳ thi đang mở ({openList.length})
                </h2>
              </div>
              {openList.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">Không có kỳ thi nào đang mở.</p>
              ) : (
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {openList.map(renderExamCard)}
                </div>
              )}
            </div>

            {closedList.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center gap-3">
                  <div className="flex-1 border-t-2 border-dashed border-foreground/25" />
                  <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground shrink-0">
                    Kỳ thi đã đóng / hết hạn ({closedList.length})
                  </span>
                  <div className="flex-1 border-t-2 border-dashed border-foreground/25" />
                </div>
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {closedList.map(renderExamCard)}
                </div>
              </div>
            )}
          </div>
        );
      })()}
      {false && (
      <div className="grid gap-5 md:grid-cols-2">
        {enriched.map((ex) => {
          const canEnter = ex.hasInProgress || ex.canStartMore;

          return (
            <Card
              key={ex.id}
              className="rounded-none border-2   hover: hover:border-[#1668FF]/60 transition-all duration-200 overflow-hidden"
            >
              <CardHeader className="pb-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={ex.hasInProgress ? 'destructive' : ex.attemptsCount > 0 ? 'success' : 'secondary'}
                      className="rounded-none px-3 py-1 text-xs font-bold"
                    >
                      {ex.hasInProgress
                        ? 'Đang làm dở'
                        : ex.max_attempts === 0
                        ? ex.attemptsCount > 0
                          ? `Đã làm ${ex.attemptsCount} lượt (Vô hạn)`
                          : 'Chưa làm (Vô hạn lượt)'
                        : ex.attemptsCount > 0
                        ? `Đã làm ${ex.attemptsCount}/${ex.max_attempts} lượt`
                        : `Chưa làm (0/${ex.max_attempts} lượt)`}
                    </Badge>
                    <Badge variant="outline" className="rounded-none px-3 py-1 text-xs">
                      {STATUS_LABELS[ex.displayStatus]}
                    </Badge>
                  </div>
                  <ClosingCountdownBadge closeAt={ex.close_at} />
                </div>

                <div>
                  <CardTitle className="text-lg font-extrabold">{ex.title}</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    {ex.subjects?.name ?? 'Chung'} ·{' '}
                    {ex.duration_minutes === 0 ? 'Không giới hạn thời gian' : `${ex.duration_minutes} phút`}
                  </p>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="rounded-none bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                  <span>Mở: {new Date(ex.open_at).toLocaleString('vi-VN')}</span>
                  <span>Đóng: {new Date(ex.close_at).toLocaleString('vi-VN')}</span>
                </div>

                {ex.hasInProgress && ex.inProgressAttemptId ? (
                  <Button
                    size="lg"
                    onClick={() => router.push(`/workspace/${ex.inProgressAttemptId}`)}
                    className="w-full h-12 rounded-none text-sm font-bold gap-2 bg-amber-500 hover:bg-amber-600 text-white "
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Tiếp tục bài đang làm dở
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    className="w-full h-12 rounded-none text-sm font-bold gap-2 "
                    disabled={!canEnter || loadingBriefing}
                    onClick={() => openBriefing(ex.id)}
                  >
                    {ex.password_protected ? <Lock className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {ex.max_attempts > 0 && ex.attemptsCount >= ex.max_attempts
                      ? 'Đã hết lượt làm bài'
                      : !ex.isWithinWindow
                      ? 'Ngoài thời gian mở đề'
                      : ex.attemptsCount > 0
                      ? ex.max_attempts === 0
                        ? 'Làm lượt tiếp theo (Vô hạn)'
                        : `Làm lượt tiếp theo (còn ${ex.max_attempts - ex.attemptsCount} lượt)`
                      : 'Xem thông tin & Bắt đầu'}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      )}

      {/* Modal Thông tin bài làm trước khi tính giờ */}
      {briefing && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-card border rounded-none max-w-2xl w-full p-6 space-y-5  max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b pb-3">
              <div>
                <p className="text-xs font-mono uppercase text-muted-foreground">
                  THÔNG TIN BÀI LÀM TRƯỚC KHI TÍNH GIỜ
                </p>
                <h2 className="text-xl font-bold mt-1">{briefing.exam.title}</h2>
              </div>
              <button
                type="button"
                disabled={enteringExam || Boolean(startingId)}
                onClick={() => setBriefing(null)}
                className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div className="rounded-none border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Môn học</p>
                <p className="font-semibold">{briefing.exam.subjectName}</p>
              </div>
              <div className="rounded-none border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Thời lượng</p>
                <p className="font-semibold">
                  {briefing.exam.duration_minutes === 0
                    ? 'Không giới hạn'
                    : `${briefing.exam.duration_minutes} phút`}
                </p>
              </div>
              <div className="rounded-none border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Số lượt đã làm</p>
                <p className="font-semibold">
                  {briefing.exam.max_attempts === 0 ? `${briefing.attemptsUsed} / Vô hạn` : `${briefing.attemptsUsed} / ${briefing.exam.max_attempts}`}
                </p>
              </div>
              <div className="rounded-none border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Tài liệu / Link đề</p>
                <p className="font-semibold flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5" />
                  {briefing.exam.hasPdf || briefing.sections.some((s) => s.hasMaterial)
                    ? 'Có đính kèm'
                    : 'Không có'}
                </p>
              </div>
            </div>

            {briefing.exam.description && (
              <div className="rounded-none border p-3.5 text-sm bg-muted/20">
                <p className="font-semibold mb-1">Hướng dẫn:</p>
                <p className="text-muted-foreground">{briefing.exam.description}</p>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-sm font-semibold">Cấu trúc bài thi ({briefing.sections.length} phần):</p>
              <div className="space-y-2">
                {briefing.sections.map((sec, idx) => (
                  <div key={sec.id} className="flex items-center justify-between rounded-none border px-4 py-2.5 text-sm">
                    <div>
                      <span className="font-semibold">
                        0{idx + 1}. {sec.title}
                      </span>
                      {sec.hasMaterial && (
                        <Badge variant="outline" className="ml-2 text-xs">
                          Có tài liệu đọc hiểu / link
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {sec.questionCount} câu · {sec.totalPoints} điểm
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {briefing.exam.password_protected && !briefing.inProgressAttemptId && (
              <div>
                <label className="text-sm font-medium">Mật khẩu đề thi</label>
                <Input
                  type="password"
                  placeholder="Nhập mật khẩu đề thi..."
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                />
              </div>
            )}

            {!briefing.inProgressAttemptId && (
              <div className="space-y-2.5 rounded-none border border-amber-300 bg-amber-50/60 dark:bg-amber-950/30 p-4 text-sm">
                <label
                  htmlFor="briefing-check-info"
                  className="flex items-start gap-3 p-2.5 border border-border bg-card hover:border-[#008299] cursor-pointer select-none"
                >
                  <input
                    id="briefing-check-info"
                    type="checkbox"
                    checked={checkInfo}
                    onChange={(e) => setCheckInfo(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer"
                  />
                  <span className="flex-1 leading-snug">
                    <strong>Đã hiểu:</strong> Tôi đã kiểm tra đầy đủ thông tin, cấu trúc các phần và thời gian làm bài.
                  </span>
                </label>
                <label
                  htmlFor="briefing-check-ready"
                  className="flex items-start gap-3 p-2.5 border border-border bg-card hover:border-[#008299] cursor-pointer select-none"
                >
                  <input
                    id="briefing-check-ready"
                    type="checkbox"
                    checked={checkReady}
                    onChange={(e) => setCheckReady(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer"
                  />
                  <span className="flex-1 leading-snug">
                    <strong>Đã check:</strong> Thiết bị và kết nối mạng đã sẵn sàng để bắt đầu tính giờ.
                  </span>
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                size="lg"
                variant="outline"
                disabled={enteringExam || Boolean(startingId)}
                onClick={() => setBriefing(null)}
                className="rounded-none"
              >
                Đóng
              </Button>
              <Button
                size="lg"
                onClick={confirmStartExam}
                disabled={
                  enteringExam ||
                  startingId === briefing.exam.id ||
                  (!briefing.inProgressAttemptId && (!checkInfo || !checkReady))
                }
                className="rounded-none gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                {enteringExam || startingId === briefing.exam.id
                  ? 'Đang khởi tạo...'
                  : briefing.inProgressAttemptId
                  ? 'Tiếp tục bài làm đang dở'
                  : 'Xác nhận Bắt đầu & Tính giờ'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
