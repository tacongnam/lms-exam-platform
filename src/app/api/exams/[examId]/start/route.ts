import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { computeEffectiveDeadline } from '@/lib/exam-time/deadline';
import crypto from 'crypto';

const startSchema = z.object({
  password: z.string().optional(),
});

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ examId: string }> }
) {
  const { examId } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = startSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { data: exam, error: examError } = await admin
    .from('exams')
    .select('*')
    .eq('id', examId)
    .single();

  if (examError || !exam) {
    return NextResponse.json({ error: 'Examination not found' }, { status: 404 });
  }

  const now = new Date();
  if (exam.status !== 'published') {
    return NextResponse.json({ error: 'Examination is not published' }, { status: 403 });
  }
  if (now < new Date(exam.open_at)) {
    return NextResponse.json({ error: 'Examination has not opened yet' }, { status: 403 });
  }
  if (now > new Date(exam.close_at)) {
    return NextResponse.json({ error: 'Examination closing deadline has passed' }, { status: 403 });
  }

  // Verify class membership
  const { data: membership } = await admin
    .from('class_members')
    .select('id')
    .eq('class_id', exam.class_id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!membership) {
    return NextResponse.json({ error: 'You are not enrolled in this class' }, { status: 403 });
  }

  // Verify exam password if protected
  if (exam.password_protected) {
    const { data: pwRow } = await admin
      .from('exam_passwords')
      .select('password_hash')
      .eq('exam_id', examId)
      .single();

    const providedHash = crypto
      .createHash('sha256')
      .update(parsed.data.password ?? '')
      .digest('hex');

    if (!pwRow || pwRow.password_hash !== providedHash) {
      return NextResponse.json({ error: 'Invalid examination password' }, { status: 403 });
    }
  }

  // Check existing attempts
  const { data: existingAttempts } = await admin
    .from('exam_attempts')
    .select('*')
    .eq('exam_id', examId)
    .eq('student_id', user.id)
    .order('attempt_number', { ascending: false });

  const inProgress = existingAttempts?.find((a) => a.status === 'in_progress');
  if (inProgress) {
    return NextResponse.json({ attempt: inProgress, resumed: true });
  }

  const attemptCount = existingAttempts?.length ?? 0;
  if (exam.max_attempts > 0 && attemptCount >= exam.max_attempts) {
    return NextResponse.json({ error: 'Maximum attempt limit reached' }, { status: 403 });
  }

  // Fetch question IDs for ordering
  const { data: qRows } = await admin
    .from('questions')
    .select('id')
    .eq('exam_id', examId)
    .order('sort_order', { ascending: true });

  const rawIds = (qRows ?? []).map((q) => q.id as string);
  const questionOrder = exam.random_questions ? shuffleArray(rawIds) : rawIds;

  const startedAt = now;
  const effectiveDeadline = computeEffectiveDeadline({
    startedAt,
    durationMinutes: exam.duration_minutes,
    closeAt: new Date(exam.close_at),
  });

  const { data: newAttempt, error: insertError } = await admin
    .from('exam_attempts')
    .insert({
      exam_id: examId,
      student_id: user.id,
      attempt_number: attemptCount + 1,
      status: 'in_progress',
      started_at: startedAt.toISOString(),
      effective_deadline: effectiveDeadline.toISOString(),
      question_order: questionOrder,
    })
    .select('*')
    .single();

  if (insertError || !newAttempt) {
    return NextResponse.json({ error: 'Failed to start attempt' }, { status: 500 });
  }

  return NextResponse.json({ attempt: newAttempt, resumed: false }, { status: 201 });
}
