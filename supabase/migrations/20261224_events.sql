-- Additive migration: Multi-exam Events management
-- Progress calculation is computed locally on the client from existing exam_attempts & grading_results.

CREATE TABLE IF NOT EXISTS public.lms_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  accent_color TEXT NOT NULL DEFAULT '#008299',
  start_at DATE,
  end_at DATE,
  target_score_pct INTEGER NOT NULL DEFAULT 80 CHECK (target_score_pct >= 0 AND target_score_pct <= 100),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lms_event_exams (
  event_id UUID NOT NULL REFERENCES public.lms_events(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (event_id, exam_id)
);

CREATE INDEX IF NOT EXISTS idx_lms_events_created_at ON public.lms_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lms_event_exams_event_id ON public.lms_event_exams(event_id);

ALTER TABLE public.lms_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_event_exams ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read events
DROP POLICY IF EXISTS "lms_events_select_auth" ON public.lms_events;
CREATE POLICY "lms_events_select_auth"
  ON public.lms_events FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "lms_event_exams_select_auth" ON public.lms_event_exams;
CREATE POLICY "lms_event_exams_select_auth"
  ON public.lms_event_exams FOR SELECT
  TO authenticated
  USING (true);

-- Only teachers and admins (via existing public.is_teacher_or_above() helper reading public.user_roles)
DROP POLICY IF EXISTS "lms_events_write_staff" ON public.lms_events;
CREATE POLICY "lms_events_write_staff"
  ON public.lms_events FOR ALL
  TO authenticated
  USING (public.is_teacher_or_above())
  WITH CHECK (public.is_teacher_or_above());

DROP POLICY IF EXISTS "lms_event_exams_write_staff" ON public.lms_event_exams;
CREATE POLICY "lms_event_exams_write_staff"
  ON public.lms_event_exams FOR ALL
  TO authenticated
  USING (public.is_teacher_or_above())
  WITH CHECK (public.is_teacher_or_above());
