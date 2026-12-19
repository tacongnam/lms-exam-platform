import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Calendar,
  ClipboardList,
  Clock,
  FileCheck2,
  ListTodo,
  MessageSquare,
  Target,
} from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { MetroSectionHeader } from '@/components/ui/metro-tile';
import { MetroLiveTile } from '@/components/ui/metro-live-tile';
import { LocalQuickNotes } from '@/components/dashboard/LocalQuickNotes';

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
  ] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', user.id).single(),
    supabase.from('class_members').select('classes(id, name, academic_year)').eq('user_id', user.id),
    supabase
      .from('exams')
      .select('id, title, open_at, close_at, duration_minutes, subjects(name)')
      .eq('status', 'published')
      .gte('close_at', new Date().toISOString())
      .order('open_at')
      .limit(20),
    supabase
      .from('announcements')
      .select('id, title, published_at')
      .order('published_at', { ascending: false })
      .limit(5),
    supabase
      .from('submissions')
      .select('id, submitted_at, exams(title)')
      .eq('student_id', user.id)
      .order('submitted_at', { ascending: false })
      .limit(5),
  ]);

  const classes = (memberships ?? [])
    .map((m) => m.classes as unknown as { id: string; name: string; academic_year: string } | null)
    .filter((c): c is { id: string; name: string; academic_year: string } => Boolean(c));

  const openExams = exams ?? [];
  const recentExams = openExams.slice(0, 5);
  const recentSubs = (submissions ?? []).slice(0, 5);
  const recentAnnouncements = (announcements ?? []).slice(0, 5);

  return (
    <div className="space-y-5 w-full">
      {/* Compact Windows 8 Start Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-foreground/15 pb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--role-primary)]">
            {classes.map((c) => c.name).join(', ') || 'Học sinh ScholarExam'}
          </p>
          <h1 className="text-2xl md:text-3xl font-light tracking-tight">
            Bắt đầu, {profile?.full_name ?? 'Học sinh'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/exams"
            className="metro-tile h-9 px-4 bg-[#0050EF] text-white inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide"
          >
            <ClipboardList className="h-4 w-4" />
            Vào phòng thi
          </Link>
          <Link
            href="/focus"
            className="metro-tile h-9 px-3.5 bg-[#1D1D1D] text-white inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide"
          >
            <Clock className="h-4 w-4" />
            Tập trung
          </Link>
        </div>
      </div>

      {/* Flipping Windows 8 Live Tile Grid (above the fold, flips every 5.5s–9.5s) */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
        <MetroLiveTile
          size="wide"
          color="cobalt"
          href="/exams"
          title="Kỳ thi đang mở"
          subtitle="Nhấn để vào phòng thi"
          metric={openExams.length}
          icon={<ClipboardList className="h-8 w-8" />}
          intervalMs={5800}
          backTitle="Đề thi đang mở"
          backLines={
            recentExams.length > 0
              ? recentExams.slice(0, 3).map((e) => e.title)
              : ['Chưa có kỳ thi nào đang mở']
          }
        />
        <MetroLiveTile
          color="emerald"
          href="/submissions"
          title="Bài đã nộp"
          subtitle="Xem kết quả"
          metric={recentSubs.length}
          icon={<FileCheck2 className="h-7 w-7" />}
          intervalMs={7200}
          backTitle="Nộp gần đây"
          backLines={
            recentSubs.length > 0
              ? recentSubs.slice(0, 3).map((s) => (s.exams as unknown as { title?: string } | null)?.title ?? 'Kỳ thi')
              : ['Chưa có bài nộp']
          }
        />
        <MetroLiveTile
          color="orange"
          href="/planner"
          title="Nhiệm vụ"
          subtitle="Kế hoạch học"
          icon={<ListTodo className="h-7 w-7" />}
          intervalMs={8100}
          backTitle="Quản lý việc cần làm"
          backLines={['Theo dõi bài tập', 'Ưu tiên hạn chót', 'Đánh dấu hoàn thành']}
        />
        <MetroLiveTile
          color="purple"
          href="/calendar"
          title="Lịch học"
          subtitle="Thời khóa biểu"
          icon={<Calendar className="h-7 w-7" />}
          intervalMs={6600}
          backTitle="Lịch học & Thi"
          backLines={['Xem theo tuần/tháng', 'Không bỏ lỡ giờ mở đề']}
        />
        <MetroLiveTile
          color="crimson"
          href="/goals"
          title="Mục tiêu"
          subtitle="Định hướng THPT"
          icon={<Target className="h-7 w-7" />}
          intervalMs={9000}
          backTitle="Định hướng cá nhân"
          backLines={['Cập nhật trường mục tiêu', 'Theo dõi tiến độ']}
        />
        <MetroLiveTile
          color="cyan"
          href="/analytics"
          title="Phân tích"
          subtitle="Điểm số & Tiến độ"
          icon={<BarChart3 className="h-7 w-7" />}
          intervalMs={7600}
          backTitle="Hiệu suất học tập"
          backLines={['Điểm trung bình các môn', 'Phân tích câu sai']}
        />
        <MetroLiveTile
          color="magenta"
          href="/ask-teacher"
          title="Hỏi giáo viên"
          subtitle="Giải đáp nhanh"
          icon={<MessageSquare className="h-7 w-7" />}
          intervalMs={8600}
          backTitle="Trao đổi trực tiếp"
          backLines={['Gửi câu hỏi bài tập', 'Nhận phản hồi từ GV']}
        />
        <div className="col-span-2 md:col-span-2 lg:col-span-4">
          <LocalQuickNotes scope={`student-${user.id}`} title="Ghi chú nhanh (lưu trên máy)" />
        </div>
      </div>

      {/* Compact Lists: Strictly capped at max 5 items */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="bg-card border-2 border-border p-4 space-y-2.5">
          <MetroSectionHeader
            title="Kỳ thi đang mở (tối đa 5)"
            actionLabel="Xem tất cả →"
            actionHref="/exams"
          />
          {recentExams.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3">Hiện chưa có kỳ thi nào đang mở.</p>
          ) : (
            <div className="divide-y divide-border">
              {recentExams.map((ex, idx) => (
                <Link
                  key={ex.id}
                  href="/exams"
                  className="flex items-center justify-between gap-2 py-2.5 px-1 hover:bg-muted/60 text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-6 w-6 bg-[#0050EF] text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-medium truncate">{ex.title}</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {ex.duration_minutes === 0 ? 'Vô hạn' : `${ex.duration_minutes}p`}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-card border-2 border-border p-4 space-y-2.5">
          <MetroSectionHeader
            title="Bài nộp gần đây (tối đa 5)"
            actionLabel="Tất cả →"
            actionHref="/submissions"
          />
          {recentSubs.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3">Chưa có bài nộp nào.</p>
          ) : (
            <div className="divide-y divide-border">
              {recentSubs.map((s) => {
                const ex = s.exams as unknown as { title?: string } | null;
                return (
                  <Link
                    key={s.id}
                    href={`/submissions/${s.id}`}
                    className="flex items-center justify-between gap-2 py-2.5 px-1 hover:bg-muted/60 text-sm"
                  >
                    <span className="font-medium truncate">{ex?.title ?? 'Kỳ thi'}</span>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {new Date(s.submitted_at).toLocaleDateString('vi-VN')}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-card border-2 border-border p-4 space-y-2.5">
          <div className="flex items-center gap-2 border-b-2 border-foreground/15 pb-2">
            <Bell className="h-4 w-4 text-[#D24726]" />
            <h2 className="text-lg font-light tracking-tight">Thông báo (tối đa 5)</h2>
          </div>
          {recentAnnouncements.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3">Chưa có thông báo.</p>
          ) : (
            <div className="space-y-1.5">
              {recentAnnouncements.map((a) => (
                <div key={a.id} className="border-l-4 border-[#008299] bg-muted/40 px-2.5 py-2 text-xs">
                  <p className="font-semibold truncate">{a.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(a.published_at).toLocaleDateString('vi-VN')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
