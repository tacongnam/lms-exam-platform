import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Bell, Calendar, ClipboardList, FileCheck2, ListTodo, Target } from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { CalendarBoard, type CalendarBoardEvent } from '@/components/calendar/CalendarBoard';

export default async function StudentDashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [
    { data: profile },
    { data: memberships },
    { data: exams },
    { data: announcements },
    { data: submissions },
    { data: studyEvents },
  ] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', user.id).single(),
    supabase.from('class_members').select('classes(id, name, academic_year)').eq('user_id', user.id),
    supabase
      .from('exams')
      .select('id, title, open_at, close_at, duration_minutes, subjects(name)')
      .eq('status', 'published')
      .order('open_at')
      .limit(50),
    supabase
      .from('announcements')
      .select('id, title, published_at')
      .order('published_at', { ascending: false })
      .limit(4),
    supabase
      .from('submissions')
      .select('id, submitted_at, exams(title)')
      .eq('student_id', user.id)
      .order('submitted_at', { ascending: false })
      .limit(4),
    supabase
      .from('study_events')
      .select('id, title, event_type, starts_at, ends_at')
      .eq('user_id', user.id)
      .order('starts_at', { ascending: true }),
  ]);

  const classes = (memberships ?? [])
    .map((m) => m.classes as unknown as { id: string; name: string; academic_year: string } | null)
    .filter((c): c is { id: string; name: string; academic_year: string } => Boolean(c));

  const recentExams = (exams ?? []).slice(0, 6);

  const calendarEvents: CalendarBoardEvent[] = [
    ...((studyEvents ?? []) as CalendarBoardEvent[]),
    ...(exams ?? []).map((ex) => ({
      id: `exam-${ex.id}`,
      title: `Kỳ thi: ${ex.title}`,
      event_type: 'exam' as const,
      starts_at: ex.open_at,
      ends_at: ex.close_at,
      isExam: true,
    })),
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="rounded-2xl border bg-card p-6 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#E6F7F2] text-[#0F766E] dark:bg-emerald-950 dark:text-emerald-300 px-3 py-1 text-xs font-semibold">
            {classes.map((c) => c.name).join(', ') || 'Học sinh ScholarExam'}
          </span>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight mt-2">
            Xin chào, {profile?.full_name ?? 'Học sinh'}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Theo dõi các kỳ thi đang mở, lịch sử nộp bài và kế hoạch học tập cá nhân.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/exams"
            className="h-11 px-5 rounded-xl bg-[#5B46F6] hover:bg-[#4A36E0] text-white inline-flex items-center gap-2 text-sm font-semibold shadow-sm hover:-translate-y-0.5 transition-all"
          >
            <ClipboardList className="h-4 w-4" />
            Vào phòng thi
          </Link>
          <Link
            href="/submissions"
            className="h-11 px-4 rounded-xl border bg-card hover:bg-muted inline-flex items-center gap-2 text-sm font-semibold transition-colors"
          >
            <FileCheck2 className="h-4 w-4 text-[#5B46F6]" />
            Bài nộp
          </Link>
        </div>
      </div>

      {/* Quick Action Bubbles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Kỳ thi đang mở', val: exams?.length ?? 0, href: '/exams', icon: ClipboardList, pill: 'bg-[#5B46F6]/10 text-[#5B46F6]' },
          { label: 'Bài đã nộp', val: submissions?.length ?? 0, href: '/submissions', icon: FileCheck2, pill: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' },
          { label: 'Nhiệm vụ', val: 'Quản lý', href: '/planner', icon: ListTodo, pill: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
          { label: 'Lịch & Mục tiêu', val: 'Xem ngay', href: '/calendar', icon: Calendar, pill: 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="rounded-2xl border bg-card p-5 hover:border-[#5B46F6] hover:-translate-y-1 hover:shadow-md transition-all duration-200 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className={`h-10 w-10 rounded-xl flex items-center justify-center ${card.pill}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-xs font-semibold text-muted-foreground">Mở →</span>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
                <p className="text-2xl font-bold mt-0.5">{card.val}</p>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border bg-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="text-base font-bold">Kỳ thi đang mở</h2>
            <Link href="/exams" className="text-xs font-semibold text-[#5B46F6] hover:underline">
              Xem tất cả →
            </Link>
          </div>
          {recentExams.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">Hiện chưa có kỳ thi nào được xuất bản.</p>
          ) : (
            <div className="space-y-2.5">
              {recentExams.map((ex, idx) => {
                const subName = (ex.subjects as unknown as { name?: string } | null)?.name ?? 'Chung';
                return (
                  <Link
                    key={ex.id}
                    href="/exams"
                    className="flex items-center justify-between gap-3 rounded-xl border p-4 hover:border-[#5B46F6] hover:-translate-y-0.5 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-xs font-bold shrink-0">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{ex.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {subName} · {ex.duration_minutes === 0 ? 'Vô hạn' : `${ex.duration_minutes} phút`} · Mở{' '}
                          {new Date(ex.open_at).toLocaleDateString('vi-VN')}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#E6F7F2] text-[#0F766E] dark:bg-emerald-950 dark:text-emerald-300 px-3 py-1 text-xs font-semibold shrink-0">
                      Đang mở
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border bg-card p-5 space-y-3">
            <h2 className="text-base font-bold flex items-center gap-2 border-b pb-2.5">
              <Bell className="h-4 w-4 text-[#5B46F6]" /> Thông báo lớp học
            </h2>
            {(announcements ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có thông báo.</p>
            ) : (
              <div className="space-y-2.5">
                {(announcements ?? []).map((a) => (
                  <div key={a.id} className="rounded-xl bg-muted/50 p-3 text-sm">
                    <p className="font-semibold">{a.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {new Date(a.published_at).toLocaleDateString('vi-VN')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between border-b pb-2.5">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Target className="h-4 w-4 text-emerald-600" /> Bài nộp gần đây
              </h2>
              <Link href="/submissions" className="text-xs font-semibold text-[#5B46F6] hover:underline">
                Tất cả →
              </Link>
            </div>
            {(submissions ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có bài nộp nào.</p>
            ) : (
              <div className="space-y-2">
                {(submissions ?? []).map((s) => {
                  const ex = s.exams as unknown as { title?: string } | null;
                  return (
                    <Link
                      key={s.id}
                      href={`/submissions/${s.id}`}
                      className="flex items-center justify-between rounded-xl bg-muted/50 hover:bg-muted p-3 text-sm transition-colors"
                    >
                      <span className="font-medium truncate pr-2">{ex?.title ?? 'Kỳ thi'}</span>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {new Date(s.submitted_at).toLocaleDateString('vi-VN')}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Embedded Week/Month/Day Calendar on Student Dashboard */}
      <div className="rounded-2xl border bg-card p-6 space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#5B46F6]" /> Lịch học tập & Kỳ thi
          </h2>
          <Link href="/calendar" className="text-xs font-semibold text-[#5B46F6] hover:underline">
            Quản lý lịch chi tiết →
          </Link>
        </div>
        <CalendarBoard events={calendarEvents} defaultView="week" />
      </div>
    </div>
  );
}
