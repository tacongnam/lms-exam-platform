-- 0007_section_material.sql
-- Bổ sung cột material_html cho exam_sections (tài liệu HTML + LaTeX / iframe PDF / YouTube cho Dual View)

ALTER TABLE public.exam_sections ADD COLUMN IF NOT EXISTS material_html TEXT;
NOTIFY pgrst, 'reload schema';
