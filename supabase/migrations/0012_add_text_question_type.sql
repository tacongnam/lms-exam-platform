-- 0012_add_text_question_type.sql
-- Thêm dạng câu hỏi 'text' (chỉ chứa văn bản / đọc hiểu, không tính điểm)

ALTER TYPE question_type ADD VALUE IF NOT EXISTS 'text';

NOTIFY pgrst, 'reload schema';
