-- 0011_advanced_student_teacher_features.sql
-- Mở rộng ScholarExam: Sổ lỗi sai & Spaced Repetition, Focus Mode, Learning Quests & XP,
-- Ghi chú riêng giáo viên, Kế hoạch hỗ trợ (Intervention Plan), Hỏi đáp Giáo viên & Lịch giảng dạy.

-- 1. MISTAKE NOTEBOOK & SPACED REPETITION
CREATE TABLE IF NOT EXISTS mistake_notebook (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  submission_id UUID REFERENCES submissions(id) ON DELETE SET NULL,
  subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
  topic TEXT,
  student_answer JSONB NOT NULL DEFAULT '{}'::jsonb,
  personal_note TEXT DEFAULT '',
  is_understood BOOLEAN NOT NULL DEFAULT FALSE,
  ease_factor NUMERIC(4,2) NOT NULL DEFAULT 2.50,
  interval_days INTEGER NOT NULL DEFAULT 1,
  repetitions INTEGER NOT NULL DEFAULT 0,
  next_review_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, question_id)
);

-- 2. FOCUS MODE SESSIONS
CREATE TABLE IF NOT EXISTS study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  break_minutes INTEGER NOT NULL DEFAULT 5 CHECK (break_minutes >= 0),
  mode TEXT NOT NULL DEFAULT 'focus' CHECK (mode IN ('focus', 'break')),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. LEARNING QUESTS & SERVER-VALIDATED XP TRANSACTIONS
CREATE TABLE IF NOT EXISTS learning_quests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('daily', 'weekly', 'subject', 'teacher')),
  condition_type TEXT NOT NULL CHECK (condition_type IN ('complete_exams', 'complete_tasks', 'review_mistakes', 'focus_minutes')),
  target_count INTEGER NOT NULL DEFAULT 1 CHECK (target_count > 0),
  reward_xp INTEGER NOT NULL DEFAULT 20 CHECK (reward_xp > 0 AND reward_xp <= 500),
  subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deadline_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_quest_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_id UUID NOT NULL REFERENCES learning_quests(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'in_progress', 'completed', 'expired')),
  current_progress INTEGER NOT NULL DEFAULT 0,
  claimed_at TIMESTAMPTZ,
  UNIQUE (quest_id, student_id)
);

CREATE TABLE IF NOT EXISTS xp_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  source_type TEXT NOT NULL CHECK (source_type IN ('quest', 'exam', 'mistake_review', 'focus_session', 'achievement')),
  source_id UUID NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, source_type, source_id)
);

-- 4. TEACHER PRIVATE NOTES & INTERVENTION PLANS
CREATE TABLE IF NOT EXISTS teacher_private_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_intervention_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
  topic TEXT NOT NULL,
  difficulty_description TEXT,
  learning_objective TEXT NOT NULL,
  assigned_activities TEXT,
  target_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'in_progress', 'completed', 'dismissed')),
  teacher_private_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. ASK TEACHER Q&A
CREATE TABLE IF NOT EXISTS teacher_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  teacher_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teacher_question_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES teacher_questions(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. TEACHING PLANNER SCHEDULES
CREATE TABLE IF NOT EXISTS teaching_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  schedule_type TEXT NOT NULL CHECK (schedule_type IN ('lesson', 'consultation', 'prep', 'activity')),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_mistake_notebook_student_review ON mistake_notebook(student_id, next_review_at);
CREATE INDEX IF NOT EXISTS idx_study_sessions_student ON study_sessions(student_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_xp_transactions_student ON xp_transactions(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_teacher_questions_student ON teacher_questions(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_teaching_schedules_teacher ON teaching_schedules(teacher_id, starts_at);

-- ENABLE RLS
ALTER TABLE mistake_notebook ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_quests ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_quest_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_private_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_intervention_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_question_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE teaching_schedules ENABLE ROW LEVEL SECURITY;

-- RLS POLICIES
CREATE POLICY "mistake_notebook_own" ON mistake_notebook
  FOR ALL USING (student_id = auth.uid());

CREATE POLICY "study_sessions_own" ON study_sessions
  FOR ALL USING (student_id = auth.uid());

CREATE POLICY "learning_quests_read" ON learning_quests
  FOR SELECT USING (
    public.is_teacher_or_above()
    OR (is_active = TRUE AND (class_id IS NULL OR public.is_in_class(class_id)))
  );

CREATE POLICY "learning_quests_manage_staff" ON learning_quests
  FOR ALL USING (public.is_teacher_or_above());

-- Students can only READ quest progress & XP transactions (server writes them via service_role)
CREATE POLICY "student_quest_progress_read_own" ON student_quest_progress
  FOR SELECT USING (student_id = auth.uid() OR public.is_teacher_or_above());

CREATE POLICY "xp_transactions_read_own" ON xp_transactions
  FOR SELECT USING (student_id = auth.uid() OR public.is_teacher_or_above());

-- Private teacher notes: ONLY the authoring teacher can view/edit
CREATE POLICY "teacher_private_notes_author_only" ON teacher_private_notes
  FOR ALL USING (teacher_id = auth.uid());

CREATE POLICY "intervention_plans_staff" ON student_intervention_plans
  FOR ALL USING (public.is_teacher_or_above());

CREATE POLICY "intervention_plans_student_read" ON student_intervention_plans
  FOR SELECT USING (student_id = auth.uid());

CREATE POLICY "teacher_questions_access" ON teacher_questions
  FOR ALL USING (student_id = auth.uid() OR public.is_teacher_or_above());

CREATE POLICY "teacher_question_replies_access" ON teacher_question_replies
  FOR ALL USING (
    public.is_teacher_or_above()
    OR EXISTS (
      SELECT 1 FROM teacher_questions q WHERE q.id = question_id AND q.student_id = auth.uid()
    )
  );

CREATE POLICY "teaching_schedules_staff" ON teaching_schedules
  FOR ALL USING (teacher_id = auth.uid() OR public.is_admin_or_super());

-- Seed default daily/weekly quests (idempotent)
INSERT INTO learning_quests (id, title, description, category, condition_type, target_count, reward_xp)
VALUES
  ('11111111-1111-1111-1111-111111111101', 'Hoàn thành 1 bài thi', 'Nộp thành công ít nhất 1 bài kiểm tra hoặc luyện tập.', 'daily', 'complete_exams', 1, 40),
  ('11111111-1111-1111-1111-111111111102', 'Hoàn thành 3 nhiệm vụ học tập', 'Đánh dấu hoàn thành 3 nhiệm vụ trong Kế hoạch học tập.', 'weekly', 'complete_tasks', 3, 50),
  ('11111111-1111-1111-1111-111111111103', 'Ôn tập 3 câu trong Sổ lỗi sai', 'Xem lại và đánh giá mức độ nhớ cho 3 câu hỏi sai.', 'daily', 'review_mistakes', 3, 35),
  ('11111111-1111-1111-1111-111111111104', 'Tập trung 25 phút (Focus Mode)', 'Hoàn thành ít nhất 25 phút học tập không xao nhãng.', 'daily', 'focus_minutes', 25, 30)
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
