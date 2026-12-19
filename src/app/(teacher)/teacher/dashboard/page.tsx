import Link from 'next/link';
import {
  BarChart3,
  BookOpen,
  CheckSquare,
  ClipboardList,
  FilePlus2,
  MessageSquare,
} from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { MetroSectionHeader } from '@/components/ui/metro-tile';
import { MetroLiveTile } from '@/components/ui/metro-live-tile';
import { LocalQuickNotes } from '@/components/dashboard/LocalQuickNotes';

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
      .limit(5),
  ]);

  const totalPending = pendingGrading ?? 0;
  const classList = (classes ?? []).slice(0, 5);
  const subList = (recentSubmissions ?? []).slice(0, 5);

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-foreground/15 pb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--role-primary)]">
            Không gian Giảng dạy
          </p>
          <h1 className="text-2xl md:text-3xl font-light tracking-tight">
            Bảng điều khiển Giáo viên
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/teacher/exams/new"
            className="metro-tile h-9 px-4 bg-[#008A00] text-white inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide"
          >
            <FilePlus2 className="h-4 w-4" />
            Tạo đề mới
          </Link>
          <Link
            href="/teacher/submissions"
            className="metro-tile h-9 px-3.5 bg-[#D24726] text-white inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide"
          >
            <CheckSquare className="h-4 w-4" />
            Chấm bài ({totalPending})
          </Link>
        </div>
      </div>

      {/* Flipping Windows 8 Live Tile Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
        <MetroLiveTile
          size="wide"
          color="cobalt"
          href="/teacher/exams"
          title="Đề thi"
          subtitle="Quản lý & xuất bản đề"
          metric={examCount ?? 0}
          icon={<ClipboardList className="h-8 w-8" />}
          intervalMs={6000}
          backTitle="Thao tác nhanh"
          backLines={['Chỉnh sửa cấu trúc đề', 'Xuất bản / xem thử đề', 'Tạo câu hỏi LaTeX & QR PDF']}
        />
        <MetroLiveTile
          color="cyan"
          href="/teacher/classes"
          title="Lớp học"
          subtitle="Đang phụ trách"
          metric={classCount ?? 0}
          icon={<BookOpen className="h-7 w-7" />}
          intervalMs={7500}
          backTitle="Lớp phụ trách"
          backLines={classList.length > 0 ? classList.slice(0, 3).map((c) => c.name) : ['Chưa có lớp học']}
        />
        <MetroLiveTile
          color="emerald"
          href="/teacher/exams"
          title="Câu hỏi"
          subtitle="Tổng câu hiện có"
          metric={questionCount ?? 0}
          icon={<FilePlus2 className="h-7 w-7" />}
          intervalMs={8200}
          backTitle="Đa dạng câu hỏi"
          backLines={['Trắc nghiệm & Đúng/Sai', 'Tự luận & Điền khuyết', 'Nộp PDF qua QR (NP-xxxxxx)']}
        />
        <MetroLiveTile
          color={totalPending > 0 ? 'crimson' : 'steel'}
          href="/teacher/submissions"
          title="Chờ chấm"
          subtitle={totalPending > 0 ? 'Cần chấm ngay' : 'Đã chấm hết'}
          metric={totalPending}
          icon={<CheckSquare className="h-7 w-7" />}
          intervalMs={5500}
          backTitle="Bài nộp gần đây"
          backLines={
            subList.length > 0
              ? subList.slice(0, 3).map((s) => (s.profiles as unknown as { full_name?: string } | null)?.full_name ?? 'Học sinh')
              : ['Chưa có bài mới']
          }
        />
        <MetroLiveTile
          color="purple"
          href="/teacher/analytics"
          title="Phân tích"
          subtitle="Thống kê điểm"
          icon={<BarChart3 className="h-7 w-7" />}
          intervalMs={8900}
          backTitle="Báo cáo học tập"
          backLines={['Phổ điểm theo lớp', 'Tỷ lệ hoàn thành']}
        />
        <MetroLiveTile
          color="orange"
          href="/teacher/qa"
          title="Hỏi đáp"
          subtitle="Phản hồi học sinh"
          icon={<MessageSquare className="h-7 w-7" />}
          intervalMs={6800}
          backTitle="Hộp thư câu hỏi"
          backLines={['Xem thắc mắc mới', 'Giải đáp nhanh']}
        />
        <div className="col-span-2 md:col-span-3 lg:col-span-5">
          <LocalQuickNotes scope="teacher-workspace" title="Ghi chú giảng dạy (lưu trên máy)" />
        </div>
      </div>

      {/* Strictly capped at max 5 items */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="bg-card border-2 border-border p-4 space-y-2.5">
          <MetroSectionHeader
            title="Lớp học đang phụ trách (tối đa 5)"
            actionLabel="Xem tất cả →"
            actionHref="/teacher/classes"
          />
          <div className="divide-y divide-border">
            {classList.map((c) => (
              <Link
                key={c.id}
                href={`/teacher/classes/${c.id}`}
                className="flex items-center justify-between py-2.5 px-1 text-sm hover:bg-muted/60"
              >
                <span className="font-semibold truncate">{c.name}</span>
                <span className="bg-[#008299] text-white px-2 py-0.5 text-[11px] font-semibold shrink-0">
                  {c.academic_year}
                </span>
              </Link>
            ))}
          </div>
        </div>

        <div className="bg-card border-2 border-border p-4 space-y-2.5">
          <MetroSectionHeader
            title="Bài nộp gần đây (tối đa 5)"
            actionLabel="Chấm bài →"
            actionHref="/teacher/submissions"
          />
          {subList.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3">Chưa có bài nộp nào.</p>
          ) : (
            <div className="divide-y divide-border">
              {subList.map((s) => {
                const ex = s.exams as unknown as { title?: string } | null;
                const pr = s.profiles as unknown as { full_name?: string } | null;
                return (
                  <Link
                    key={s.id}
                    href={`/teacher/submissions/${s.id}`}
                    className="flex items-center justify-between px-1 py-2.5 text-sm hover:bg-muted/60"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold truncate">{pr?.full_name ?? 'Học sinh'}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{ex?.title ?? 'Kỳ thi'}</p>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0">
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
