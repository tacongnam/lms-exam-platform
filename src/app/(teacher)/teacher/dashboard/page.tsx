import Link from 'next/link';
import { BookOpen, CheckSquare, ClipboardList, FilePlus2 } from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export default async function TeacherDashboardPage() {
  const supabase = await createServerSupabaseClient();

  const [
    { count: classCount },
    { count: examCount },
    { count: questionCount },
    { count: pendingGrading },
    { data: classes },
    { data: recentSubmissions },
  ] = await Promise.all([
    supabase.from('classes').select('*', { count: 'exact', head: true }),
    supabase.from('exams').select('*', { count: 'exact', head: true }),
    supabase.from('questions').select('*', { count: 'exact', head: true }),
    supabase.from('exam_attempts').select('*', { count: 'exact', head: true }).eq('status', 'awaiting_grading'),
    supabase.from('classes').select('id, name, academic_year').eq('is_archived', false).limit(5),
    supabase
      .from('submissions')
      .select('id, submitted_at, exams(title), profiles(full_name)')
      .order('submitted_at', { ascending: false })
      .limit(6),
  ]);

  const totalPending = pendingGrading ?? 0;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="rounded-2xl border bg-card p-6 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#5B46F6]/10 text-[#5B46F6] px-3 py-1 text-xs font-semibold">
            Không gian Giảng dạy
          </span>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight mt-2">
            Bảng điều khiển Giáo viên
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Quản lý lớp học, soạn đề thi và chấm bài nộp của học sinh.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/teacher/exams/new"
            className="h-11 px-5 rounded-xl bg-[#5B46F6] hover:bg-[#4A36E0] text-white inline-flex items-center gap-2 text-sm font-semibold shadow-sm hover:-translate-y-0.5 transition-all"
          >
            <FilePlus2 className="h-4 w-4" />
            Tạo đề thi mới
          </Link>
          <Link
            href="/teacher/submissions"
            className="h-11 px-4 rounded-xl border bg-card hover:bg-muted inline-flex items-center gap-2 text-sm font-semibold transition-colors"
          >
            <CheckSquare className="h-4 w-4 text-[#5B46F6]" />
            Chấm bài ({totalPending})
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Lớp học', val: classCount ?? 0, href: '/teacher/classes', icon: BookOpen, pill: 'bg-[#5B46F6]/10 text-[#5B46F6]' },
          { label: 'Đề thi', val: examCount ?? 0, href: '/teacher/exams', icon: ClipboardList, pill: 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300' },
          { label: 'Câu hỏi', val: questionCount ?? 0, href: '/teacher/exams', icon: FilePlus2, pill: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' },
          { label: 'Chờ chấm', val: totalPending, href: '/teacher/submissions', icon: CheckSquare, pill: 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="rounded-2xl border bg-card p-5 hover:border-[#5B46F6] hover:-translate-y-1 hover:shadow-md transition-all duration-200 space-y-3"
            >
              <span className={`h-10 w-10 rounded-xl inline-flex items-center justify-center ${item.pill}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                <p className="text-2xl font-bold mt-0.5">{item.val}</p>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between border-b pb-2.5">
            <h2 className="text-base font-bold">Lớp học đang phụ trách</h2>
            <Link href="/teacher/classes" className="text-xs font-semibold text-[#5B46F6] hover:underline">
              Xem tất cả →
            </Link>
          </div>
          <div className="space-y-2">
            {(classes ?? []).map((c) => (
              <Link
                key={c.id}
                href={`/teacher/classes/${c.id}`}
                className="flex items-center justify-between rounded-xl border p-3.5 text-sm hover:border-[#5B46F6] hover:-translate-y-0.5 transition-all"
              >
                <span className="font-semibold">{c.name}</span>
                <span className="text-xs text-muted-foreground">{c.academic_year}</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between border-b pb-2.5">
            <h2 className="text-base font-bold">Bài nộp gần đây</h2>
            <Link href="/teacher/submissions" className="text-xs font-semibold text-[#5B46F6] hover:underline">
              Chấm bài →
            </Link>
          </div>
          {(recentSubmissions ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground py-3">Chưa có bài nộp nào.</p>
          ) : (
            <div className="space-y-2">
              {(recentSubmissions ?? []).map((s) => {
                const ex = s.exams as unknown as { title?: string } | null;
                const pr = s.profiles as unknown as { full_name?: string } | null;
                return (
                  <Link
                    key={s.id}
                    href={`/teacher/submissions/${s.id}`}
                    className="flex items-center justify-between rounded-xl border px-4 py-3 text-sm hover:border-[#5B46F6] hover:-translate-y-0.5 transition-all"
                  >
                    <div>
                      <p className="font-semibold">{pr?.full_name ?? 'Học sinh'}</p>
                      <p className="text-xs text-muted-foreground">{ex?.title ?? 'Kỳ thi'}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">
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
  );
}
