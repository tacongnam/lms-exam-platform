-- 0006_ensure_exam_columns_and_reload.sql
-- Đảm bảo các cột mới của exams & exam_sections tồn tại và làm mới schema cache của PostgREST

ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS shuffle_options BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS show_results_immediately BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS total_points NUMERIC(7,2) NOT NULL DEFAULT 0;
ALTER TABLE public.exam_sections ADD COLUMN IF NOT EXISTS description TEXT;

-- Làm mới schema cache của Supabase PostgREST ngay lập tức
NOTIFY pgrst, 'reload schema';
