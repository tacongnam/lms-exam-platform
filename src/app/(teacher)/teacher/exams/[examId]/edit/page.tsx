'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Copy, Eye, Plus, Save, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { MathContent } from '@/components/exam-workspace/MathContent';
import { useUnsavedChanges } from '@/components/layout/UnsavedChangesProvider';
import { LoadingChecklist } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import type { QuestionType, ScoringMethod } from '@/types/exam';

interface SectionDraft {
  id: string;
  title: string;
  description: string;
  material_html: string;
  weight: number;
  sort_order: number;
}

interface OptionDraft {
  id: string;
  label: string;
  content_html: string;
  match_target: string;
  is_correct: boolean;
  sort_order: number;
}

interface QuestionDraft {
  id: string;
  section_id: string | null;
  type: QuestionType;
  prompt_html: string;
  points: number;
  partial_credit_enabled: boolean;
  explanation_html: string;
  answer_key: Record<string, unknown>;
  sort_order: number;
  options: OptionDraft[];
}

const TEXT_COLORS = [
  { label: 'Đen', hex: '#0f172a' },
  { label: 'Đỏ', hex: '#dc2626' },
  { label: 'Xanh dương', hex: '#2563eb' },
  { label: 'Xanh lá', hex: '#16a34a' },
  { label: 'Tím', hex: '#7c3aed' },
];

export default function ExamBuilderPage() {
  const { examId } = useParams<{ examId: string }>();
  const { toast } = useToast();
  const { setDirty } = useUnsavedChanges();

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [collapsedSections, setCollapsedSections] = React.useState<Record<string, boolean>>({});
  const [selectedQuestionId, setSelectedQuestionId] = React.useState<string | null>(null);

  React.useEffect(() => {
    return () => setDirty(false);
  }, [setDirty]);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [subjectId, setSubjectId] = React.useState('');
  const [classId, setClassId] = React.useState('');
  const [durationMinutes, setDurationMinutes] = React.useState(60);
  const [maxAttempts, setMaxAttempts] = React.useState(1);
  const [openAt, setOpenAt] = React.useState('');
  const [closeAt, setCloseAt] = React.useState('');
  const [status, setStatus] = React.useState<'draft' | 'published' | 'archived'>('draft');
  const [randomQuestions, setRandomQuestions] = React.useState(false);
  const [shuffleOptions, setShuffleOptions] = React.useState(false);
  const [showResultsImmediately, setShowResultsImmediately] = React.useState(true);
  const [scoringMethod, setScoringMethod] = React.useState<ScoringMethod>('per_question');

  const [subjects, setSubjects] = React.useState<Array<{ id: string; name: string }>>([]);
  const [classes, setClasses] = React.useState<Array<{ id: string; name: string }>>([]);
  const [sections, setSections] = React.useState<SectionDraft[]>([]);
  const [questions, setQuestions] = React.useState<QuestionDraft[]>([]);

  const textareaRefs = React.useRef<Record<string, HTMLTextAreaElement | null>>({});

  React.useEffect(() => {
    const supabase = createClient();
    Promise.all([
      supabase.from('subjects').select('id, name').order('name'),
      supabase.from('classes').select('id, name').order('name'),
      supabase.from('exams').select('*').eq('id', examId).single(),
      supabase.from('exam_sections').select('*').eq('exam_id', examId).order('sort_order'),
      supabase.from('questions').select('*, question_options(*)').eq('exam_id', examId).order('sort_order'),
    ]).then(([subRes, clsRes, exRes, secRes, qRes]) => {
      if (exRes.error || secRes.error || qRes.error) {
        toast({
          title: 'Lỗi tải dữ liệu đề thi',
          description: exRes.error?.message ?? secRes.error?.message ?? qRes.error?.message,
          variant: 'destructive',
        });
      }
      setSubjects(subRes.data ?? []);
      setClasses(clsRes.data ?? []);
      if (exRes.data) {
        const ex = exRes.data;
        setTitle(ex.title ?? '');
        setDescription(ex.description ?? '');
        setSubjectId(ex.subject_id ?? '');
        setClassId(ex.class_id ?? '');
        setDurationMinutes(ex.duration_minutes ?? 60);
        setMaxAttempts(ex.max_attempts ?? 1);
        setOpenAt(ex.open_at ? new Date(ex.open_at).toISOString().slice(0, 16) : '');
        setCloseAt(ex.close_at ? new Date(ex.close_at).toISOString().slice(0, 16) : '');
        setStatus(ex.status ?? 'draft');
        setRandomQuestions(Boolean(ex.random_questions));
        setShuffleOptions(Boolean(ex.shuffle_options));
        setShowResultsImmediately(ex.show_results_immediately ?? true);
        setScoringMethod((ex.scoring_method as ScoringMethod) ?? 'per_question');
      }
      setSections(
        (secRes.data ?? []).map((s) => ({
          id: s.id,
          title: s.title ?? '',
          description: s.description ?? '',
          material_html: s.material_html ?? '',
          weight: Number(s.weight ?? 1),
          sort_order: s.sort_order ?? 0,
        }))
      );
      setQuestions(
        (qRes.data ?? []).map((q) => ({
          id: q.id,
          section_id: q.section_id,
          type: q.type as QuestionType,
          prompt_html: q.prompt_html ?? '',
          points: Number(q.points ?? 1),
          partial_credit_enabled: Boolean(q.partial_credit_enabled),
          explanation_html: q.explanation_html ?? '',
          answer_key: (q.answer_key as Record<string, unknown>) ?? {},
          sort_order: q.sort_order ?? 0,
          options: ((q.question_options as OptionDraft[]) ?? []).sort(
            (a, b) => a.sort_order - b.sort_order
          ),
        }))
      );
      setDirty(false);
      setLoading(false);
    });
  }, [examId, setDirty, toast]);

  const totalExamPoints = React.useMemo(
    () => Number(questions.reduce((sum, q) => sum + Number(q.points || 0), 0).toFixed(2)),
    [questions]
  );

  function wrapSelection(questionId: string, openTag: string, closeTag: string, fallback = 'nội dung') {
    const el = textareaRefs.current[questionId];
    const q = questions.find((item) => item.id === questionId);
    if (!q) return;

    const current = q.prompt_html;
    if (!el) {
      updateQuestion(questionId, { prompt_html: `${current}${openTag}${fallback}${closeTag}` });
      return;
    }

    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const selected = current.slice(start, end) || fallback;
    const next = `${current.slice(0, start)}${openTag}${selected}${closeTag}${current.slice(end)}`;
    updateQuestion(questionId, { prompt_html: next });
  }

  function updateQuestion(questionId: string, patch: Partial<QuestionDraft>) {
    setDirty(true);
    setQuestions((prev) => prev.map((q) => (q.id === questionId ? { ...q, ...patch } : q)));
  }

  async function addSection() {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('exam_sections')
      .insert({
        exam_id: examId,
        title: `Phần ${sections.length + 1}`,
        description: '',
        material_html: '',
        weight: 1,
        sort_order: sections.length,
      })
      .select('*')
      .single();

    if (error || !data) {
      toast({ title: 'Thêm phần thất bại', description: error?.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã thêm phần mới', variant: 'success' });
    setSections((prev) => [
      ...prev,
      {
        id: data.id,
        title: data.title,
        description: data.description ?? '',
        material_html: data.material_html ?? '',
        weight: 1,
        sort_order: data.sort_order,
      },
    ]);
  }

  async function deleteSection(sectionId: string) {
    if (sections.length <= 1) {
      toast({ title: 'Không thể xóa phần cuối cùng', variant: 'destructive' });
      return;
    }
    if (!window.confirm('Xóa phần này và toàn bộ câu hỏi thuộc phần này?')) return;

    const supabase = createClient();
    await supabase.from('questions').delete().eq('section_id', sectionId);
    const { error } = await supabase.from('exam_sections').delete().eq('id', sectionId);
    if (error) {
      toast({ title: 'Xóa phần thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    setSections((prev) => prev.filter((s) => s.id !== sectionId));
    setQuestions((prev) => prev.filter((q) => q.section_id !== sectionId));
    toast({ title: 'Đã xóa phần câu hỏi', variant: 'success' });
  }

  async function addQuestion(sectionId: string) {
    const supabase = createClient();
    const { data: q, error } = await supabase
      .from('questions')
      .insert({
        exam_id: examId,
        section_id: sectionId,
        type: 'single_choice',
        prompt_html: 'Nội dung câu hỏi mới (hỗ trợ <b>HTML</b> và $LaTeX$)',
        answer_key: {},
        points: 1,
        sort_order: questions.length,
      })
      .select('*')
      .single();

    if (error || !q) {
      toast({ title: 'Thêm câu hỏi thất bại', description: error?.message, variant: 'destructive' });
      return;
    }

    const defaultOpts = ['A', 'B', 'C', 'D'].map((lbl, idx) => ({
      question_id: q.id,
      label: lbl,
      content_html: `Phương án ${lbl}`,
      is_correct: idx === 0,
      sort_order: idx,
    }));

    const { data: insertedOpts } = await supabase.from('question_options').insert(defaultOpts).select('*');
    const correctOpt = insertedOpts?.[0];
    if (correctOpt) {
      await supabase.from('questions').update({ answer_key: { correctOptionId: correctOpt.id } }).eq('id', q.id);
    }

    toast({ title: 'Đã thêm câu hỏi mới', variant: 'success' });
    setQuestions((prev) => [
      ...prev,
      {
        id: q.id,
        section_id: sectionId,
        type: 'single_choice',
        prompt_html: q.prompt_html,
        points: 1,
        partial_credit_enabled: false,
        explanation_html: '',
        answer_key: correctOpt ? { correctOptionId: correctOpt.id } : {},
        sort_order: q.sort_order,
        options: (insertedOpts ?? []).map((o) => ({
          id: o.id,
          label: o.label,
          content_html: o.content_html,
          match_target: o.match_target ?? '',
          is_correct: o.is_correct,
          sort_order: o.sort_order,
        })),
      },
    ]);
  }

  async function addBlankOrOption(questionId: string, defaultLabel?: string) {
    const q = questions.find((item) => item.id === questionId);
    if (!q) return;
    const supabase = createClient();
    const label = defaultLabel ?? String.fromCharCode(65 + q.options.length);
    const { data: opt, error } = await supabase
      .from('question_options')
      .insert({
        question_id: questionId,
        label,
        content_html: q.type === 'fill_in_blank' ? '' : `Mục ${q.options.length + 1}`,
        match_target: '',
        is_correct: q.type === 'fill_in_blank',
        sort_order: q.options.length,
      })
      .select('*')
      .single();
    if (error || !opt) {
      toast({ title: 'Thêm lựa chọn thất bại', description: error?.message, variant: 'destructive' });
      return;
    }
    updateQuestion(questionId, {
      options: [
        ...q.options,
        {
          id: opt.id,
          label: opt.label,
          content_html: opt.content_html,
          match_target: opt.match_target ?? '',
          is_correct: opt.is_correct,
          sort_order: opt.sort_order,
        },
      ],
    });
  }

  async function deleteOption(questionId: string, optionId: string) {
    const q = questions.find((item) => item.id === questionId);
    if (!q) return;
    if (q.options.length <= 1) {
      toast({ title: 'Cần giữ lại ít nhất 1 phương án', variant: 'destructive' });
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.from('question_options').delete().eq('id', optionId);
    if (error) {
      toast({ title: 'Xóa phương án thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    updateQuestion(questionId, {
      options: q.options.filter((o) => o.id !== optionId),
    });
    toast({ title: 'Đã xóa phương án' });
  }

  async function deleteQuestion(questionId: string) {
    if (!window.confirm('Xóa câu hỏi này khỏi đề thi?')) return;
    const supabase = createClient();
    const { error } = await supabase.from('questions').delete().eq('id', questionId);
    if (error) {
      toast({ title: 'Xóa câu hỏi thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    setQuestions((prev) => prev.filter((q) => q.id !== questionId));
    toast({ title: 'Đã xóa câu hỏi', variant: 'success' });
  }

  async function duplicateQuestion(q: QuestionDraft) {
    if (!q.section_id) return;
    const supabase = createClient();
    const { data: copyQ, error } = await supabase
      .from('questions')
      .insert({
        exam_id: examId,
        section_id: q.section_id,
        type: q.type,
        prompt_html: `${q.prompt_html} (Bản sao)`,
        answer_key: q.answer_key,
        explanation_html: q.explanation_html || null,
        points: q.points,
        partial_credit_enabled: q.partial_credit_enabled,
        sort_order: questions.length,
      })
      .select('*')
      .single();

    if (error || !copyQ) {
      toast({ title: 'Sao chép thất bại', description: error?.message, variant: 'destructive' });
      return;
    }
    let newOpts: OptionDraft[] = [];
    if (q.options.length > 0) {
      const { data: optRows } = await supabase
        .from('question_options')
        .insert(
          q.options.map((o, idx) => ({
            question_id: copyQ.id,
            label: o.label,
            content_html: o.content_html,
            match_target: o.match_target || null,
            is_correct: o.is_correct,
            sort_order: idx,
          }))
        )
        .select('*');
      newOpts = (optRows ?? []) as OptionDraft[];
    }
    setQuestions((prev) => [...prev, { ...q, id: copyQ.id, prompt_html: copyQ.prompt_html, options: newOpts }]);
    toast({ title: 'Đã sao chép câu hỏi', variant: 'success' });
  }

  function moveQuestion(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[idx], next[target]] = [next[target], next[idx]];
    setQuestions(next.map((q, i) => ({ ...q, sort_order: i })));
  }

  async function saveAll(nextStatus?: 'draft' | 'published') {
    const targetStatus = nextStatus ?? status;
    if (targetStatus === 'published' && (questions.length === 0 || totalExamPoints <= 0)) {
      toast({
        title: 'Không thể xuất bản',
        description: 'Đề thi phải có ít nhất 1 câu hỏi và tổng điểm > 0.',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();

      const { error: exErr } = await supabase
        .from('exams')
        .update({
          title: title.trim(),
          description: description || null,
          subject_id: subjectId,
          class_id: classId,
          duration_minutes: durationMinutes,
          max_attempts: maxAttempts,
          open_at: new Date(openAt).toISOString(),
          close_at: new Date(closeAt).toISOString(),
          status: targetStatus,
          published_at: targetStatus === 'published' ? new Date().toISOString() : null,
          random_questions: randomQuestions,
          shuffle_options: shuffleOptions,
          show_results_immediately: showResultsImmediately,
          scoring_method: scoringMethod,
          total_points: totalExamPoints,
        })
        .eq('id', examId);

      if (exErr) {
        toast({ title: 'Lỗi lưu cấu hình đề thi', description: exErr.message, variant: 'destructive' });
        return;
      }

      for (const sec of sections) {
        const { error: secErr } = await supabase
          .from('exam_sections')
          .update({
            title: sec.title,
            description: sec.description,
            material_html: sec.material_html || null,
            sort_order: sec.sort_order,
          })
          .eq('id', sec.id);
        if (secErr) {
          toast({ title: 'Lỗi lưu phần đề thi', description: secErr.message, variant: 'destructive' });
          return;
        }
      }

      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        let computedKey = { ...q.answer_key };
        if (q.type === 'single_choice') {
          const correct = q.options.find((o) => o.is_correct);
          computedKey = { correctOptionId: correct?.id ?? null };
        } else if (q.type === 'multiple_choice') {
          computedKey = { correctOptionIds: q.options.filter((o) => o.is_correct).map((o) => o.id) };
        } else if (q.type === 'matching' || q.type === 'drag_and_drop') {
          const pairs: Record<string, string> = {};
          q.options.forEach((o) => {
            if (o.match_target) pairs[o.id] = o.match_target;
          });
          computedKey = { pairs };
        } else if (q.type === 'ordering') {
          computedKey = { orderedIds: q.options.map((o) => o.id) };
        } else if (q.type === 'fill_in_blank') {
          const blanks: Record<string, string> = {};
          q.options.forEach((o) => {
            if (o.label) blanks[o.label] = o.content_html;
          });
          computedKey = { blanks };
        }

        const { error: qErr } = await supabase
          .from('questions')
          .update({
            section_id: q.section_id,
            type: q.type,
            prompt_html: q.prompt_html,
            points: q.points,
            partial_credit_enabled: q.partial_credit_enabled,
            explanation_html: q.explanation_html || null,
            answer_key: computedKey,
            sort_order: i,
          })
          .eq('id', q.id);

        if (qErr) {
          toast({ title: 'Lỗi lưu câu hỏi', description: qErr.message, variant: 'destructive' });
          return;
        }

        for (let oi = 0; oi < q.options.length; oi++) {
          const opt = q.options[oi];
          await supabase
            .from('question_options')
            .update({
              label: opt.label,
              content_html: opt.content_html,
              match_target: opt.match_target || null,
              is_correct: opt.is_correct,
              sort_order: oi,
            })
            .eq('id', opt.id);
        }
      }

      setStatus(targetStatus);
      setDirty(false);
      toast({ title: 'Đã lưu toàn bộ đề thi và câu hỏi', variant: 'success' });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <LoadingChecklist
        title="Đang tải Exam Builder..."
        steps={[
          { label: 'Môn học & Lớp học', status: subjects.length > 0 ? 'done' : 'loading' },
          { label: 'Cấu hình đề thi', status: title ? 'done' : 'loading' },
          { label: 'Danh sách Phần (Sections)', status: sections.length > 0 ? 'done' : 'loading' },
          { label: 'Danh sách Câu hỏi & Đáp án', status: 'loading' },
        ]}
      />
    );
  }

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col gap-3">
      <div className="rounded-2xl border bg-card px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs font-mono text-muted-foreground">EXAM BUILDER</span>
          <span className="font-semibold text-base truncate">{title}</span>
          <Badge variant={status === 'published' ? 'success' : 'secondary'}>
            {status === 'published' ? 'Đã xuất bản' : status === 'draft' ? 'Bản nháp' : 'Lưu trữ'}
          </Badge>
          <Badge variant="outline">{totalExamPoints} điểm</Badge>
        </div>

        <div className="flex items-center gap-2">
          <Link href={`/teacher/exams/${examId}/preview`}>
            <Button size="sm" variant="outline" className="gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              Xem toàn đề
            </Button>
          </Link>
          <Button size="sm" variant="outline" onClick={() => saveAll()} disabled={saving} className="gap-1.5">
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Đang lưu...' : 'Lưu'}
          </Button>
          {status !== 'published' && (
            <Button size="sm" onClick={() => saveAll('published')} disabled={saving}>
              Xuất bản
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 grid gap-5 lg:grid-cols-12 min-h-0">
        {/* MAIN CONTENT — BÊN TRÁI */}
        <div className="lg:col-span-8 overflow-y-auto pr-1 space-y-5">
          {sections.map((sec, sIdx) => {
            const secQuestions = questions.filter((q) => q.section_id === sec.id);
            const secPoints = secQuestions.reduce((acc, q) => acc + Number(q.points || 0), 0);
            const isCollapsed = Boolean(collapsedSections[sec.id]);

            return (
              <div key={sec.id} className="rounded-3xl border bg-card p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      setCollapsedSections((prev) => ({ ...prev, [sec.id]: !prev[sec.id] }))
                    }
                    title={isCollapsed ? 'Mở rộng phần' : 'Thu gọn phần'}
                  >
                    {isCollapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                  </Button>
                  <div className="flex-1 space-y-2">
                    <Input
                      className="font-semibold text-base"
                      value={sec.title}
                      onChange={(e) => {
                        setDirty(true);
                        setSections((prev) =>
                          prev.map((s, i) => (i === sIdx ? { ...s, title: e.target.value } : s))
                        );
                      }}
                    />
                    {!isCollapsed && (
                      <Input
                        className="text-sm"
                        placeholder="Mô tả phần câu hỏi..."
                        value={sec.description}
                        onChange={(e) => {
                          setDirty(true);
                          setSections((prev) =>
                            prev.map((s, i) => (i === sIdx ? { ...s, description: e.target.value } : s))
                          );
                        }}
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right text-xs font-mono text-muted-foreground">
                      <p>{secQuestions.length} câu hỏi</p>
                      <p className="font-semibold text-foreground text-sm">{secPoints.toFixed(2)} điểm</p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => deleteSection(sec.id)}
                      title="Xóa phần này"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>

                {!isCollapsed && (
                  <>

                {/* Tài liệu cho Section (Dual View: HTML + LaTeX / iframe PDF / YouTube) */}
                <div className="rounded-2xl border bg-muted/20 p-4 space-y-2.5">
                  <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Tài liệu đính kèm của {sec.title} (Dual View: HTML + $LaTeX$ / iframe PDF / YouTube)
                  </label>
                  <textarea
                    rows={2}
                    className="w-full rounded-md border bg-background p-2.5 text-sm font-mono"
                    placeholder='Ví dụ: <iframe src="https://www.youtube.com/embed/..." width="100%" height="260"></iframe> hoặc văn bản đọc hiểu...'
                    value={sec.material_html}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((s, i) => (i === sIdx ? { ...s, material_html: e.target.value } : s))
                      )
                    }
                  />
                  {sec.material_html && (
                    <div className="rounded-xl border bg-background p-3">
                      <MathContent html={sec.material_html} />
                    </div>
                  )}
                </div>

                <div className="space-y-5">
                  {secQuestions.map((q) => {
                    const globalIdx = questions.findIndex((item) => item.id === q.id);
                    return (
                      <div
                        key={q.id}
                        onClick={() => setSelectedQuestionId(q.id)}
                        className={`rounded-2xl border p-5 space-y-4 transition-colors ${
                          selectedQuestionId === q.id
                            ? 'border-[var(--role-primary)] bg-muted/15'
                            : 'bg-muted/10'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-mono font-bold">Câu {globalIdx + 1}</span>
                            <select
                              className="rounded-md border bg-background px-2.5 py-1.5 text-sm"
                              value={q.type}
                              onChange={(e) =>
                                updateQuestion(q.id, { type: e.target.value as QuestionType })
                              }
                            >
                              <option value="single_choice">Single Choice</option>
                              <option value="multiple_choice">Multiple Choice</option>
                              <option value="true_false">True / False</option>
                              <option value="numeric">Numeric</option>
                              <option value="short_answer">Short Answer</option>
                              <option value="fill_in_blank">Fill in the Blank</option>
                              <option value="matching">Matching</option>
                              <option value="ordering">Ordering</option>
                              <option value="essay">Essay</option>
                              <option value="file_upload">File Upload</option>
                            </select>
                            <Input
                              type="number"
                              min={0}
                              step={0.25}
                              className="w-20 h-9 text-sm"
                              value={String(q.points ?? 1)}
                              onChange={(e) =>
                                updateQuestion(q.id, { points: Number(e.target.value) })
                              }
                            />
                            <span className="text-sm text-muted-foreground">điểm</span>
                          </div>

                          <div className="flex items-center gap-1">
                            <Button size="icon" variant="ghost" onClick={() => moveQuestion(globalIdx, -1)}>
                              <ArrowUp className="h-4 w-4" />
                            </Button>
                            <Button size="icon" variant="ghost" onClick={() => moveQuestion(globalIdx, 1)}>
                              <ArrowDown className="h-4 w-4" />
                            </Button>
                            <Button size="icon" variant="ghost" onClick={() => duplicateQuestion(q)}>
                              <Copy className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              type="button"
                              variant={selectedQuestionId === q.id ? 'default' : 'outline'}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedQuestionId((prev) => (prev === q.id ? null : q.id));
                              }}
                              className="gap-1 h-8"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              {selectedQuestionId === q.id ? 'Đang xem trước' : 'Xem trước'}
                            </Button>
                            <Button size="icon" variant="ghost" onClick={() => deleteQuestion(q.id)}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </div>

                        
                            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-background px-2.5 py-1.5">
                              <button
                                type="button"
                                onClick={() => wrapSelection(q.id, '<b>', '</b>', 'chữ đậm')}
                                className="rounded px-2 py-0.5 text-sm font-bold hover:bg-muted"
                              >
                                B
                              </button>
                              <button
                                type="button"
                                onClick={() => wrapSelection(q.id, '<i>', '</i>', 'chữ nghiêng')}
                                className="rounded px-2 py-0.5 text-sm italic hover:bg-muted"
                              >
                                I
                              </button>
                              <button
                                type="button"
                                onClick={() => wrapSelection(q.id, '<u>', '</u>', 'gạch chân')}
                                className="rounded px-2 py-0.5 text-sm underline hover:bg-muted"
                              >
                                U
                              </button>
                              <span className="h-4 w-px bg-border mx-1" />
                              {TEXT_COLORS.map((c) => (
                                <button
                                  key={c.hex}
                                  type="button"
                                  onClick={() =>
                                    wrapSelection(q.id, `<span style="color:${c.hex}">`, '</span>', 'chữ màu')
                                  }
                                  className="h-5 w-5 rounded-full border"
                                  style={{ backgroundColor: c.hex }}
                                  title={`Màu ${c.label}`}
                                />
                              ))}
                              <span className="h-4 w-px bg-border mx-1" />
                              <button
                                type="button"
                                onClick={() => wrapSelection(q.id, '$', '$', 'x^2 + y^2 = r^2')}
                                className="rounded px-2 py-0.5 text-xs font-mono hover:bg-muted"
                              >
                                $LaTeX$
                              </button>
                            </div>

                            <textarea
                              ref={(el) => {
                                textareaRefs.current[q.id] = el;
                              }}
                              rows={3}
                              className="w-full rounded-md border bg-background p-3 text-sm font-mono"
                              value={q.prompt_html}
                              onChange={(e) => updateQuestion(q.id, { prompt_html: e.target.value })}
                            />

                            {(q.type === 'single_choice' || q.type === 'multiple_choice') && (
                              <div className="space-y-2">
                                {q.options.map((opt, oIdx) => (
                                  <div key={opt.id} className="flex items-center gap-2">
                                    <input
                                      type={q.type === 'single_choice' ? 'radio' : 'checkbox'}
                                      name={`correct-${q.id}`}
                                      checked={Boolean(opt.is_correct)}
                                      onChange={() =>
                                        updateQuestion(q.id, {
                                          options: q.options.map((o, idx) =>
                                            q.type === 'single_choice'
                                              ? { ...o, is_correct: idx === oIdx }
                                              : idx === oIdx
                                              ? { ...o, is_correct: !o.is_correct }
                                              : o
                                          ),
                                        })
                                      }
                                    />
                                    <span className="w-6 text-sm font-bold">{opt.label}</span>
                                    <Input
                                      className="h-9 text-sm"
                                      value={opt.content_html ?? ''}
                                      onChange={(e) =>
                                        updateQuestion(q.id, {
                                          options: q.options.map((o, idx) =>
                                            idx === oIdx ? { ...o, content_html: e.target.value } : o
                                          ),
                                        })
                                      }
                                    />
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => deleteOption(q.id, opt.id)}
                                      title="Xóa phương án"
                                    >
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </div>
                                ))}
                                <Button type="button" size="sm" variant="ghost" onClick={() => addBlankOrOption(q.id)}>
                                  + Thêm phương án
                                </Button>
                              </div>
                            )}

                            {q.type === 'true_false' && (
                              <div className="flex gap-2">
                                {[true, false].map((val) => (
                                  <Button
                                    key={String(val)}
                                    size="sm"
                                    type="button"
                                    variant={q.answer_key.correctValue === val ? 'default' : 'outline'}
                                    onClick={() => updateQuestion(q.id, { answer_key: { correctValue: val } })}
                                  >
                                    {val ? 'Đúng' : 'Sai'}
                                  </Button>
                                ))}
                              </div>
                            )}

                            {q.type === 'numeric' && (
                              <div className="grid grid-cols-2 gap-2">
                                <Input
                                  type="number"
                                  step="any"
                                  placeholder="Giá trị đúng"
                                  value={String(q.answer_key.expectedValue ?? '')}
                                  onChange={(e) =>
                                    updateQuestion(q.id, {
                                      answer_key: { ...q.answer_key, expectedValue: Number(e.target.value) },
                                    })
                                  }
                                />
                                <Input
                                  type="number"
                                  step="any"
                                  placeholder="Sai số (±)"
                                  value={String(q.answer_key.tolerance ?? 0)}
                                  onChange={(e) =>
                                    updateQuestion(q.id, {
                                      answer_key: { ...q.answer_key, tolerance: Number(e.target.value) },
                                    })
                                  }
                                />
                              </div>
                            )}

                            {q.type === 'short_answer' && (
                              <Input
                                placeholder="Các đáp án chấp nhận (ngăn cách bởi |, vd: Hà Nội | Ha Noi)"
                                value={((q.answer_key.acceptedAnswers as string[]) ?? []).join(' | ')}
                                onChange={(e) =>
                                  updateQuestion(q.id, {
                                    answer_key: {
                                      acceptedAnswers: e.target.value
                                        .split('|')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    },
                                  })
                                }
                              />
                            )}

                            {q.type === 'fill_in_blank' && (
                              <div className="space-y-2">
                                <p className="text-xs text-muted-foreground">
                                  Danh sách ô trống & đáp án đúng (tự động đồng bộ cho học sinh):
                                </p>
                                {q.options.map((opt, oIdx) => (
                                  <div key={opt.id} className="grid grid-cols-[1fr_2fr_auto] gap-2 items-center">
                                    <Input
                                      className="h-9 text-sm"
                                      placeholder={`Tên ô (vd: blank${oIdx + 1})`}
                                      value={opt.label ?? ''}
                                      onChange={(e) =>
                                        updateQuestion(q.id, {
                                          options: q.options.map((o, idx) =>
                                            idx === oIdx ? { ...o, label: e.target.value } : o
                                          ),
                                        })
                                      }
                                    />
                                    <Input
                                      className="h-9 text-sm"
                                      placeholder="Đáp án đúng cho ô trống này"
                                      value={opt.content_html ?? ''}
                                      onChange={(e) =>
                                        updateQuestion(q.id, {
                                          options: q.options.map((o, idx) =>
                                            idx === oIdx ? { ...o, content_html: e.target.value } : o
                                          ),
                                        })
                                      }
                                    />
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => deleteOption(q.id, opt.id)}
                                      title="Xóa ô trống"
                                    >
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </div>
                                ))}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => addBlankOrOption(q.id, `blank${q.options.length + 1}`)}
                                >
                                  + Thêm ô trống
                                </Button>
                              </div>
                            )}

                            {q.type === 'matching' && (
                              <div className="space-y-2">
                                {q.options.map((opt, oIdx) => (
                                  <div key={opt.id} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                                    <Input
                                      className="h-9 text-sm"
                                      placeholder={`Vế trái ${oIdx + 1}`}
                                      value={opt.content_html ?? ''}
                                      onChange={(e) =>
                                        updateQuestion(q.id, {
                                          options: q.options.map((o, idx) =>
                                            idx === oIdx ? { ...o, content_html: e.target.value } : o
                                          ),
                                        })
                                      }
                                    />
                                    <Input
                                      className="h-9 text-sm"
                                      placeholder="Vế phải ghép đúng"
                                      value={opt.match_target ?? ''}
                                      onChange={(e) =>
                                        updateQuestion(q.id, {
                                          options: q.options.map((o, idx) =>
                                            idx === oIdx ? { ...o, match_target: e.target.value } : o
                                          ),
                                        })
                                      }
                                    />
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => deleteOption(q.id, opt.id)}
                                      title="Xóa cặp nối"
                                    >
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </div>
                                ))}
                                <Button type="button" size="sm" variant="ghost" onClick={() => addBlankOrOption(q.id)}>
                                  + Thêm cặp nối
                                </Button>
                              </div>
                            )}

                            {q.type === 'ordering' && (
                              <div className="space-y-1.5">
                                <p className="text-xs text-muted-foreground">Thứ tự đúng từ trên xuống dưới:</p>
                                {q.options.map((opt, oIdx) => (
                                  <div key={opt.id} className="flex items-center gap-2">
                                    <span className="w-7 text-sm font-bold">#{oIdx + 1}</span>
                                    <Input
                                      className="h-9 text-sm"
                                      value={opt.content_html ?? ''}
                                      onChange={(e) =>
                                        updateQuestion(q.id, {
                                          options: q.options.map((o, idx) =>
                                            idx === oIdx ? { ...o, content_html: e.target.value, label: e.target.value } : o
                                          ),
                                        })
                                      }
                                    />
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      onClick={() => deleteOption(q.id, opt.id)}
                                      title="Xóa bước"
                                    >
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </div>
                                ))}
                                <Button type="button" size="sm" variant="ghost" onClick={() => addBlankOrOption(q.id)}>
                                  + Thêm bước
                                </Button>
                              </div>
                            )}

                            <Input
                              className="h-9 text-sm"
                              placeholder="Giải thích đáp án (tùy chọn)..."
                              value={q.explanation_html ?? ''}
                              onChange={(e) => updateQuestion(q.id, { explanation_html: e.target.value })}
                            />


                        {selectedQuestionId === q.id && (
                        <div className="rounded-xl border bg-background p-4 space-y-2.5">
                          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                            Xem trước trực tiếp (Câu {globalIdx + 1})
                          </p>
                          <MathContent html={q.prompt_html} />

                          {(q.type === 'single_choice' || q.type === 'multiple_choice') && (
                            <div className="grid gap-1.5 sm:grid-cols-2">
                              {q.options.map((o) => (
                                <div
                                  key={o.id}
                                  className={`rounded-lg border px-3 py-2 text-sm flex gap-2 ${
                                    o.is_correct ? 'border-emerald-500 bg-emerald-500/10' : ''
                                  }`}
                                >
                                  <strong>{o.label}.</strong>
                                  <MathContent html={o.content_html} />
                                </div>
                              ))}
                            </div>
                          )}

                          {q.type === 'fill_in_blank' && (
                            <div className="flex flex-wrap gap-2 text-sm">
                              {q.options.map((o) => (
                                <span key={o.id} className="rounded border px-2.5 py-1 bg-muted/40">
                                  [{o.label}] = <strong>{o.content_html || '...'}</strong>
                                </span>
                              ))}
                            </div>
                          )}

                          {q.type === 'matching' && (
                            <div className="space-y-1 text-sm">
                              {q.options.map((o) => (
                                <div key={o.id} className="flex gap-2">
                                  <span>{o.content_html}</span> → <strong>{o.match_target || '...'}</strong>
                                </div>
                              ))}
                            </div>
                          )}

                          {q.type === 'ordering' && (
                            <ol className="list-decimal list-inside text-sm space-y-0.5">
                              {q.options.map((o) => (
                                <li key={o.id}>{o.content_html}</li>
                              ))}
                            </ol>
                          )}

                          {q.explanation_html && (
                            <div className="border-t pt-2 text-sm text-muted-foreground">
                              <strong>Giải thích:</strong> <MathContent html={q.explanation_html} />
                            </div>
                          )}
                        </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <Button type="button" variant="outline" size="sm" onClick={() => addQuestion(sec.id)} className="gap-1">
                  <Plus className="h-4 w-4" /> Thêm câu hỏi vào {sec.title}
                </Button>
                  </>
                )}
              </div>
            );
          })}

          <Button type="button" variant="outline" onClick={addSection} className="w-full gap-1.5">
            <Plus className="h-4 w-4" /> Thêm Phần mới (Add Section)
          </Button>
        </div>

        {/* RIGHT SIDEBAR — BÊN PHẢI */}
        <aside className="lg:col-span-4 overflow-y-auto rounded-3xl border bg-card p-6 space-y-4">
          <h2 className="text-base font-semibold border-b pb-2">Thiết lập Đề thi</h2>

          <div>
            <label className="text-sm font-medium">Tên đề thi</label>
            <Input value={title} onChange={(e) => { setDirty(true); setTitle(e.target.value); }} />
          </div>

          <div>
            <label className="text-sm font-medium">Mô tả / Hướng dẫn</label>
            <textarea
              rows={2}
              className="w-full rounded-md border bg-background p-2.5 text-sm"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-sm font-medium">Môn học</label>
              <select
                className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium">Lớp</label>
              <select
                className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-sm font-medium">Thời lượng (phút, 0 = vô hạn)</label>
              <Input
                type="number"
                min={0}
                value={String(durationMinutes)}
                onChange={(e) => {
                  setDirty(true);
                  setDurationMinutes(Math.max(0, Number(e.target.value)));
                }}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Số lần làm bài</label>
              <Input
                type="number"
                min={1}
                value={String(maxAttempts)}
                onChange={(e) => setMaxAttempts(Number(e.target.value))}
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium">Thời gian mở đề</label>
            <Input type="datetime-local" value={openAt} onChange={(e) => setOpenAt(e.target.value)} />
          </div>

          <div>
            <label className="text-sm font-medium">Hạn chót đóng đề</label>
            <Input type="datetime-local" value={closeAt} onChange={(e) => setCloseAt(e.target.value)} />
          </div>

          <div>
            <label className="text-sm font-medium">Cách tính điểm</label>
            <select
              className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
              value={scoringMethod}
              onChange={(e) => setScoringMethod(e.target.value as ScoringMethod)}
            >
              <option value="per_question">Theo từng câu</option>
              <option value="partial_credit">Điểm thành phần (Partial Credit)</option>
              <option value="winner_takes_all">Đúng toàn bộ mới có điểm</option>
              <option value="weighted_sections">Theo trọng số phần</option>
            </select>
          </div>

          <div className="space-y-2 text-sm pt-1">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={randomQuestions}
                onChange={(e) => setRandomQuestions(e.target.checked)}
              />
              Trộn thứ tự câu hỏi
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
              />
              Trộn thứ tự đáp án
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={showResultsImmediately}
                onChange={(e) => setShowResultsImmediately(e.target.checked)}
              />
              Cho phép học sinh xem kết quả sau khi nộp
            </label>
          </div>

          <Button onClick={() => saveAll()} disabled={saving} className="w-full">
            {saving ? 'Đang lưu...' : 'Lưu thiết lập đề thi'}
          </Button>
        </aside>
      </div>
    </div>
  );
}
