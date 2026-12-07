-- Allow max_attempts = 0 to represent unlimited attempts
ALTER TABLE public.exams DROP CONSTRAINT IF EXISTS exams_max_attempts_check;
ALTER TABLE public.exams ADD CONSTRAINT exams_max_attempts_check CHECK (max_attempts >= 0);
