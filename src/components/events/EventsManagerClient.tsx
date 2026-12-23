'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  ExternalLink,
  Play,
  Plus,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { useConfirmModal } from '@/components/ui/metro-modal';
import {
  EVENT_METRO_COLORS,
  computeEventProgress,
  type EventAttemptMeta,
  type EventExamMeta,
  type LmsEvent,
} from '@/lib/local-events';
import type { AppRole } from '@/types/exam';

const ITEM_STATUS_LABEL = {
  graded: { label: 'Đã có điểm', bg: 'bg-[#008A00] text-white' },
  submitted: { label: 'Chờ chấm điểm', bg: 'bg-[#008299] text-white' },
  in_progress: { label: 'Đang làm dở', bg: 'bg-[#D24726] text-white' },
  not_started: { label: 'Chưa bắt đầu', bg: 'bg-muted text-muted-foreground' },
} as const;

const SEGMENT_COLORS = [
  '#008299',
  '#0050EF',
  '#008A00',
  '#D24726',
  '#5133AB',
  '#AC193D',
];

/**
 * Events quản lý bằng Supabase (lms_events + lms_event_exams).
 * Toàn bộ tiến độ đóng góp từ kết quả bài thi được tính toán cục bộ trên trình duyệt.
 */
export function EventsManagerClient({ role }: { role: AppRole }) {
  const { toast } = useToast();
  const { confirmModal } = useConfirmModal();
  const canManage = role === 'teacher' || role === 'super_admin';

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [migrationMissing, setMigrationMissing] = React.useState(false);
  const [events, setEvents] = React.useState<LmsEvent[]>([]);
  const [exams, setExams] = React.useState<EventExamMeta[]>([]);
  const [attemptsByExam, setAttemptsByExam] = React.useState<Map<string, EventAttemptMeta[]>>(
    () => new Map()
  );

  // Create / Edit form state
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [accentColor, setAccentColor] = React.useState<string>(EVENT_METRO_COLORS[0].hex);
  const [startAt, setStartAt] = React.useState('');
  const [endAt, setEndAt] = React.useState('');
  const [targetScorePct, setTargetScorePct] = React.useState(80);
  const [selectedExamIds, setSelectedExamIds] = React.useState<string[]>([]);
  const [examSearch, setExamSearch] = React.useState('');

  const loadAll = React.useCallback(async () => {
    const supabase = createClient();
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const [exRes, evRes, linkRes] = await Promise.all([
        supabase
          .from('exams')
          .select('id, title, duration_minutes, open_at, close_at, subjects(name)')
          .order('open_at', { ascending: false })
          .limit(200),
        supabase
          .from('lms_events')
          .select('id, title, description, accent_color, start_at, end_at, target_score_pct, created_at, updated_at')
          .order('created_at', { ascending: false }),
        supabase
          .from('lms_event_exams')
          .select('event_id, exam_id, sort_order')
          .order('sort_order', { ascending: true }),
      ]);

      if (evRes.error || linkRes.error) {
        const msg = evRes.error?.message || linkRes.error?.message || '';
        if (/lms_events|lms_event_exams|does not exist|schema cache/i.test(msg)) {
          setMigrationMissing(true);
        } else {
          toast({
            title: 'Lỗi tải danh sách Events từ Supabase',
            description: msg,
            variant: 'destructive',
          });
        }
      } else {
        setMigrationMissing(false);
        const examIdsByEvent = new Map<string, string[]>();
        ((linkRes.data ?? []) as Array<{ event_id: string; exam_id: string }>).forEach((row) => {
          const list = examIdsByEvent.get(row.event_id) ?? [];
          list.push(row.exam_id);
          examIdsByEvent.set(row.event_id, list);
        });

        const mappedEvents: LmsEvent[] = ((evRes.data ?? []) as Array<Record<string, unknown>>).map(
          (row) => ({
            id: String(row.id),
            title: String(row.title ?? ''),
            description: String(row.description ?? ''),
            accentColor: String(row.accent_color ?? '#008299'),
            startAt: row.start_at ? String(row.start_at) : '',
            endAt: row.end_at ? String(row.end_at) : '',
            targetScorePct: Number(row.target_score_pct ?? 80),
            examIds: examIdsByEvent.get(String(row.id)) ?? [],
            createdByRole: 'teacher',
            createdAt: String(row.created_at ?? ''),
            updatedAt: String(row.updated_at ?? ''),
          })
        );
        setEvents(mappedEvents);
      }

      if (exRes.error) {
        toast({
          title: 'Lỗi tải danh sách bài thi',
          description: exRes.error.message,
          variant: 'destructive',
        });
      } else {
        const mappedExams: EventExamMeta[] = ((exRes.data ?? []) as Array<Record<string, unknown>>).map(
          (ex) => ({
            id: String(ex.id),
            title: String(ex.title ?? 'Kỳ thi'),
            subjectName: (ex.subjects as { name?: string } | null)?.name ?? 'Chung',
            durationMinutes: Number(ex.duration_minutes ?? 0),
            openAt: String(ex.open_at ?? ''),
            closeAt: String(ex.close_at ?? ''),
          })
        );
        setExams(mappedExams);
      }

      // Compute progress strictly on the client using student's own attempts & grading results
      if (user && role === 'student') {
        const [attRes, subRes] = await Promise.all([
          supabase
            .from('exam_attempts')
            .select('id, exam_id, status, grading_results(total_score, max_score, percentage)')
            .eq('student_id', user.id),
          supabase
            .from('submissions')
            .select('id, attempt_id')
            .eq('student_id', user.id),
        ]);

        const subByAttempt = new Map<string, string>();
        (subRes.data ?? []).forEach((s) => {
          subByAttempt.set(String(s.attempt_id), String(s.id));
        });

        const map = new Map<string, EventAttemptMeta[]>();
        ((attRes.data ?? []) as Array<Record<string, unknown>>).forEach((a) => {
          const examId = String(a.exam_id);
          const rawGr = a.grading_results as
            | { total_score?: number; max_score?: number; percentage?: number }
            | Array<{ total_score?: number; max_score?: number; percentage?: number }>
            | null;
          const gr = Array.isArray(rawGr) ? rawGr[0] : rawGr;

          const item: EventAttemptMeta = {
            id: String(a.id),
            examId,
            status: String(a.status ?? 'in_progress'),
            submittedScore: gr?.total_score ?? null,
            maxScore: gr?.max_score ?? null,
            percentage: gr?.percentage ?? null,
            submissionId: subByAttempt.get(String(a.id)) ?? null,
          };
          const list = map.get(examId) ?? [];
          list.push(item);
          map.set(examId, list);
        });
        setAttemptsByExam(map);
      }
    } finally {
      setLoading(false);
    }
  }, [role, toast]);

  React.useEffect(() => {
    const id = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadAll]);

  const examMap = React.useMemo(() => new Map(exams.map((e) => [e.id, e])), [exams]);

  function openCreateForm() {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setAccentColor(EVENT_METRO_COLORS[0].hex);
    setStartAt('');
    setEndAt('');
    setTargetScorePct(80);
    setSelectedExamIds([]);
    setExamSearch('');
    setFormOpen(true);
  }

  function openEditForm(ev: LmsEvent) {
    setEditingId(ev.id);
    setTitle(ev.title);
    setDescription(ev.description);
    setAccentColor(ev.accentColor);
    setStartAt(ev.startAt);
    setEndAt(ev.endAt);
    setTargetScorePct(ev.targetScorePct);
    setSelectedExamIds(ev.examIds);
    setExamSearch('');
    setFormOpen(true);
  }

  function toggleExamSelection(id: string) {
    setSelectedExamIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSaveEvent(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      toast({
        title: 'Thiếu tên sự kiện',
        description: 'Vui lòng nhập tên cho Event trước khi lưu.',
        variant: 'destructive',
      });
      return;
    }
    if (selectedExamIds.length === 0) {
      toast({
        title: 'Chưa chọn bài thi',
        description: 'Một Event cần bao gồm ít nhất 1 bài thi để tính tiến độ.',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    const supabase = createClient();
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const eventRow = {
        title: trimmed,
        description: description.trim(),
        accent_color: accentColor,
        start_at: startAt || null,
        end_at: endAt || null,
        target_score_pct: Math.min(100, Math.max(0, Number(targetScorePct) || 0)),
        updated_at: new Date().toISOString(),
      };

      let targetEventId = editingId;

      if (editingId) {
        const { error: updErr } = await supabase
          .from('lms_events')
          .update(eventRow)
          .eq('id', editingId);
        if (updErr) throw updErr;

        const { error: delLinksErr } = await supabase
          .from('lms_event_exams')
          .delete()
          .eq('event_id', editingId);
        if (delLinksErr) throw delLinksErr;
      } else {
        const { data: inserted, error: insErr } = await supabase
          .from('lms_events')
          .insert({
            ...eventRow,
            created_by: user?.id ?? null,
          })
          .select('id')
          .single();
        if (insErr || !inserted) throw insErr ?? new Error('Không thể tạo Event');
        targetEventId = String(inserted.id);
      }

      const linkRows = selectedExamIds.map((examId, idx) => ({
        event_id: targetEventId,
        exam_id: examId,
        sort_order: idx,
      }));
      const { error: insLinksErr } = await supabase.from('lms_event_exams').insert(linkRows);
      if (insLinksErr) throw insLinksErr;

      setFormOpen(false);
      toast({
        title: editingId ? 'Đã cập nhật Event trên Supabase' : 'Đã tạo Event mới trên Supabase',
        description: `"${trimmed}" gồm ${selectedExamIds.length} bài thi.`,
        variant: 'success',
      });
      await loadAll();
    } catch (err) {
      toast({
        title: 'Lưu Event thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại sau.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEvent(ev: LmsEvent) {
    const ok = await confirmModal({
      title: 'Xóa Event',
      content: `Bạn có chắc chắn muốn xóa sự kiện "${ev.title}" khỏi hệ thống?`,
      note: 'Các bài thi và kết quả làm bài gốc của học sinh vẫn được giữ nguyên.',
      variant: 'danger',
      confirmLabel: 'Xóa Event',
      cancelLabel: 'Hủy bỏ',
    });
    if (!ok) return;

    const supabase = createClient();
    const { error } = await supabase.from('lms_events').delete().eq('id', ev.id);
    if (error) {
      toast({
        title: 'Xóa Event thất bại',
        description: error.message,
        variant: 'destructive',
      });
      return;
    }

    setEvents((prev) => prev.filter((item) => item.id !== ev.id));
    toast({
      title: 'Đã xóa Event',
      description: `Đã gỡ sự kiện "${ev.title}" khỏi hệ thống.`,
      variant: 'default',
    });
  }

  const filteredExams = exams.filter(
    (ex) =>
      ex.title.toLowerCase().includes(examSearch.toLowerCase()) ||
      ex.subjectName.toLowerCase().includes(examSearch.toLowerCase())
  );

  return (
    <div className="space-y-5 w-full">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-foreground/15 pb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#008299]">
            Chuỗi bài thi &amp; Theo dõi tiến độ
          </p>
          <h1 className="text-2xl md:text-3xl font-light tracking-tight">
            Events ({events.length})
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Danh sách Event được lưu trên Supabase; tiến độ từng học sinh được tính toán trực tiếp trên trình duyệt từ kết quả bài thi.
          </p>
        </div>

        {canManage && (
          <Button
            onClick={openCreateForm}
            disabled={migrationMissing}
            className="h-10 gap-2 bg-[#008299] hover:bg-[#006E82] text-white rounded-none font-bold"
          >
            <Plus className="h-4 w-4" />
            Tạo Event mới
          </Button>
        )}
      </div>

      {migrationMissing && (
        <div className="border-2 border-[#D24726] bg-[#D24726]/10 p-4 text-sm space-y-1.5 rounded-none">
          <p className="font-bold text-[#D24726]">
            Chưa tạo bảng dữ liệu Events trên Supabase
          </p>
          <p className="text-xs text-foreground/90">
            Vui lòng chạy file SQL <code>supabase/migrations/20261224_events.sql</code> trong Supabase SQL Editor để kích hoạt quản lý Events.
          </p>
        </div>
      )}

      {/* Create / Edit Event Modal Form */}
      {formOpen && canManage && (
        <div className="fixed inset-0 z-[110] bg-black/65 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEvent}
            className="bg-card border-2 border-foreground/25 max-w-2xl w-full max-h-[90vh] flex flex-col rounded-none"
          >
            <div className="bg-[#008299] text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
              <h2 className="text-base font-bold uppercase tracking-wide">
                {editingId ? 'Chỉnh sửa Event' : 'Tạo Event từ nhiều bài thi'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 hover:bg-black/20"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider">
                    Tên Event *
                  </label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Chuỗi ôn tập Toán học kỳ II"
                    className="h-10 rounded-none border-2"
                    required
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider">
                    Mô tả ngắn
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Mục tiêu hoặc ghi chú cho chuỗi bài thi này..."
                    className="w-full rounded-none border-2 bg-background p-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider">
                    Ngày bắt đầu
                  </label>
                  <Input
                    type="date"
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                    className="h-10 rounded-none border-2"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider">
                    Ngày kết thúc
                  </label>
                  <Input
                    type="date"
                    value={endAt}
                    onChange={(e) => setEndAt(e.target.value)}
                    className="h-10 rounded-none border-2"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider">
                    Mục tiêu điểm TB (%)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={targetScorePct}
                    onChange={(e) => setTargetScorePct(Number(e.target.value))}
                    className="h-10 rounded-none border-2"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider">
                    Màu thẻ
                  </label>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {EVENT_METRO_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        onClick={() => setAccentColor(c.hex)}
                        className={`h-8 w-8 border-2 ${
                          accentColor === c.hex ? 'border-white ring-2 ring-foreground' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Multi-select Exams Picker */}
              <div className="border-t border-border pt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider">
                    Chọn các bài thi thuộc Event ({selectedExamIds.length} đã chọn) *
                  </label>
                  <div className="relative w-full sm:w-56">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input
                      value={examSearch}
                      onChange={(e) => setExamSearch(e.target.value)}
                      placeholder="Tìm bài thi..."
                      className="pl-8 h-8 text-xs rounded-none border-2"
                    />
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto border-2 border-border divide-y divide-border">
                  {loading ? (
                    <p className="p-3 text-xs text-muted-foreground">Đang tải danh sách bài thi...</p>
                  ) : filteredExams.length === 0 ? (
                    <p className="p-3 text-xs text-muted-foreground">Không tìm thấy bài thi phù hợp.</p>
                  ) : (
                    filteredExams.map((ex) => {
                      const checked = selectedExamIds.includes(ex.id);
                      return (
                        <label
                          key={ex.id}
                          className={`flex items-center gap-3 p-2.5 cursor-pointer select-none text-sm hover:bg-muted/50 ${
                            checked ? 'bg-[#008299]/10' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleExamSelection(ex.id)}
                            className="h-5 w-5 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold truncate">{ex.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {ex.subjectName} ·{' '}
                              {ex.durationMinutes === 0 ? 'Vô hạn' : `${ex.durationMinutes} phút`}
                            </p>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
                {selectedExamIds.length > 0 && (
                  <p className="text-[11px] text-muted-foreground">
                    Mỗi bài thi đóng góp tối đa{' '}
                    <strong>{(100 / selectedExamIds.length).toFixed(1)}%</strong> vào tiến độ Event dựa trên kết quả điểm đạt được.
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-border flex justify-end gap-2 shrink-0 bg-muted/20">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setFormOpen(false)}
                className="rounded-none"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="rounded-none bg-[#008299] hover:bg-[#006E82] text-white font-bold"
              >
                {saving ? 'Đang lưu...' : editingId ? 'Lưu cập nhật' : 'Tạo Event'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Events List */}
      {loading ? (
        <div className="border-2 border-border p-10 text-center text-sm text-muted-foreground bg-card">
          Đang tải danh sách Events...
        </div>
      ) : events.length === 0 ? (
        <div className="border-2 border-dashed border-border p-10 text-center space-y-3 bg-card">
          <Trophy className="h-10 w-10 mx-auto text-[#008299]" />
          <div className="space-y-1">
            <p className="font-bold text-base">Chưa có Event nào</p>
            <p className="text-sm text-muted-foreground">
              {canManage
                ? 'Nhấn Tạo Event mới để gom nhiều bài thi vào một sự kiện cho học sinh.'
                : 'Giáo viên chưa tạo Event nào. Vui lòng quay lại sau.'}
            </p>
          </div>
          {canManage && !migrationMissing && (
            <Button
              onClick={openCreateForm}
              className="gap-1.5 bg-[#008299] hover:bg-[#006E82] text-white rounded-none"
            >
              <Plus className="h-4 w-4" /> Tạo Event đầu tiên
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {events.map((ev) => {
            const summary = computeEventProgress(ev, examMap, attemptsByExam);
            return (
              <div
                key={ev.id}
                className="border-2 border-border bg-card flex flex-col rounded-none overflow-hidden"
              >
                {/* Event Colored Header */}
                <div
                  className="p-4 text-white flex items-start justify-between gap-3"
                  style={{ backgroundColor: ev.accentColor }}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Trophy className="h-4 w-4 shrink-0" />
                      <h2 className="text-lg font-bold leading-snug truncate">{ev.title}</h2>
                      {summary.isAchieved && (
                        <span className="text-[10px] font-extrabold uppercase bg-white text-[#008A00] px-1.5 py-0.5">
                          Đạt mục tiêu
                        </span>
                      )}
                    </div>
                    {ev.description && (
                      <p className="text-xs text-white/90 line-clamp-2">{ev.description}</p>
                    )}
                    {(ev.startAt || ev.endAt) && (
                      <p className="text-[11px] text-white/80 inline-flex items-center gap-1 pt-0.5">
                        <Clock className="h-3 w-3" />
                        {ev.startAt || '—'} → {ev.endAt || '—'}
                      </p>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(ev)}
                        className="p-1.5 hover:bg-black/20"
                        title="Chỉnh sửa Event"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(ev)}
                        className="p-1.5 hover:bg-black/20"
                        title="Xóa Event"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Progress Overview (computed strictly locally) */}
                <div className="p-4 space-y-3 border-b border-border">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {role === 'student'
                          ? 'Tiến độ đóng góp từ kết quả bài thi'
                          : 'Tổng quan cấu trúc Event'}
                      </p>
                      <p className="text-3xl font-light tracking-tight leading-none mt-1">
                        {role === 'student' ? `${summary.overallProgressPct}%` : `${summary.totalCount} bài thi`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      {role === 'student' && (
                        <>
                          <Badge variant="outline">
                            Đã làm: {summary.completedCount}/{summary.totalCount} bài
                          </Badge>
                          <Badge variant="secondary">
                            TB điểm: {summary.gradedCount > 0 ? `${summary.avgScorePct}%` : '—'}
                          </Badge>
                        </>
                      )}
                      <Badge variant={summary.isAchieved ? 'success' : 'outline'}>
                        Mục tiêu: {ev.targetScorePct}%
                      </Badge>
                    </div>
                  </div>

                  {role === 'student' && (
                    <div className="h-3.5 w-full bg-muted border border-border flex overflow-hidden">
                      {summary.items.map((item, idx) => (
                        <div
                          key={item.examId}
                          style={{
                            width: `${item.contributionPct}%`,
                            backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
                          }}
                          title={`${item.title}: đóng góp +${item.contributionPct.toFixed(1)}% / ${item.weightPct.toFixed(1)}%`}
                          className="h-full transition-all duration-300"
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Per-Exam Breakdown */}
                <div className="divide-y divide-border flex-1">
                  {summary.items.map((item, idx) => {
                    const st = ITEM_STATUS_LABEL[item.status];
                    const dotColor = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
                    return (
                      <div
                        key={item.examId}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-muted/30"
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span
                            className="h-3 w-3 shrink-0 mt-1.5"
                            style={{ backgroundColor: dotColor }}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{item.title}</p>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
                              <span>{item.subjectName}</span>
                              <span>·</span>
                              <span>
                                {role === 'student' ? (
                                  <>
                                    Đóng góp:{' '}
                                    <strong className="text-foreground">
                                      +{item.contributionPct.toFixed(1)}%
                                    </strong>{' '}
                                    / {item.weightPct.toFixed(1)}%
                                  </>
                                ) : (
                                  <>Trọng số: {item.weightPct.toFixed(1)}%</>
                                )}
                              </span>
                              {role === 'student' && item.bestPercentage !== null && (
                                <>
                                  <span>·</span>
                                  <strong className="text-[#008A00]">
                                    {item.bestScore !== null && item.maxScore !== null
                                      ? `${item.bestScore}/${item.maxScore} (${Math.round(item.bestPercentage)}%)`
                                      : `${Math.round(item.bestPercentage)}%`}
                                  </strong>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {role === 'student' && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 uppercase ${st.bg}`}>
                              {st.label}
                            </span>
                          )}

                          {role === 'student' && (
                            item.status === 'graded' && item.submissionId ? (
                              <Link
                                href={`/submissions/${item.submissionId}`}
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#008299] hover:underline"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Xem
                              </Link>
                            ) : item.inProgressAttemptId ? (
                              <Link
                                href={`/workspace/${item.inProgressAttemptId}`}
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#D24726] hover:underline"
                              >
                                <Play className="h-3.5 w-3.5" /> Tiếp
                              </Link>
                            ) : (
                              <Link
                                href="/exams"
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#0050EF] hover:underline"
                              >
                                <ClipboardList className="h-3.5 w-3.5" /> Làm bài
                              </Link>
                            )
                          )}

                          {role === 'teacher' && (
                            <Link
                              href={`/teacher/exams/${item.examId}/edit`}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#0050EF] hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" /> Mở đề
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
