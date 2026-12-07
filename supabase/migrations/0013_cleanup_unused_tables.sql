-- 0013_cleanup_unused_tables.sql
-- Dọn dẹp các bảng thừa và khóa ngoại không còn sử dụng trong Supabase
-- Giữ lại: profiles, user_roles, user_preferences, subjects, classes, class_members,
-- teacher_subjects, exams, exam_passwords, exam_sections, questions, question_options,
-- exam_attempts, submissions, attempt_answers, grading_rubrics, grading_results,
-- exam_events, study_events, personal_goals, study_plans, study_tasks,
-- announcements, notifications, uploaded_files, audit_logs.

ALTER TABLE questions DROP COLUMN IF EXISTS bank_question_id;

DROP TABLE IF EXISTS student_intervention_plans CASCADE;    
DROP TABLE IF EXISTS teacher_private_notes CASCADE;
DROP TABLE IF EXISTS teaching_schedules CASCADE;
DROP TABLE IF EXISTS student_quest_progress CASCADE;
DROP TABLE IF EXISTS xp_transactions CASCADE;
DROP TABLE IF EXISTS learning_quests CASCADE;
DROP TABLE IF EXISTS study_sessions CASCADE;
DROP TABLE IF EXISTS mistake_notebook CASCADE;
DROP TABLE IF EXISTS question_bank CASCADE;

NOTIFY pgrst, 'reload schema';
