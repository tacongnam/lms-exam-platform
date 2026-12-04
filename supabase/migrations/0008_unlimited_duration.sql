-- 0008_unlimited_duration.sql
-- Cho phép đặt thời lượng làm bài bằng 0 (không giới hạn thời gian)

ALTER TABLE exams DROP CONSTRAINT IF EXISTS exams_duration_minutes_check;
ALTER TABLE exams ADD CONSTRAINT exams_duration_minutes_check CHECK (duration_minutes >= 0);

NOTIFY pgrst, 'reload schema';
