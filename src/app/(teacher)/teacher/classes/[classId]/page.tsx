import { notFound } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { ClassDetailClient } from '@/components/classes/ClassDetailClient';

export default async function TeacherClassDetailPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  const supabase = await createServerSupabaseClient();
  const { data: cls } = await supabase
    .from('classes')
    .select('id, name, academic_year, is_archived, created_at')
    .eq('id', classId)
    .single();

  if (!cls) notFound();

  return <ClassDetailClient classInfo={cls} backHref="/teacher/classes" />;
}
