'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Copy, Download, Eye, FileJson, Lock, Plus, Save, Trash2, Unlock, Upload } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { MathContent } from '@/components/exam-workspace/MathContent';
import { useUnsavedChanges } from '@/components/layout/UnsavedChangesProvider';
import { ProgressiveLoadingOverlay } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useConfirmModal } from '@/components/ui/metro-modal';
import { SAMPLE_EXAM_JSON, parseAndValidateExamJson, type ExamJsonPayload } from '@/lib/exam/exam-json';
import {
  EPDF_QR_IMAGE_URL,
  EPDF_SCRIPT_URL,
  buildQrPdfPromptHtml,
  extractQrPdfDescription,
  isQrPdfQuestionPrompt,
} from '@/lib/qr-pdf-template';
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

const DebouncedMaterialPreview = React.memo(function DebouncedMaterialPreview({
  html,
}: {
  html: string;
}) {
  const [debouncedHtml, setDebouncedHtml] = React.useState(html);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedHtml(html), 700);
    return () => clearTimeout(timer);
  }, [html]);

  if (!debouncedHtml) return null;
  return (
    <div className="rounded-none border bg-background p-3">
      <MathContent html={debouncedHtml} />
    </div>
  );
});

export default function ExamBuilderPage() {
  const { examId } = useParams<{ examId: string }>();
  const { toast } = useToast();
  const { confirmModal } = useConfirmModal();
  const { setDirty } = useUnsavedChanges();

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [collapsedSections, setCollapsedSections] = React.useState<Record<string, boolean>>({});
  const [selectedQuestionId, setSelectedQuestionId] = React.useState<string | null>(null);
  const [jsonModalOpen, setJsonModalOpen] = React.useState(false);
  const [jsonText, setJsonText] = React.useState('');
  const [importingJson, setImportingJson] = React.useState(false);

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
  const [passwordProtected, setPasswordProtected] = React.useState(false);
  const [examPasswordInput, setExamPasswordInput] = React.useState('');
  const [savingPassword, setSavingPassword] = React.useState(false);
  const [stepMetaDone, setStepMetaDone] = React.useState(false);
  const [stepExamDone, setStepExamDone] = React.useState(false);
  const [stepSectionsDone, setStepSectionsDone] = React.useState(false);
  const [stepQuestionsDone, setStepQuestionsDone] = React.useState(false);

  const [subjects, setSubjects] = React.useState<Array<{ id: string; name: string }>>([]);
  const [classes, setClasses] = React.useState<Array<{ id: string; name: string }>>([]);
  const [sections, setSections] = React.useState<SectionDraft[]>([]);
  const [questions, setQuestions] = React.useState<QuestionDraft[]>([]);

  const textareaRefs = React.useRef<Record<string, HTMLTextAreaElement | null>>({});

  React.useEffect(() => {
    const supabase = createClient();
    const pMeta = Promise.all([
      supabase.from('subjects').select('id, name').order('name'),
      supabase.from('classes').select('id, name').order('name'),
    ]).then(([subRes, clsRes]) => {
      setSubjects(subRes.data ?? []);
      setClasses(clsRes.data ?? []);
      setStepMetaDone(true);
      return [subRes, clsRes] as const;
    });

    const pExam = supabase.from('exams').select('*').eq('id', examId).single().then((exRes) => {
      if (exRes.error) {
        toast({ title: 'Lỗi tải cấu hình đề thi', description: exRes.error.message, variant: 'destructive' });
      }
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
        setPasswordProtected(Boolean(ex.password_protected));
      }
      setStepExamDone(true);
      return exRes;
    });

    const pSec = supabase.from('exam_sections').select('*').eq('exam_id', examId).order('sort_order').then((secRes) => {
      if (secRes.error) {
        toast({ title: 'Lỗi tải phần đề thi', description: secRes.error.message, variant: 'destructive' });
      }
      const loadedSections = (secRes.data ?? []).map((sec) => ({
        id: sec.id,
        title: sec.title ?? '',
        description: sec.description ?? '',
        material_html: sec.material_html ?? '',
        weight: Number(sec.weight ?? 1),
        sort_order: sec.sort_order ?? 0,
      }));
      setSections(loadedSections);
      const initialCollapsed: Record<string, boolean> = {};
      loadedSections.forEach((sec) => {
        initialCollapsed[sec.id] = true;
      });
      setCollapsedSections(initialCollapsed);
      setStepSectionsDone(true);
      return secRes;
    });

    const pQ = supabase.from('questions').select('*, question_options(*)').eq('exam_id', examId).order('sort_order').then((qRes) => {
      if (qRes.error) {
        toast({ title: 'Lỗi tải câu hỏi', description: qRes.error.message, variant: 'destructive' });
      }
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
      setStepQuestionsDone(true);
      return qRes;
    });

    Promise.all([pMeta, pExam, pSec, pQ]).finally(() => {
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

  function insertAtCursor(questionId: string, snippet: string) {
    const el = textareaRefs.current[questionId];
    const q = questions.find((item) => item.id === questionId);
    if (!q) return;
    const current = q.prompt_html;
    if (!el) {
      updateQuestion(questionId, { prompt_html: `${current}${snippet}` });
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const next = `${current.slice(0, start)}${snippet}${current.slice(end)}`;
    updateQuestion(questionId, { prompt_html: next });
  }

  function insertPdfIframe(questionId: string) {
    const url = window.prompt('Nhập URL tệp PDF (link Drive preview hoặc link PDF trực tiếp):', 'https://');
    if (!url || !url.trim() || url.trim() === 'https://') return;
    const cleanUrl = url.trim().replace('/view?usp=sharing', '/preview').replace('/view', '/preview');
    insertAtCursor(
      questionId,
      `\n<iframe src="${cleanUrl}" style="width:100%;height:480px;border:1px solid #cbd5e1;" loading="lazy"></iframe>\n`
    );
  }

  function insertAudioIframe(questionId: string) {
    const url = window.prompt('Nhập URL tệp Audio / MP3 (hoặc link nhúng audio):', 'https://');
    if (!url || !url.trim() || url.trim() === 'https://') return;
    const cleanUrl = url.trim();
    if (cleanUrl.endsWith('.mp3') || cleanUrl.endsWith('.wav') || cleanUrl.endsWith('.ogg')) {
      insertAtCursor(
        questionId,
        `\n<audio controls preload="none" src="${cleanUrl}" style="width:100%;margin:8px 0;"></audio>\n`
      );
    } else {
      insertAtCursor(
        questionId,
        `\n<iframe src="${cleanUrl}" style="width:100%;height:96px;border:1px solid #cbd5e1;" loading="lazy"></iframe>\n`
      );
    }
  }

  function insertHyperlink(questionId: string) {
    const url = window.prompt('Nhập đường dẫn URL:', 'https://');
    if (!url || !url.trim() || url.trim() === 'https://') return;
    const label = window.prompt('Nhập văn bản hiển thị cho liên kết:', 'Mở tài liệu tham khảo') || url.trim();
    insertAtCursor(
      questionId,
      `<a href="${url.trim()}" target="_blank" rel="noopener noreferrer" style="color:#0050EF;text-decoration:underline;font-weight:600;">${label}</a>`
    );
  }

  function insertQrPdfBox(questionId: string) {
    const apiUrl = window.prompt(
      'Nhập URL Google Apps Script Web App nhận bài PDF:',
      'https://script.google.com/macros/s/'
    );
    if (!apiUrl || !apiUrl.trim()) return;
    const desc =
      window.prompt(
        'Hướng dẫn ngắn cho học sinh:',
        'Học sinh chụp rõ nét lời giải tự luận, dùng điện thoại quét mã QR để nhận Mã nộp bài NP-xxxxxx.'
      ) || 'Dùng điện thoại quét mã QR để nộp bài PDF và nhận Mã nộp bài NP-xxxxxx.';
    const cleanApi = apiUrl.trim();
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=${encodeURIComponent(cleanApi)}`;
    insertAtCursor(
      questionId,
      `\nNhập mã nộp bài của bạn (có dạng NP-xxxxxx): [MA_NOP_BAI]\n<div id="epdf-exam-box" data-api="${cleanApi}"><div>Bước 1: Quét mã QR bằng điện thoại để nộp bài PDF</div><div>${desc}</div><img src="${qrSrc}" alt="Mã QR nộp bài tự luận" /></div>\n`
    );
  }

  const QUICK_LATEX_SYMBOLS: Array<{ label: string; tex: string; title: string }> = [
    { label: '≤', tex: '$\le$', title: 'Nhỏ hơn hoặc bằng' },
    { label: '≥', tex: '$\ge$', title: 'Lớn hơn hoặc bằng' },
    { label: '<', tex: '$<$', title: 'Nhỏ hơn' },
    { label: '>', tex: '$>$', title: 'Lớn hơn' },
    { label: '≈', tex: '$\approx$', title: 'Xấp xỉ' },
    { label: '≠', tex: '$\ne$', title: 'Khác' },
    { label: '±', tex: '$\pm$', title: 'Cộng trừ' },
    { label: '∞', tex: '$\infty$', title: 'Vô cực' },
    { label: 'α', tex: '$\alpha$', title: 'Alpha' },
    { label: 'β', tex: '$\beta$', title: 'Beta' },
    { label: 'γ', tex: '$\gamma$', title: 'Gamma' },
    { label: 'Δ', tex: '$\Delta$', title: 'Delta' },
    { label: 'π', tex: '$\pi$', title: 'Pi' },
    { label: 'θ', tex: '$\theta$', title: 'Theta' },
    { label: 'λ', tex: '$\lambda$', title: 'Lambda' },
    { label: '∈', tex: '$\in$', title: 'Thuộc' },
    { label: '∉', tex: '$\notin$', title: 'Không thuộc' },
    { label: '∪', tex: '$\cup$', title: 'Hợp' },
    { label: '∩', tex: '$\cap$', title: 'Giao' },
    { label: '⇒', tex: '$\Rightarrow$', title: 'Suy ra' },
    { label: '⇔', tex: '$\Leftrightarrow$', title: 'Tương đương' },
    { label: '√', tex: '$\sqrt{x}$', title: 'Căn bậc hai' },
    { label: 'a/b', tex: '$\frac{a}{b}$', title: 'Phân số' },
  ];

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
    const ok = await confirmModal({
      title: 'Xóa phần thi',
      content: 'Bạn có chắc chắn muốn xóa phần thi này cùng toàn bộ câu hỏi thuộc phần này?',
      note: 'Thay đổi chỉ được áp dụng lên máy chủ sau khi bạn nhấn nút Lưu.',
      variant: 'danger',
      confirmLabel: 'Xóa phần thi',
      cancelLabel: 'Hủy bỏ',
    });
    if (!ok) return;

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

  async function addQrPdfQuestion(sectionId: string) {
    const apiUrl = window.prompt(
      'Nhập URL Google Apps Script Web App nhận bài PDF (hoặc để trống và sửa sau):',
      'https://script.google.com/macros/s/'
    );
    if (apiUrl === null) return;
    const cleanApi = apiUrl.trim() || 'https://script.google.com/macros/s/';
    const desc =
      window.prompt(
        'Hướng dẫn cho học sinh:',
        'Học sinh chụp rõ nét lời giải tự luận bằng điện thoại, quét mã QR dưới đây để nhận Mã nộp bài NP-xxxxxx.'
      ) || 'Quét mã QR bằng điện thoại để nộp bài PDF và nhận Mã nộp bài NP-xxxxxx.';
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=${encodeURIComponent(cleanApi)}`;
    const promptHtml = `Nhập mã nộp bài của bạn (có dạng NP-xxxxxx): [MA_NOP_BAI]\n<div id="epdf-exam-box" data-api="${cleanApi}"><div>Bước 1: Quét mã QR bằng điện thoại để chụp & nộp bài PDF</div><div>${desc}</div><img src="${qrSrc}" alt="Mã QR nộp bài tự luận" /></div>`;

    const supabase = createClient();
    const { data: q, error } = await supabase
      .from('questions')
      .insert({
        exam_id: examId,
        section_id: sectionId,
        type: 'fill_in_blank',
        prompt_html: promptHtml,
        answer_key: { manual_grading: true, qr_pdf_mode: true },
        points: 1,
        sort_order: questions.length,
      })
      .select('*')
      .single();

    if (error || !q) {
      toast({ title: 'Thêm câu hỏi nộp PDF thất bại', description: error?.message, variant: 'destructive' });
      return;
    }

    const { data: insertedOpt } = await supabase
      .from('question_options')
      .insert({
        question_id: q.id,
        label: 'MA_NOP_BAI',
        content_html: 'Mã nộp bài PDF (NP-xxxxxx)',
        is_correct: true,
        sort_order: 0,
      })
      .select('*')
      .single();

    toast({ title: 'Đã thêm câu hỏi Nộp PDF qua QR (NP-xxxxxx)', variant: 'success' });
    setQuestions((prev) => [
      ...prev,
      {
        id: q.id,
        section_id: sectionId,
        type: 'fill_in_blank',
        prompt_html: promptHtml,
        points: 1,
        partial_credit_enabled: false,
        explanation_html: '',
        answer_key: { manual_grading: true, qr_pdf_mode: true },
        sort_order: q.sort_order,
        options: insertedOpt
          ? [
              {
                id: insertedOpt.id,
                label: insertedOpt.label,
                content_html: insertedOpt.content_html,
                match_target: insertedOpt.match_target ?? '',
                is_correct: true,
                sort_order: insertedOpt.sort_order ?? 0,
              },
            ]
          : [],
      },
    ]);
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

  async function addThptTrueFalseStatements(questionId: string) {
    const q = questions.find((item) => item.id === questionId);
    if (!q) return;
    const supabase = createClient();
    const labels = ['a', 'b', 'c', 'd'];
    const toInsert = labels.map((lbl, idx) => ({
      question_id: questionId,
      label: lbl,
      content_html: `Mệnh đề ${lbl}`,
      match_target: null,
      is_correct: idx % 2 === 0,
      sort_order: idx,
    }));
    const { data, error } = await supabase.from('question_options').insert(toInsert).select('*');
    if (error || !data) {
      toast({ title: 'Không thể tạo các ý Đúng/Sai', description: error?.message, variant: 'destructive' });
      return;
    }
    const opts = data.map((o) => ({
      id: o.id,
      label: o.label,
      content_html: o.content_html,
      match_target: o.match_target ?? '',
      is_correct: Boolean(o.is_correct),
      sort_order: o.sort_order,
    }));
    const statements: Record<string, boolean> = {};
    opts.forEach((o) => { statements[o.id] = o.is_correct; });
    updateQuestion(questionId, {
      points: 1,
      options: opts,
      answer_key: {
        ...q.answer_key,
        statements,
        customScoreMap: { '1': 0.1, '2': 0.25, '3': 0.5, '4': 1.0 },
      },
    });
    toast({ title: 'Đã tạo 4 ý Đúng/Sai theo mẫu THPT Quốc gia', variant: 'success' });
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
    const ok = await confirmModal({
      title: 'Xóa câu hỏi',
      content: 'Bạn có chắc chắn muốn xóa câu hỏi này khỏi đề thi?',
      note: 'Thay đổi chỉ được áp dụng lên máy chủ sau khi bạn nhấn nút Lưu.',
      variant: 'danger',
      confirmLabel: 'Xóa câu hỏi',
      cancelLabel: 'Hủy bỏ',
    });
    if (!ok) return;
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

  function downloadJsonFile(filename: string, data: unknown) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportJson() {
    const payload: ExamJsonPayload = {
      title,
      description,
      duration_minutes: durationMinutes,
      sections: sections.map((sec) => ({
        title: sec.title,
        description: sec.description,
        material_html: sec.material_html,
        questions: questions
          .filter((q) => q.section_id === sec.id)
          .map((q) => {
            const base = {
              type: q.type,
              prompt: q.prompt_html,
              points: q.points,
              explanation: q.explanation_html || undefined,
            };
            if (q.type === 'true_false') {
              const cMap = q.answer_key.customScoreMap as Record<string, number> | undefined;
              if (q.options.length > 0) {
                return {
                  ...base,
                  ...(cMap ? { custom_score_map: cMap } : {}),
                  options: q.options.map((o) => ({ label: o.label, content: o.content_html, is_correct: o.is_correct })),
                };
              }
              return { ...base, correct_value: Boolean(q.answer_key.correctValue) };
            }
            if (q.type === 'numeric') {
              return {
                ...base,
                expected_value: Number(q.answer_key.expectedValue ?? 0),
                tolerance: Number(q.answer_key.tolerance ?? 0),
              };
            }
            if (q.type === 'short_answer') {
              return { ...base, accepted_answers: (q.answer_key.acceptedAnswers as string[]) ?? [] };
            }
            if (q.type === 'fill_in_blank') {
              const blanks: Record<string, string> = {};
              q.options.forEach((o) => {
                if (o.label) blanks[o.label] = o.content_html;
              });
              return { ...base, blanks };
            }
            if (q.type === 'single_choice' || q.type === 'multiple_choice' || q.type === 'matching' || q.type === 'ordering') {
              return {
                ...base,
                options: q.options.map((o) => ({
                  label: o.label,
                  content: o.content_html,
                  is_correct: o.is_correct,
                  match_target: o.match_target || undefined,
                })),
              };
            }
            return base;
          }),
      })),
    };
    downloadJsonFile(`${title.trim() || 'exam'}.json`, payload);
    toast({ title: 'Đã xuất file JSON đề thi', variant: 'success' });
  }

  async function handleImportJson() {
    const check = parseAndValidateExamJson(jsonText);
    if (check.error || !check.data) {
      toast({ title: 'JSON không hợp lệ', description: check.error, variant: 'destructive' });
      return;
    }

    setImportingJson(true);
    try {
      const supabase = createClient();
      const payload = check.data;

      if (payload.title) setTitle(payload.title);
      if (payload.description !== undefined) setDescription(payload.description);
      if (payload.duration_minutes !== undefined) setDurationMinutes(payload.duration_minutes);

      const newSections: SectionDraft[] = [];
      const newQuestions: QuestionDraft[] = [];

      for (let si = 0; si < payload.sections.length; si++) {
        const secIn = payload.sections[si];
        const { data: secRow, error: secErr } = await supabase
          .from('exam_sections')
          .insert({
            exam_id: examId,
            title: secIn.title,
            description: secIn.description ?? '',
            material_html: secIn.material_html ?? '',
            weight: 1,
            sort_order: sections.length + si,
          })
          .select('*')
          .single();

        if (secErr || !secRow) {
          toast({ title: 'Lỗi tạo phần từ JSON', description: secErr?.message, variant: 'destructive' });
          return;
        }

        newSections.push({
          id: secRow.id,
          title: secRow.title,
          description: secRow.description ?? '',
          material_html: secRow.material_html ?? '',
          weight: 1,
          sort_order: secRow.sort_order,
        });

        for (let qi = 0; qi < secIn.questions.length; qi++) {
          const qIn = secIn.questions[qi];
          const defaultPts = qIn.type === 'text' ? 0 : (qIn.points ?? 1);
          let initialKey: Record<string, unknown> = {};
          if (qIn.type === 'true_false') initialKey = { correctValue: Boolean(qIn.correct_value), ...(qIn.custom_score_map ? { customScoreMap: qIn.custom_score_map } : {}) };
          if (qIn.type === 'numeric') {
            initialKey = { expectedValue: qIn.expected_value ?? 0, tolerance: qIn.tolerance ?? 0 };
          }
          if (qIn.type === 'short_answer') {
            initialKey = { acceptedAnswers: qIn.accepted_answers ?? [] };
          }
          if (qIn.type === 'fill_in_blank') {
            initialKey = { blanks: qIn.blanks ?? {} };
          }

          const { data: qRow, error: qErr } = await supabase
            .from('questions')
            .insert({
              exam_id: examId,
              section_id: secRow.id,
              type: qIn.type,
              prompt_html: qIn.prompt,
              points: defaultPts,
              explanation_html: qIn.explanation ?? null,
              answer_key: initialKey,
              sort_order: questions.length + newQuestions.length,
            })
            .select('*')
            .single();

          if (qErr || !qRow) {
            toast({ title: 'Lỗi tạo câu hỏi từ JSON', description: qErr?.message, variant: 'destructive' });
            return;
          }

          let optRowsToInsert: Array<{
            question_id: string;
            label: string;
            content_html: string;
            match_target: string | null;
            is_correct: boolean;
            sort_order: number;
          }> = [];

          if (qIn.type === 'fill_in_blank' && qIn.blanks) {
            optRowsToInsert = Object.entries(qIn.blanks).map(([lbl, ans], idx) => ({
              question_id: qRow.id,
              label: lbl,
              content_html: ans,
              match_target: null,
              is_correct: true,
              sort_order: idx,
            }));
          } else if (Array.isArray(qIn.options) && qIn.options.length > 0) {
            optRowsToInsert = qIn.options.map((o, idx) => ({
              question_id: qRow.id,
              label: o.label ?? String.fromCharCode(65 + idx),
              content_html: o.content,
              match_target: o.match_target ?? null,
              is_correct: Boolean(o.is_correct),
              sort_order: idx,
            }));
          }

          let insertedOpts: OptionDraft[] = [];
          if (optRowsToInsert.length > 0) {
            const { data: optData } = await supabase
              .from('question_options')
              .insert(optRowsToInsert)
              .select('*');
            insertedOpts = ((optData ?? []) as OptionDraft[]).map((o) => ({
              ...o,
              match_target: o.match_target ?? '',
            }));

            let computedKey = { ...initialKey };
            if (qIn.type === 'single_choice') {
              const c = insertedOpts.find((o) => o.is_correct);
              computedKey = { correctOptionId: c?.id ?? null };
            } else if (qIn.type === 'true_false') {
              const stmts: Record<string, boolean> = {};
              insertedOpts.forEach((o) => { stmts[o.id] = Boolean(o.is_correct); });
              computedKey = {
                statements: stmts,
                ...(qIn.custom_score_map ? { customScoreMap: qIn.custom_score_map } : {}),
              };
            } else if (qIn.type === 'multiple_choice') {
              computedKey = { correctOptionIds: insertedOpts.filter((o) => o.is_correct).map((o) => o.id) };
            } else if (qIn.type === 'matching' || qIn.type === 'drag_and_drop') {
              const pairs: Record<string, string> = {};
              insertedOpts.forEach((o) => {
                if (o.match_target) pairs[o.id] = o.match_target;
              });
              computedKey = { pairs };
            } else if (qIn.type === 'ordering') {
              computedKey = { orderedIds: insertedOpts.map((o) => o.id) };
            }
            initialKey = computedKey;
            await supabase.from('questions').update({ answer_key: computedKey }).eq('id', qRow.id);
          }

          newQuestions.push({
            id: qRow.id,
            section_id: secRow.id,
            type: qIn.type,
            prompt_html: qRow.prompt_html,
            points: defaultPts,
            partial_credit_enabled: false,
            explanation_html: qIn.explanation ?? '',
            answer_key: initialKey,
            sort_order: qRow.sort_order,
            options: insertedOpts,
          });
        }
      }

      setSections((prev) => [...prev, ...newSections]);
      setQuestions((prev) => [...prev, ...newQuestions]);
      setJsonModalOpen(false);
      setJsonText('');
      toast({
        title: `Đã nạp thành công ${newSections.length} phần & ${newQuestions.length} câu hỏi từ JSON`,
        variant: 'success',
      });
    } finally {
      setImportingJson(false);
    }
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
        const existingCustomMap = q.answer_key?.customScoreMap as Record<string, number> | undefined;
        if (q.type === 'single_choice') {
          const correct = q.options.find((o) => o.is_correct);
          computedKey = { correctOptionId: correct?.id ?? null };
        } else if (q.type === 'true_false') {
          if (q.options.length > 0) {
            const statements: Record<string, boolean> = {};
            q.options.forEach((o) => {
              statements[o.id] = Boolean(o.is_correct);
            });
            computedKey = {
              statements,
              ...(existingCustomMap ? { customScoreMap: existingCustomMap } : {}),
            };
          } else {
            computedKey = { correctValue: Boolean(q.answer_key.correctValue) };
          }
        } else if (q.type === 'multiple_choice') {
          computedKey = {
            correctOptionIds: q.options.filter((o) => o.is_correct).map((o) => o.id),
            ...(existingCustomMap ? { customScoreMap: existingCustomMap } : {}),
          };
        } else if (q.type === 'matching' || q.type === 'drag_and_drop') {
          const pairs: Record<string, string> = {};
          q.options.forEach((o) => {
            if (o.match_target) pairs[o.id] = o.match_target;
          });
          computedKey = {
            pairs,
            ...(existingCustomMap ? { customScoreMap: existingCustomMap } : {}),
          };
        } else if (q.type === 'ordering') {
          computedKey = {
            orderedIds: q.options.map((o) => o.id),
            ...(existingCustomMap ? { customScoreMap: existingCustomMap } : {}),
          };
        } else if (q.type === 'fill_in_blank') {
          const blanks: Record<string, string> = {};
          q.options.forEach((o) => {
            if (o.label) blanks[o.label] = o.content_html;
          });
          computedKey = {
            blanks,
            ...(existingCustomMap ? { customScoreMap: existingCustomMap } : {}),
          };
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

  async function handleSaveExamPassword() {
    if (!examPasswordInput.trim()) {
      toast({ title: 'Vui lòng nhập mật khẩu bài thi', variant: 'destructive' });
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch(`/api/exams/${examId}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: examPasswordInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Không thể cài mật khẩu', description: data.error, variant: 'destructive' });
        return;
      }
      setPasswordProtected(true);
      setExamPasswordInput('');
      toast({ title: 'Đã cài đặt mật khẩu cho bài thi', variant: 'success' });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleRemoveExamPassword() {
    setSavingPassword(true);
    try {
      const res = await fetch(`/api/exams/${examId}/password`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Không thể gỡ mật khẩu', description: data.error, variant: 'destructive' });
        return;
      }
      setPasswordProtected(false);
      toast({ title: 'Đã gỡ mật khẩu bảo vệ bài thi', variant: 'success' });
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col gap-3">
      <ProgressiveLoadingOverlay
        visible={loading}
        title="Đang tải Trình soạn đề thi..."
        steps={[
          { label: 'Danh sách Môn học & Lớp học', status: stepMetaDone ? 'done' : 'loading' },
          { label: 'Thông tin & Cấu hình bài thi', status: stepExamDone ? 'done' : 'loading' },
          { label: 'Cấu trúc các Phần (Sections)', status: stepSectionsDone ? 'done' : 'loading' },
          { label: 'Hệ thống Câu hỏi & Đáp án', status: stepQuestionsDone ? 'done' : 'loading' },
        ]}
      />
      <div className="rounded-none border bg-card px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs font-mono text-muted-foreground">EXAM BUILDER</span>
          <span className="font-semibold text-base truncate">{title}</span>
          <Badge variant={status === 'published' ? 'success' : 'secondary'}>
            {status === 'published' ? 'Đã xuất bản' : status === 'draft' ? 'Bản nháp' : 'Lưu trữ'}
          </Badge>
          <Badge variant="outline">{totalExamPoints} điểm</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => downloadJsonFile('scholarexam-sample.json', SAMPLE_EXAM_JSON)}
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            JSON mẫu
          </Button>
          <Button size="sm" variant="outline" onClick={handleExportJson} className="gap-1.5">
            <FileJson className="h-3.5 w-3.5" />
            Xuất JSON
          </Button>
          <Button size="sm" variant="outline" onClick={() => setJsonModalOpen(true)} className="gap-1.5">
            <Upload className="h-3.5 w-3.5" />
            Nạp JSON
          </Button>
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
              <div key={sec.id} className="rounded-none border bg-card p-6 space-y-5">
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
                <div className="rounded-none border bg-muted/20 p-4 space-y-2.5">
                  <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Tài liệu đính kèm của {sec.title} (Dual View: HTML + $LaTeX$ / iframe PDF / YouTube)
                  </label>
                  <textarea
                    rows={2}
                    className="w-full rounded-none border bg-background p-2.5 text-sm font-mono"
                    placeholder='Ví dụ: <iframe src="https://www.youtube.com/embed/..." width="100%" height="260"></iframe> hoặc văn bản đọc hiểu...'
                    value={sec.material_html}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((s, i) => (i === sIdx ? { ...s, material_html: e.target.value } : s))
                      )
                    }
                  />
                  <DebouncedMaterialPreview html={sec.material_html} />
                </div>

                <div className="space-y-5">
                  {secQuestions.map((q) => {
                    const globalIdx = questions.findIndex((item) => item.id === q.id);
                    const isQrPdf =
                      isQrPdfQuestionPrompt(q.prompt_html) || Boolean(q.answer_key?.qr_pdf_mode);
                    return (
                      <div
                        key={q.id}
                        onClick={() => setSelectedQuestionId(q.id)}
                        className={`rounded-none border-2 p-5 space-y-4 transition-colors ${
                          selectedQuestionId === q.id
                            ? 'border-[var(--role-primary)] bg-muted/15'
                            : 'bg-muted/10'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-mono font-bold">Câu {globalIdx + 1}</span>
                            <select
                              className="rounded-none border-2 bg-background px-2.5 py-1.5 text-sm font-medium"
                              value={isQrPdf ? 'qr_pdf' : q.type}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === 'qr_pdf') {
                                  const desc = extractQrPdfDescription(q.prompt_html);
                                  const hasBlankOpt = q.options.some((o) => o.label === 'MA_NOP_BAI');
                                  updateQuestion(q.id, {
                                    type: 'fill_in_blank',
                                    prompt_html: buildQrPdfPromptHtml(desc),
                                    answer_key: {
                                      ...(q.answer_key ?? {}),
                                      manual_grading: true,
                                      qr_pdf_mode: true,
                                    },
                                    options: hasBlankOpt
                                      ? q.options
                                      : [
                                          {
                                            id: crypto.randomUUID(),
                                            label: 'MA_NOP_BAI',
                                            content_html: '',
                                            match_target: '',
                                            is_correct: true,
                                            sort_order: 0,
                                          },
                                        ],
                                  });
                                } else {
                                  const nextKey = { ...(q.answer_key ?? {}) };
                                  delete nextKey.qr_pdf_mode;
                                  updateQuestion(q.id, {
                                    type: val as QuestionType,
                                    answer_key: nextKey,
                                  });
                                }
                              }}
                            >
                              <option value="text">Văn bản / Đọc hiểu (Chỉ Text)</option>
                              <option value="single_choice">Single Choice</option>
                              <option value="multiple_choice">Multiple Choice</option>
                              <option value="true_false">True / False</option>
                              <option value="numeric">Numeric</option>
                              <option value="short_answer">Short Answer</option>
                              <option value="fill_in_blank">Fill in the Blank</option>
                              <option value="qr_pdf">Nộp PDF qua QR (NP-xxxxxx)</option>
                              <option value="matching">Matching</option>
                              <option value="ordering">Ordering</option>
                              <option value="essay">Essay</option>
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

                        
                            <div className="flex flex-wrap items-center gap-1.5 rounded-none border bg-background px-2.5 py-1.5">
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
                                className="px-2 py-0.5 text-xs font-mono border border-border hover:bg-muted"
                              >
                                $LaTeX$
                              </button>
                              <span className="h-4 w-px bg-border mx-1" />
                              <button
                                type="button"
                                onClick={() => insertPdfIframe(q.id)}
                                className="px-2 py-0.5 text-xs font-semibold bg-[#008299] text-white hover:opacity-90"
                                title="Chèn iframe xem trước PDF"
                              >
                                + PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => insertAudioIframe(q.id)}
                                className="px-2 py-0.5 text-xs font-semibold bg-[#5133AB] text-white hover:opacity-90"
                                title="Chèn Audio / MP3"
                              >
                                + Audio
                              </button>
                              <button
                                type="button"
                                onClick={() => insertHyperlink(q.id)}
                                className="px-2 py-0.5 text-xs font-semibold bg-[#0050EF] text-white hover:opacity-90"
                                title="Chèn liên kết a href"
                              >
                                + Link
                              </button>
                              <button
                                type="button"
                                onClick={() => insertQrPdfBox(q.id)}
                                className="px-2 py-0.5 text-xs font-semibold bg-[#008A00] text-white hover:opacity-90"
                                title="Chèn hộp nộp bài tự luận PDF qua mã QR"
                              >
                                + QR Nộp PDF
                              </button>
                              <div className="w-full flex flex-wrap items-center gap-1 pt-1.5 mt-1 border-t border-border">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
                                  Ký hiệu nhanh:
                                </span>
                                {QUICK_LATEX_SYMBOLS.map((sym) => (
                                  <button
                                    key={sym.label}
                                    type="button"
                                    onClick={() => insertAtCursor(q.id, sym.tex)}
                                    title={sym.title}
                                    className="px-1.5 py-0.5 text-xs font-mono border border-border bg-card hover:bg-[#008299] hover:text-white hover:border-[#008299]"
                                  >
                                    {sym.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {isQrPdf ? (
                              <div className="border-2 border-[#008299] bg-card p-4 space-y-3 rounded-none">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-xs font-bold uppercase tracking-wider text-[#008299]">
                                    Nộp file PDF qua QR · Giáo viên chỉ cần nhập mô tả
                                  </p>
                                  <span className="text-[11px] bg-[#008299] text-white px-2 py-0.5 font-semibold">
                                    Tự động gắn mã NP-xxxxxx
                                  </span>
                                </div>
                                <div>
                                  <label className="text-xs font-semibold block mb-1">
                                    Mô tả / hướng dẫn cho học sinh:
                                  </label>
                                  <textarea
                                    rows={3}
                                    placeholder="VD: Học sinh chụp rõ nét lời giải tự luận Phần I & Phần II bằng điện thoại rồi quét mã QR để nhận mã nộp bài..."
                                    className="w-full rounded-none border-2 bg-background p-3 text-sm"
                                    value={extractQrPdfDescription(q.prompt_html)}
                                    onChange={(e) =>
                                      updateQuestion(q.id, {
                                        prompt_html: buildQrPdfPromptHtml(e.target.value),
                                      })
                                    }
                                  />
                                </div>
                                <div className="flex flex-wrap items-center gap-4 border-t border-border pt-3 text-xs">
                                  <img
                                    src={EPDF_QR_IMAGE_URL}
                                    alt="Mã QR nộp bài"
                                    className="w-16 h-16 border border-border bg-white shrink-0"
                                  />
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <p className="font-semibold text-foreground">
                                      Liên kết nộp bài PDF được quản lý bởi Quản trị viên (Admin).
                                    </p>
                                    <p className="text-muted-foreground">
                                      Trên màn hình học sinh sẽ tự động hiện mã QR, ô nhập mã <b>NP-xxxxxx</b> và nút kiểm tra bài nộp. Giáo viên chỉ cần nhập phần mô tả ở trên.
                                    </p>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <textarea
                                ref={(el) => {
                                  textareaRefs.current[q.id] = el;
                                }}
                                rows={3}
                                className="w-full rounded-none border-2 bg-background p-3 text-sm font-mono"
                                value={q.prompt_html}
                                onChange={(e) => updateQuestion(q.id, { prompt_html: e.target.value })}
                              />
                            )}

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
                              <div className="space-y-3">
                                {q.options.length === 0 ? (
                                  <div className="flex flex-wrap items-center gap-2">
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
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => addThptTrueFalseStatements(q.id)}
                                      className="ml-2"
                                    >
                                      + Chuyển sang Nhiều ý (THPT Quốc gia a, b, c, d)
                                    </Button>
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {q.options.map((opt, oIdx) => (
                                      <div key={opt.id} className="flex items-center gap-2">
                                        <span className="w-6 text-sm font-bold">{opt.label})</span>
                                        <Input
                                          className="h-9 text-sm flex-1"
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
                                          size="sm"
                                          variant={opt.is_correct ? 'default' : 'outline'}
                                          onClick={() =>
                                            updateQuestion(q.id, {
                                              options: q.options.map((o, idx) =>
                                                idx === oIdx ? { ...o, is_correct: true } : o
                                              ),
                                            })
                                          }
                                        >
                                          Đúng
                                        </Button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant={!opt.is_correct ? 'default' : 'outline'}
                                          onClick={() =>
                                            updateQuestion(q.id, {
                                              options: q.options.map((o, idx) =>
                                                idx === oIdx ? { ...o, is_correct: false } : o
                                              ),
                                            })
                                          }
                                        >
                                          Sai
                                        </Button>
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          onClick={() => deleteOption(q.id, opt.id)}
                                        >
                                          <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                      </div>
                                    ))}
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => addBlankOrOption(q.id, String.fromCharCode(97 + q.options.length))}
                                    >
                                      + Thêm ý Đúng/Sai
                                    </Button>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Cấu hình chấm điểm Custom theo số ý đúng (vd: THPT QG 0.1 / 0.25 / 0.5 / 1.0) */}
                            {['true_false', 'multiple_choice', 'fill_in_blank', 'matching', 'ordering'].includes(q.type) &&
                              q.options.length > 0 && (
                                <div className="rounded-none border bg-background p-3 space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(q.answer_key?.customScoreMap)}
                                        onChange={(e) => {
                                          if (e.target.checked) {
                                            const initMap: Record<string, number> = {};
                                            q.options.forEach((_, i) => {
                                              initMap[String(i + 1)] = Number(((q.points * (i + 1)) / q.options.length).toFixed(2));
                                            });
                                            updateQuestion(q.id, {
                                              answer_key: { ...q.answer_key, customScoreMap: initMap },
                                            });
                                          } else {
                                            const nextKey = { ...q.answer_key };
                                            delete nextKey.customScoreMap;
                                            updateQuestion(q.id, { answer_key: nextKey });
                                          }
                                        }}
                                      />
                                      Chấm điểm Custom theo số ý đúng
                                    </label>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7 text-xs"
                                      onClick={() =>
                                        updateQuestion(q.id, {
                                          points: 1,
                                          answer_key: {
                                            ...q.answer_key,
                                            customScoreMap: { '1': 0.1, '2': 0.25, '3': 0.5, '4': 1.0 },
                                          },
                                        })
                                      }
                                    >
                                      Mẫu THPT QG (0.1 / 0.25 / 0.5 / 1.0)
                                    </Button>
                                  </div>
                                  {Boolean(q.answer_key?.customScoreMap) && (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                                      {q.options.map((_, i) => {
                                        const keyCount = String(i + 1);
                                        const curMap = (q.answer_key.customScoreMap as Record<string, number>) ?? {};
                                        return (
                                          <div key={keyCount} className="flex items-center gap-1.5 text-xs">
                                            <span className="text-muted-foreground shrink-0">Đúng {keyCount}:</span>
                                            <Input
                                              type="number"
                                              step="0.05"
                                              min={0}
                                              className="h-8 text-xs"
                                              value={String(curMap[keyCount] ?? 0)}
                                              onChange={(e) =>
                                                updateQuestion(q.id, {
                                                  answer_key: {
                                                    ...q.answer_key,
                                                    customScoreMap: {
                                                      ...curMap,
                                                      [keyCount]: Number(e.target.value),
                                                    },
                                                  },
                                                })
                                              }
                                            />
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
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
                        <div className="rounded-none border bg-background p-4 space-y-2.5">
                          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                            Xem trước trực tiếp (Câu {globalIdx + 1})
                          </p>
                          <MathContent html={q.prompt_html} />

                          {(q.type === 'single_choice' || q.type === 'multiple_choice') && (
                            <div className="grid gap-1.5 sm:grid-cols-2">
                              {q.options.map((o) => (
                                <div
                                  key={o.id}
                                  className={`rounded-none border px-3 py-2 text-sm flex gap-2 ${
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

                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => addQuestion(sec.id)} className="gap-1">
                    <Plus className="h-4 w-4" /> Thêm câu hỏi vào {sec.title}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => addQrPdfQuestion(sec.id)}
                    className="gap-1 bg-[#008A00] hover:bg-[#006E00] text-white"
                  >
                    <Plus className="h-4 w-4" /> Câu hỏi nộp PDF (QR + NP-xxxxxx)
                  </Button>
                </div>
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
        <aside className="lg:col-span-4 overflow-y-auto rounded-none border bg-card p-6 space-y-4">
          <h2 className="text-base font-semibold border-b pb-2">Thiết lập Đề thi</h2>

          <div>
            <label className="text-sm font-medium">Tên đề thi</label>
            <Input value={title} onChange={(e) => { setDirty(true); setTitle(e.target.value); }} />
          </div>

          <div>
            <label className="text-sm font-medium">Mô tả / Hướng dẫn</label>
            <textarea
              rows={2}
              className="w-full rounded-none border bg-background p-2.5 text-sm"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-sm font-medium">Môn học</label>
              <select
                className="w-full rounded-none border bg-background px-2.5 py-2 text-sm"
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
                className="w-full rounded-none border bg-background px-2.5 py-2 text-sm"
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
              <label className="text-sm font-medium">Số lần làm bài (0 = vô hạn)</label>
              <Input
                type="number"
                min={0}
                value={String(maxAttempts)}
                onChange={(e) => {
                  setDirty(true);
                  setMaxAttempts(Math.max(0, Number(e.target.value)));
                }}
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
              className="w-full rounded-none border bg-background px-2.5 py-2 text-sm"
              value={scoringMethod}
              onChange={(e) => setScoringMethod(e.target.value as ScoringMethod)}
            >
              <option value="per_question">Theo từng câu</option>
              <option value="partial_credit">Điểm thành phần (Partial Credit)</option>
              <option value="winner_takes_all">Đúng toàn bộ mới có điểm</option>
              <option value="weighted_sections">Theo trọng số phần</option>
              <option value="custom">Chấm điểm Custom (theo từng câu)</option>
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

          <div className="rounded-none border bg-muted/30 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5">
                {passwordProtected ? (
                  <Lock className="h-3.5 w-3.5 text-amber-600" />
                ) : (
                  <Unlock className="h-3.5 w-3.5 text-muted-foreground" />
                )}
                Mật khẩu bài thi
              </span>
              <Badge variant={passwordProtected ? 'warning' : 'secondary'}>
                {passwordProtected ? 'Đang khóa' : 'Không khóa'}
              </Badge>
            </div>
            <Input
              type="password"
              placeholder={passwordProtected ? 'Nhập mật khẩu mới để đổi...' : 'Nhập mật khẩu bảo vệ...'}
              value={examPasswordInput}
              onChange={(e) => setExamPasswordInput(e.target.value)}
            />
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="flex-1"
                disabled={savingPassword || !examPasswordInput.trim()}
                onClick={handleSaveExamPassword}
              >
                {passwordProtected ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}
              </Button>
              {passwordProtected && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={savingPassword}
                  onClick={handleRemoveExamPassword}
                >
                  Gỡ
                </Button>
              )}
            </div>
          </div>

          <Button onClick={() => saveAll()} disabled={saving} className="w-full">
            {saving ? 'Đang lưu...' : 'Lưu thiết lập đề thi'}
          </Button>
        </aside>
      </div>
      {jsonModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-card border rounded-none max-w-2xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-bold">Nạp câu hỏi từ JSON</h2>
              <button onClick={() => setJsonModalOpen(false)} className="text-sm text-muted-foreground hover:text-foreground">
                Đóng
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  f.text().then((txt) => setJsonText(txt));
                }}
                className="text-sm"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setJsonText(JSON.stringify(SAMPLE_EXAM_JSON, null, 2))}
              >
                Điền JSON mẫu
              </Button>
            </div>
            <textarea
              rows={12}
              className="w-full rounded-none border bg-background p-3 text-xs font-mono"
              placeholder='Dán nội dung JSON theo cấu trúc { "sections": [...] }...'
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setJsonModalOpen(false)}>
                Hủy
              </Button>
              <Button onClick={handleImportJson} disabled={importingJson || !jsonText.trim()}>
                {importingJson ? 'Đang nạp vào đề thi...' : 'Xác nhận Nạp JSON'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}