import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { ExamWorkspaceClient } from '@/components/exam-workspace/ExamWorkspaceClient';
import type { ExamQuestion, QuestionOption } from '@/types/exam';

export default async function TeacherExamPreviewPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const { examId } = await params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const admin = createAdminSupabaseClient();

  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', user.id);
  const isStaff = (roles ?? []).some((r) => ['super_admin', 'teacher', 'admin'].includes(r.role));
  if (!isStaff) redirect('/dashboard');

  const { data: exam } = await admin.from('exams').select('*').eq('id', examId).single();
  if (!exam) redirect('/teacher/exams');

  const [{ data: rawSections }, { data: rawQuestions }] = await Promise.all([
    admin
      .from('exam_sections')
      .select('id, title, description, material_html, sort_order')
      .eq('exam_id', examId)
      .order('sort_order', { ascending: true }),
    admin
      .from('questions')
      .select(
        'id, section_id, type, prompt_html, media_urls, points, sort_order, question_options(id, label, content_html, match_target, sort_order)'
      )
      .eq('exam_id', examId)
      .order('sort_order', { ascending: true }),
  ]);

  const questions: ExamQuestion[] = (rawQuestions ?? []).map((q) => ({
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
  }));

  let pdfSignedUrl: string | null = null;
  if (exam.pdf_storage_path) {
    const { data: signed } = await admin.storage
      .from('exam-documents')
      .createSignedUrl(exam.pdf_storage_path, 60 * 60 * 3);
    pdfSignedUrl = signed?.signedUrl ?? null;
  }

  const fallbackDeadline = new Date(new Date().getTime() + 3600000).toISOString();

  return (
    <ExamWorkspaceClient
      userId={user.id}
      examId={examId}
      attemptId={`preview-${examId}`}
      examTitle={exam.title ?? 'Xem trước đề thi'}
      startedAt={new Date().toISOString()}
      effectiveDeadline={exam.close_at ?? fallbackDeadline}
      closeAt={exam.close_at ?? fallbackDeadline}
      durationMinutes={exam.duration_minutes ?? 60}
      pdfSignedUrl={pdfSignedUrl}
      sections={(rawSections ?? []).map((s) => ({
        id: s.id,
        title: s.title,
        description: s.description ?? '',
        material_html: s.material_html ?? '',
      }))}
      questions={questions}
      defaultBreakMinutes={45}
      previewMode={true}
      backToEditHref={`/teacher/exams/${examId}/edit`}
    />
  );
}
