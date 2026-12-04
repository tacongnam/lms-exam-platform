-- 0010_streak_freeze_and_highschool_goals.sql
-- Bổ sung Streak Freeze kiểu Duolingo và thông tin Trường THPT / Lớp vào personal_goals

ALTER TABLE personal_goals
  ADD COLUMN IF NOT EXISTS high_school_name TEXT,
  ADD COLUMN IF NOT EXISTS high_school_class TEXT,
  ADD COLUMN IF NOT EXISTS streak_freezes_available INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS streak_frozen_dates TEXT[] NOT NULL DEFAULT '{}';

NOTIFY pgrst, 'reload schema';
