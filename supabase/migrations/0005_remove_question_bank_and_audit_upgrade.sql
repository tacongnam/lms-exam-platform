-- 0005_remove_question_bank_and_audit_upgrade.sql
-- Phase 2: Loại bỏ Question Bank an toàn (không làm mất dữ liệu câu hỏi trong đề thi)
-- Đồng thời nâng cấp Exam Builder (sections, shuffle_options, show_results) & Audit Logs (before/after)

-- 1. Bảo toàn bảng questions: gỡ khóa ngoại bank_question_id trước khi xóa question_bank
ALTER TABLE public.questions DROP CONSTRAINT IF EXISTS questions_bank_question_id_fkey;
ALTER TABLE public.questions DROP COLUMN IF EXISTS bank_question_id;

-- 2. Xóa trigger, policy và bảng chỉ phục vụ Question Bank (không dùng DROP CASCADE tùy tiện)
DROP TRIGGER IF EXISTS trg_question_bank_updated ON public.question_bank;
DROP POLICY IF EXISTS "question_bank_teacher" ON public.question_bank;
DROP POLICY IF EXISTS "question_bank_teacher_only" ON public.question_bank;
DROP TABLE IF EXISTS public.question_bank;

-- 3. Nâng cấp exams & exam_sections cho Exam Builder hai cột
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS shuffle_options BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS show_results_immediately BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS total_points NUMERIC(7,2) NOT NULL DEFAULT 0;
ALTER TABLE public.exam_sections ADD COLUMN IF NOT EXISTS description TEXT;

-- 4. Nâng cấp audit_logs để hỗ trợ xem chi tiết before/after & trạng thái
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS actor_role TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed'));
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS before_data JSONB;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS after_data JSONB;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS error_message TEXT;

-- 5. Sửa triệt để RPC get_student_exam_questions để Student luôn load được câu hỏi thật (không lộ đáp án)
CREATE OR REPLACE FUNCTION public.get_student_exam_questions(p_exam_id UUID)
RETURNS TABLE (
  id UUID,
  section_id UUID,
  type question_type,
  prompt_html TEXT,
  media_urls JSONB,
  points NUMERIC,
  sort_order INTEGER,
  options JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_exam public.exams%ROWTYPE;
BEGIN
  SELECT * INTO v_exam FROM public.exams WHERE id = p_exam_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy đề thi';
  END IF;

  IF NOT public.is_teacher_or_above() THEN
    IF v_exam.status <> 'published' THEN
      RAISE EXCEPTION 'Đề thi chưa được xuất bản';
    END IF;
    IF NOT public.is_in_class(v_exam.class_id) THEN
      RAISE EXCEPTION 'Bạn chưa thuộc lớp của đề thi này';
    END IF;
    IF NOW() < v_exam.open_at THEN
      RAISE EXCEPTION 'Đề thi chưa đến giờ mở';
    END IF;
  END IF;

  RETURN QUERY
  SELECT
    q.id,
    q.section_id,
    q.type,
    q.prompt_html,
    q.media_urls,
    q.points,
    q.sort_order,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', qo.id,
            'label', qo.label,
            'content_html', qo.content_html,
            'match_target', qo.match_target,
            'sort_order', qo.sort_order
          ) ORDER BY qo.sort_order
        )
        FROM public.question_options qo
        WHERE qo.question_id = q.id
      ),
      '[]'::jsonb
    ) AS options
  FROM public.questions q
  WHERE q.exam_id = p_exam_id
  ORDER BY q.sort_order;
END;
$$;
