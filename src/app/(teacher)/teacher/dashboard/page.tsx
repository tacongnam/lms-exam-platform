import Link from 'next/link';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { BentoCard, BentoGrid } from '@/components/ui/object-system';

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
    supabase.from('classes').select('id, name, academic_year').eq('is_archived', false).limit(4),
    supabase
      .from('submissions')
      .select('id, submitted_at, exams(title), profiles(full_name)')
      .order('submitted_at', { ascending: false })
      .limit(5),
  ]);

  const totalPending = pendingGrading ?? 0;

  return (
    <BentoGrid>
      <BentoCard span="lg" tone="surface" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
              KHÔNG GIAN GIẢNG DẠY
            </p>
            <h1 className="text-xl font-bold tracking-tight mt-0.5">Lớp học & Đề thi</h1>
          </div>
          <Link href="/teacher/classes" className="text-xs font-medium text-[var(--role-primary)] hover:underline">
            Quản lý lớp →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl border p-3.5">
            <p className="text-xs text-muted-foreground">Lớp học</p>
            <p className="text-2xl font-bold mt-1">{classCount ?? 0}</p>
          </div>
          <div className="rounded-2xl border p-3.5">
            <p className="text-xs text-muted-foreground">Đề thi</p>
            <p className="text-2xl font-bold mt-1">{examCount ?? 0}</p>
          </div>
          <div className="rounded-2xl border p-3.5">
            <p className="text-xs text-muted-foreground">Câu hỏi</p>
            <p className="text-2xl font-bold mt-1">{questionCount ?? 0}</p>
          </div>
          <div className="rounded-2xl border p-3.5">
            <p className="text-xs text-muted-foreground">Chờ chấm</p>
            <p className="text-2xl font-bold mt-1 text-rose-600">{totalPending}</p>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {(classes ?? []).map((c) => (
            <Link
              key={c.id}
              href={`/teacher/classes/${c.id}`}
              className="rounded-2xl border p-3 hover:border-[var(--role-primary)] transition-colors flex items-center justify-between text-sm"
            >
              <span className="font-medium">{c.name}</span>
              <span className="text-xs text-muted-foreground">{c.academic_year}</span>
            </Link>
          ))}
        </div>
      </BentoCard>

      <BentoCard span="sm" tone="dark" className="space-y-4 flex flex-col justify-between">
        <div>
          <span className="text-[11px] font-mono uppercase text-zinc-400">HÀNG ĐỢI CHẤM BÀI</span>
          <p className="text-3xl font-bold mt-2 text-emerald-400">{totalPending}</p>
          <p className="text-xs text-zinc-400 mt-1">Bài tự luận & tệp tải lên đang chờ chấm</p>
        </div>
        <Link
          href="/teacher/submissions"
          className="block text-center rounded-full py-2.5 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--role-primary)' }}
        >
          Chấm bài ngay
        </Link>
      </BentoCard>

      <BentoCard span="sm" tone="highlight" className="space-y-4 flex flex-col justify-between">
        <div>
          <span className="text-[11px] font-mono uppercase opacity-80">EXAM BUILDER</span>
          <p className="text-3xl font-bold mt-2">{examCount ?? 0}</p>
          <p className="text-xs opacity-90 mt-1">Soạn câu hỏi trực tiếp trong đề thi</p>
        </div>
        <Link
          href="/teacher/exams/new"
          className="block text-center rounded-full bg-white text-[#0F172A] py-2.5 text-xs font-semibold"
        >
          + Tạo đề thi mới
        </Link>
      </BentoCard>

      <BentoCard span="wide" tone="surface" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Bài nộp gần đây của học sinh</h2>
          <Link href="/teacher/submissions" className="text-xs text-[var(--role-primary)] hover:underline">
            Xem tất cả →
          </Link>
        </div>
        <div className="space-y-2">
          {(recentSubmissions ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">Chưa có bài nộp nào.</p>
          ) : (
            (recentSubmissions ?? []).map((s) => {
              const ex = s.exams as unknown as { title?: string } | null;
              const pr = s.profiles as unknown as { full_name?: string } | null;
              return (
                <Link
                  key={s.id}
                  href={`/teacher/submissions/${s.id}`}
                  className="flex items-center justify-between rounded-2xl border px-4 py-2.5 text-sm hover:border-[var(--role-primary)]"
                >
                  <div>
                    <p className="font-medium">{pr?.full_name ?? 'Học sinh'}</p>
                    <p className="text-xs text-muted-foreground">{ex?.title ?? 'Kỳ thi'}</p>
                  </div>
                  <span className="rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 px-2.5 py-0.5 text-xs">
                    {new Date(s.submitted_at).toLocaleDateString('vi-VN')}
                  </span>
                </Link>
              );
            })
          )}
        </div>
      </BentoCard>

      <BentoCard span="md" tone="surface" className="space-y-3">
        <h2 className="text-sm font-semibold">Thao tác nhanh</h2>
        <div className="grid gap-2">
          <Link href="/teacher/exams" className="rounded-xl border px-3 py-2.5 text-xs font-medium hover:border-[var(--role-primary)]">
            Danh sách Đề thi
          </Link>
          <Link href="/teacher/classes" className="rounded-xl border px-3 py-2.5 text-xs font-medium hover:border-[var(--role-primary)]">
            Danh sách Lớp & Học sinh
          </Link>
          <Link href="/teacher/submissions" className="rounded-xl border px-3 py-2.5 text-xs font-medium hover:border-[var(--role-primary)]">
            Duyệt & Chấm bài nộp
          </Link>
        </div>
      </BentoCard>
    </BentoGrid>
  );
}
