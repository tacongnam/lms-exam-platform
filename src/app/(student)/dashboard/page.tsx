import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { BentoCard, BentoGrid } from '@/components/ui/object-system';
import { StreakCardClient } from '@/components/dashboard/StreakCardClient';

function toLocalDateKey(dateInput: string | Date): string {
  const d = new Date(dateInput);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getCurrentWeekDays(activeKeys: Set<string>) {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMon);

  const labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const todayKey = toLocalDateKey(now);

  return {
    todayKey,
    days: labels.map((label, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const key = toLocalDateKey(d);
      return { label, key, isToday: key === todayKey, isActive: activeKeys.has(key) };
    }),
  };
}

function computeStreakWithFreeze(activeKeys: Set<string>, frozenKeys: Set<string>): number {
  const today = new Date();
  const cursor = new Date(today);
  const hasToday = activeKeys.has(toLocalDateKey(cursor)) || frozenKeys.has(toLocalDateKey(cursor));
  if (!hasToday) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (activeKeys.has(toLocalDateKey(cursor)) || frozenKeys.has(toLocalDateKey(cursor))) {
    if (activeKeys.has(toLocalDateKey(cursor))) streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export default async function StudentDashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [
    { data: profile },
    { data: goals },
    { data: subjects },
    { data: memberships },
    { data: exams },
    { data: tasks },
    { data: allTasks },
    { data: attempts },
    { data: announcements },
  ] = await Promise.all([
    supabase.from('profiles').select('full_name, email').eq('id', user.id).single(),
    supabase.from('personal_goals').select('*').eq('student_id', user.id).maybeSingle(),
    supabase.from('subjects').select('id, code, name, color_hex').order('name').limit(8),
    supabase.from('class_members').select('classes(id, name, academic_year)').eq('user_id', user.id),
    supabase
      .from('exams')
      .select('id, title, open_at, close_at, duration_minutes, subjects(name)')
      .eq('status', 'published')
      .order('open_at')
      .limit(6),
    supabase
      .from('study_tasks')
      .select('id, title, due_at')
      .eq('student_id', user.id)
      .eq('is_completed', false)
      .limit(6),
    supabase
      .from('study_tasks')
      .select('is_completed, completed_at')
      .eq('student_id', user.id),
    supabase
      .from('exam_attempts')
      .select('submitted_at, status')
      .eq('student_id', user.id)
      .neq('status', 'in_progress'),
    supabase
      .from('announcements')
      .select('id, title, published_at')
      .order('published_at', { ascending: false })
      .limit(5),
  ]);

  const classes = (memberships ?? [])
    .map((m) => m.classes as unknown as { id: string; name: string; academic_year: string } | null)
    .filter((c): c is { id: string; name: string; academic_year: string } => Boolean(c));

  const studyHours = Math.floor((goals?.total_study_minutes ?? 0) / 60);
  const studyMins = (goals?.total_study_minutes ?? 0) % 60;

  const activeDateKeys = new Set<string>();
  (attempts ?? []).forEach((a) => {
    if (a.submitted_at) activeDateKeys.add(toLocalDateKey(a.submitted_at));
  });
  (allTasks ?? []).forEach((t) => {
    if (t.is_completed && t.completed_at) activeDateKeys.add(toLocalDateKey(t.completed_at));
  });

  const frozenDates: string[] = Array.isArray(goals?.streak_frozen_dates)
    ? (goals.streak_frozen_dates as string[])
    : [];
  const frozenSet = new Set<string>(frozenDates);
  const computedStreak = Math.max(
    computeStreakWithFreeze(activeDateKeys, frozenSet),
    goals?.current_streak_days ?? 0
  );
  const { todayKey, days: weekDays } = getCurrentWeekDays(activeDateKeys);

  const highSchoolName = goals?.high_school_name ?? goals?.target_university ?? '';
  const highSchoolClass = goals?.high_school_class ?? goals?.target_major ?? '';

  return (
    <div className="space-y-6">
      {/* Duolingo-style Streak với Streak Freeze ngay trên Trang chủ */}
      <StreakCardClient
        userId={user.id}
        initialStreak={computedStreak}
        initialFreezesAvailable={goals?.streak_freezes_available ?? 2}
        initialFrozenDates={frozenDates}
        todayKey={todayKey}
        weekDays={weekDays}
      />

      <BentoGrid>
        {/* Large Panel: Tổng quan học viên, Lớp học & Môn học */}
        <BentoCard span="lg" tone="surface" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Không gian học tập
              </p>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight mt-1">
                Xin chào, {profile?.full_name ?? 'Học sinh'}
              </h1>
              {highSchoolName && (
                <p className="text-sm text-muted-foreground mt-1">
                  {highSchoolName}
                  {highSchoolClass ? ` · Lớp ${highSchoolClass}` : ''}
                </p>
              )}
            </div>
            <Link
              href="/exams"
              className="rounded-full px-5 py-2.5 text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--role-primary)' }}
            >
              Vào phòng thi →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border p-4">
              <p className="text-sm font-medium text-muted-foreground">Lớp đang theo học</p>
              <p className="text-2xl font-bold mt-1">{classes.length}</p>
              <p className="text-sm text-muted-foreground truncate mt-0.5">
                {classes.map((c) => c.name).join(', ') || 'Chưa xếp lớp'}
              </p>
            </div>
            <div className="rounded-2xl border p-4">
              <p className="text-sm font-medium text-muted-foreground">Môn học</p>
              <p className="text-2xl font-bold mt-1">{subjects?.length ?? 0}</p>
            </div>
            <div className="rounded-2xl border p-4 col-span-2 sm:col-span-1">
              <p className="text-sm font-medium text-muted-foreground">Thời gian tích lũy</p>
              <p className="text-2xl font-bold mt-1">
                {studyHours}h {studyMins}m
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-base font-semibold">Môn học hiện tại</h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {(subjects ?? []).slice(0, 4).map((s) => (
                <div key={s.id} className="rounded-2xl border p-3.5 flex items-center justify-between text-base">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.color_hex ?? 'var(--role-primary)' }}
                    />
                    <span className="font-medium">{s.name}</span>
                  </div>
                  <span className="text-sm font-mono text-muted-foreground">{s.code}</span>
                </div>
              ))}
            </div>
          </div>
        </BentoCard>

        {/* Highlight Panel: Kỳ thi sắp tới */}
        <BentoCard span="sm" tone="highlight" className="space-y-4 flex flex-col justify-between">
          <div>
            <span className="text-sm font-semibold uppercase tracking-wide opacity-90">Kỳ thi đang mở</span>
            <p className="text-4xl font-bold mt-2">{exams?.length ?? 0}</p>
            <p className="text-sm opacity-95 mt-1">Bài kiểm tra sẵn sàng tham gia</p>
          </div>
          <div className="space-y-2">
            <Link
              href="/exams"
              className="block text-center rounded-full bg-white text-[#0F172A] py-2.5 text-sm font-semibold"
            >
              Danh sách kỳ thi
            </Link>
            <Link
              href="/submissions"
              className="block text-center rounded-full border border-white/40 py-2 text-sm font-medium text-white"
            >
              Lịch sử nộp bài
            </Link>
          </div>
        </BentoCard>

        {/* Dark Panel: Thông tin THPT & Mục tiêu */}
        <BentoCard span="sm" tone="dark" className="space-y-4 flex flex-col justify-between">
          <div>
            <span className="text-sm font-semibold uppercase tracking-wide text-zinc-400">
              THÔNG TIN THPT & MỤC TIÊU
            </span>
            <p className="text-2xl font-bold mt-2 text-sky-400">
              {goals?.target_exam_score ? `Mục tiêu ${goals.target_exam_score}%` : 'Chưa đặt điểm'}
            </p>
            <p className="text-sm text-zinc-300 mt-2 truncate">
              {highSchoolName
                ? `${highSchoolName}${highSchoolClass ? ` · ${highSchoolClass}` : ''}`
                : 'Chưa thiết lập trường THPT & lớp'}
            </p>
          </div>
          <Link
            href="/goals"
            className="block text-center rounded-full border border-zinc-700 py-2.5 text-sm font-medium text-white hover:bg-zinc-800"
          >
            Cập nhật thông tin
          </Link>
        </BentoCard>

        {/* Wide Panel: Danh sách kỳ thi */}
        <BentoCard span="wide" tone="surface" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Kỳ thi sắp diễn ra</h2>
            <Link href="/exams" className="text-sm font-medium text-[var(--role-primary)] hover:underline">
              Xem tất cả →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {(exams ?? []).length === 0 ? (
              <p className="text-base text-muted-foreground">Chưa có kỳ thi nào được xuất bản.</p>
            ) : (
              (exams ?? []).map((ex) => {
                const subName = (ex.subjects as unknown as { name?: string } | null)?.name ?? 'Chung';
                return (
                  <Link
                    key={ex.id}
                    href="/exams"
                    className="rounded-2xl border p-4 hover:border-[var(--role-primary)] transition-colors space-y-1.5"
                  >
                    <p className="font-semibold text-base">{ex.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {subName} · {ex.duration_minutes === 0 ? 'Vô hạn' : `${ex.duration_minutes} phút`} · Mở{' '}
                      {new Date(ex.open_at).toLocaleDateString('vi-VN')}
                    </p>
                  </Link>
                );
              })
            )}
          </div>
        </BentoCard>

        {/* Medium Panel: Nhiệm vụ & Thông báo */}
        <BentoCard span="md" tone="surface" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Nhiệm vụ & Thông báo</h2>
            <Link href="/planner" className="text-sm font-medium text-[var(--role-primary)] hover:underline">
              Kế hoạch →
            </Link>
          </div>
          <div className="space-y-2.5 text-sm">
            {(tasks ?? []).slice(0, 3).map((t) => (
              <div key={t.id} className="rounded-xl border px-3.5 py-2.5 flex justify-between items-center">
                <span className="truncate pr-2 font-medium">{t.title}</span>
                <span className="text-sm text-muted-foreground shrink-0">
                  {t.due_at ? new Date(t.due_at).toLocaleDateString('vi-VN') : ''}
                </span>
              </div>
            ))}
            {(announcements ?? []).slice(0, 2).map((a) => (
              <div key={a.id} className="rounded-xl bg-muted/50 px-3.5 py-2.5 text-sm">
                <p className="font-medium">{a.title}</p>
              </div>
            ))}
          </div>
        </BentoCard>
      </BentoGrid>
    </div>
  );
}
