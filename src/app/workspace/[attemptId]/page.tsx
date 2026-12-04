import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { ExamWorkspaceClient } from '@/components/exam-workspace/ExamWorkspaceClient';
import type { ExamQuestion, QuestionOption } from '@/types/exam';

export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const admin = createAdminSupabaseClient();

  const { data: attempt } = await admin
    .from('exam_attempts')
    .select('*, exams(*)')
    .eq('id', attemptId)
    .single();

  if (!attempt || attempt.student_id !== user.id) {
    redirect('/exams');
  }

  if (attempt.status !== 'in_progress') {
    redirect('/submissions');
  }

  const exam = attempt.exams;
  if (!exam || exam.status !== 'published' || new Date() < new Date(exam.open_at)) {
    redirect('/exams');
  }

  const [{ data: rawSections }, { data: rawQuestions }] = await Promise.all([
    admin
      .from('exam_sections')
      .select('id, title, description, material_html, sort_order')
      .eq('exam_id', attempt.exam_id)
      .order('sort_order', { ascending: true }),
    admin
      .from('questions')
      .select(
        'id, section_id, type, prompt_html, media_urls, points, sort_order, question_options(id, label, content_html, match_target, sort_order)'
      )
      .eq('exam_id', attempt.exam_id)
      .order('sort_order', { ascending: true }),
  ]);

  const orderMap = new Map<string, number>(
    ((attempt.question_order as string[]) ?? []).map((id, index) => [id, index])
  );

  const questions: ExamQuestion[] = (rawQuestions ?? [])
    .map((q) => ({
      id: q.id,
      section_id: q.section_id,
      type: q.type,
      prompt_html: q.prompt_html,
      media_urls: q.media_urls ?? [],
      points: Number(q.points),
      sort_order: q.sort_order,
      options: ((q.question_options as QuestionOption[]) ?? []).sort(
        (a, b) => a.sort_order - b.sort_order
      ),
    }))
    .sort((a, b) => (orderMap.get(a.id) ?? a.sort_order) - (orderMap.get(b.id) ?? b.sort_order));

  let pdfSignedUrl: string | null = null;
  if (exam.pdf_storage_path) {
    const { data: signed } = await admin.storage
      .from('exam-documents')
      .createSignedUrl(exam.pdf_storage_path, 60 * 60 * 3);
    pdfSignedUrl = signed?.signedUrl ?? null;
  }

  const { data: prefs } = await admin
    .from('user_preferences')
    .select('break_reminder_minutes')
    .eq('user_id', user.id)
    .maybeSingle();

  return (
    <ExamWorkspaceClient
      userId={user.id}
      examId={attempt.exam_id}
      attemptId={attempt.id}
      examTitle={exam.title ?? 'Kỳ thi'}
      startedAt={attempt.started_at}
      effectiveDeadline={attempt.effective_deadline}
      closeAt={exam.close_at}
      durationMinutes={exam.duration_minutes ?? 60}
      pdfSignedUrl={pdfSignedUrl}
      sections={(rawSections ?? []).map((s) => ({
        id: s.id,
        title: s.title,
        description: s.description ?? '',
        material_html: s.material_html ?? '',
      }))}
      questions={questions}
      defaultBreakMinutes={prefs?.break_reminder_minutes ?? 45}
    />
  );
}
