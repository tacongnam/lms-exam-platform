-- 0002_rls_and_storage.sql
-- Row Level Security (RLS), Answer-Key Protection, and Private Storage Policies

-- ============================================================================
-- ROLE HELPER FUNCTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.has_role(p_role app_role)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = p_role
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_admin_or_super()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role IN ('super_admin', 'admin')
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_teacher_or_above()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role IN ('super_admin', 'admin', 'teacher')
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_in_class(p_class_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.class_members
    WHERE class_id = p_class_id AND user_id = auth.uid()
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ============================================================================
-- ENABLE RLS ON ALL TABLES
-- ============================================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_passwords ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE grading_rubrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE grading_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE personal_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE uploaded_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- PROFILES & ROLES
-- ============================================================================
CREATE POLICY "profiles_select_self_or_staff" ON profiles
  FOR SELECT USING (id = auth.uid() OR public.is_teacher_or_above());

CREATE POLICY "profiles_update_self_or_admin" ON profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin_or_super());

CREATE POLICY "user_roles_select_self_or_admin" ON user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin_or_super());

CREATE POLICY "user_roles_manage_super_admin" ON user_roles
  FOR ALL USING (public.has_role('super_admin'));

CREATE POLICY "user_roles_manage_admin_non_super" ON user_roles
  FOR ALL USING (public.has_role('admin') AND role <> 'super_admin');

CREATE POLICY "user_preferences_self" ON user_preferences
  FOR ALL USING (user_id = auth.uid());

-- ============================================================================
-- CLASSES & SUBJECTS
-- ============================================================================
CREATE POLICY "subjects_read_authenticated" ON subjects
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "subjects_manage_admin" ON subjects
  FOR ALL USING (public.is_admin_or_super());

CREATE POLICY "classes_read_member_or_staff" ON classes
  FOR SELECT USING (public.is_in_class(id) OR public.is_teacher_or_above());

CREATE POLICY "classes_manage_admin" ON classes
  FOR ALL USING (public.is_admin_or_super());

CREATE POLICY "class_members_read" ON class_members
  FOR SELECT USING (user_id = auth.uid() OR public.is_teacher_or_above());

CREATE POLICY "class_members_manage_admin" ON class_members
  FOR ALL USING (public.is_admin_or_super());

CREATE POLICY "teacher_subjects_read" ON teacher_subjects
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "teacher_subjects_manage_admin" ON teacher_subjects
  FOR ALL USING (public.is_admin_or_super());

-- ============================================================================
-- EXAMINATIONS & ANSWER-KEY PROTECTION
-- ============================================================================
CREATE POLICY "question_bank_teacher_only" ON question_bank
  FOR ALL USING (public.is_teacher_or_above());

CREATE POLICY "exams_select_published_enrolled" ON exams
  FOR SELECT USING (
    public.is_teacher_or_above()
    OR (status = 'published' AND (published_at IS NULL OR published_at <= NOW()) AND public.is_in_class(class_id))
  );

CREATE POLICY "exams_manage_teacher_admin" ON exams
  FOR ALL USING (public.is_teacher_or_above());

-- Never expose exam_passwords to students
CREATE POLICY "exam_passwords_staff_only" ON exam_passwords
  FOR ALL USING (public.is_teacher_or_above());

CREATE POLICY "exam_sections_read" ON exam_sections
  FOR SELECT USING (
    public.is_teacher_or_above()
    OR EXISTS (SELECT 1 FROM exams e WHERE e.id = exam_id AND e.status = 'published' AND public.is_in_class(e.class_id))
  );

CREATE POLICY "exam_sections_manage" ON exam_sections
  FOR ALL USING (public.is_teacher_or_above());

-- CRITICAL: Direct SELECT on questions/question_options is restricted to teachers/admins
-- Students MUST fetch sanitized questions via RPC get_student_exam_questions() which strips answer_key & is_correct
CREATE POLICY "questions_staff_all" ON questions
  FOR ALL USING (public.is_teacher_or_above());

CREATE POLICY "question_options_staff_all" ON question_options
  FOR ALL USING (public.is_teacher_or_above());

CREATE OR REPLACE FUNCTION public.get_student_exam_questions(p_exam_id UUID)
RETURNS TABLE (
  id UUID,
  section_id UUID,
  type question_type,
  prompt_html TEXT,
  prompt_latex TEXT,
  media_urls JSONB,
  points NUMERIC,
  sort_order INTEGER,
  options JSONB
) AS $$
DECLARE
  v_exam exams%ROWTYPE;
BEGIN
  SELECT * INTO v_exam FROM public.exams WHERE id = p_exam_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam not found';
  END IF;

  IF NOT public.is_teacher_or_above() THEN
    IF v_exam.status <> 'published' OR NOT public.is_in_class(v_exam.class_id) THEN
      RAISE EXCEPTION 'Unauthorized access to exam questions';
    END IF;
    IF NOW() < v_exam.open_at THEN
      RAISE EXCEPTION 'Exam has not opened yet';
    END IF;
  END IF;

  RETURN QUERY
  SELECT
    q.id,
    q.section_id,
    q.type,
    q.prompt_html,
    q.prompt_latex,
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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- ATTEMPTS, SUBMISSIONS & GRADING
-- ============================================================================
CREATE POLICY "attempts_select_own_or_staff" ON exam_attempts
  FOR SELECT USING (student_id = auth.uid() OR public.is_teacher_or_above());

CREATE POLICY "attempts_insert_own" ON exam_attempts
  FOR INSERT WITH CHECK (student_id = auth.uid());

CREATE POLICY "attempts_update_staff_only" ON exam_attempts
  FOR UPDATE USING (public.is_teacher_or_above());

CREATE POLICY "submissions_select_own_or_staff" ON submissions
  FOR SELECT USING (student_id = auth.uid() OR public.is_teacher_or_above());

CREATE POLICY "submissions_insert_own" ON submissions
  FOR INSERT WITH CHECK (student_id = auth.uid());

CREATE POLICY "attempt_answers_select_own_or_staff" ON attempt_answers
  FOR SELECT USING (
    public.is_teacher_or_above()
    OR EXISTS (SELECT 1 FROM exam_attempts a WHERE a.id = attempt_id AND a.student_id = auth.uid())
  );

CREATE POLICY "attempt_answers_manage_staff" ON attempt_answers
  FOR ALL USING (public.is_teacher_or_above());

CREATE POLICY "grading_rubrics_read" ON grading_rubrics
  FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "grading_rubrics_manage_staff" ON grading_rubrics
  FOR ALL USING (public.is_teacher_or_above());

CREATE POLICY "grading_results_select_own_or_staff" ON grading_results
  FOR SELECT USING (
    public.is_teacher_or_above()
    OR EXISTS (SELECT 1 FROM exam_attempts a WHERE a.id = attempt_id AND a.student_id = auth.uid())
  );

CREATE POLICY "grading_results_manage_staff" ON grading_results
  FOR ALL USING (public.is_teacher_or_above());

CREATE POLICY "exam_events_select_own_or_staff" ON exam_events
  FOR SELECT USING (
    public.is_teacher_or_above()
    OR EXISTS (SELECT 1 FROM exam_attempts a WHERE a.id = attempt_id AND a.student_id = auth.uid())
  );

CREATE POLICY "exam_events_insert_own" ON exam_events
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM exam_attempts a WHERE a.id = attempt_id AND a.student_id = auth.uid())
  );

-- ============================================================================
-- LEARNING, NOTES, ANNOUNCEMENTS, NOTIFICATIONS, AUDIT
-- ============================================================================
CREATE POLICY "study_events_own_or_class" ON study_events
  FOR ALL USING (user_id = auth.uid() OR (class_id IS NOT NULL AND public.is_in_class(class_id)) OR public.is_teacher_or_above());

CREATE POLICY "personal_goals_own" ON personal_goals
  FOR ALL USING (student_id = auth.uid());

CREATE POLICY "study_plans_own" ON study_plans
  FOR ALL USING (student_id = auth.uid());

CREATE POLICY "study_tasks_own" ON study_tasks
  FOR ALL USING (student_id = auth.uid());

CREATE POLICY "announcements_read" ON announcements
  FOR SELECT USING (class_id IS NULL OR public.is_in_class(class_id) OR public.is_teacher_or_above());

CREATE POLICY "announcements_manage_staff" ON announcements
  FOR ALL USING (public.is_teacher_or_above());

CREATE POLICY "notifications_own" ON notifications
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "uploaded_files_own_or_staff" ON uploaded_files
  FOR SELECT USING (owner_id = auth.uid() OR public.is_teacher_or_above());

CREATE POLICY "uploaded_files_insert_own" ON uploaded_files
  FOR INSERT WITH CHECK (owner_id = auth.uid());

CREATE POLICY "audit_logs_admin_only" ON audit_logs
  FOR SELECT USING (public.is_admin_or_super());

-- ============================================================================
-- SUPABASE STORAGE PRIVATE BUCKETS & POLICIES
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('exam-documents', 'exam-documents', FALSE, 10485760, ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp']),
  ('learning-materials', 'learning-materials', FALSE, 15728640, ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'audio/mpeg', 'video/mp4']),
  ('student-submissions', 'student-submissions', FALSE, 10485760, ARRAY['application/pdf', 'image/png', 'image/jpeg', 'application/zip', 'text/plain'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "storage_exam_docs_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'exam-documents' AND auth.uid() IS NOT NULL);

CREATE POLICY "storage_exam_docs_write_staff" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'exam-documents' AND public.is_teacher_or_above());

CREATE POLICY "storage_student_submissions_own" ON storage.objects
  FOR ALL USING (
    bucket_id = 'student-submissions'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_teacher_or_above())
  );
