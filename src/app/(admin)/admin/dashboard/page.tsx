import Link from 'next/link';
import {
  BookOpen,
  ClipboardList,
  FileCheck2,
  FileText,
  GraduationCap,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { MetroSectionHeader } from '@/components/ui/metro-tile';
import { MetroLiveTile } from '@/components/ui/metro-live-tile';

export default async function AdminDashboardPage() {
  const supabase = await createServerSupabaseClient();

  const [
    { count: usersCount },
    { count: classesCount },
    { count: subjectsCount },
    { count: examsCount },
    { data: recentLogs },
  ] = await Promise.all([
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('classes').select('*', { count: 'exact', head: true }),
    supabase.from('subjects').select('*', { count: 'exact', head: true }),
    supabase.from('exams').select('*', { count: 'exact', head: true }),
    supabase
      .from('audit_logs')
      .select('id, action, resource_type, created_at')
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  const logs = (recentLogs ?? []).slice(0, 5);

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-foreground/15 pb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--role-primary)]">
            Quản trị Nền tảng
          </p>
          <h1 className="text-2xl md:text-3xl font-light tracking-tight">
            Tổng quan Hệ thống
          </h1>
        </div>
        <Link
          href="/admin/users"
          className="metro-tile h-9 px-4 bg-[#5133AB] text-white inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide"
        >
          <Users className="h-4 w-4" />
          Quản lý tài khoản
        </Link>
      </div>

      {/* Flipping Windows 8 Live Tile Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
        <MetroLiveTile
          size="wide"
          color="purple"
          href="/admin/users"
          title="Tài khoản hệ thống"
          subtitle="Super Admin · Teacher · Student"
          metric={usersCount ?? 0}
          icon={<Users className="h-8 w-8" />}
          intervalMs={6200}
          backTitle="Phân quyền 3 vai trò"
          backLines={['Thêm/sửa tài khoản', 'Phân quyền RBAC chặt chẽ']}
        />
        <MetroLiveTile
          color="cyan"
          href="/admin/classes"
          title="Lớp học"
          subtitle="Thành viên & năm học"
          metric={classesCount ?? 0}
          icon={<BookOpen className="h-7 w-7" />}
          intervalMs={7400}
          backTitle="Quản lý lớp"
          backLines={['Thêm học sinh vào lớp', 'Phân công giáo viên']}
        />
        <MetroLiveTile
          color="emerald"
          href="/admin/subjects"
          title="Môn học"
          subtitle="Danh mục môn"
          metric={subjectsCount ?? 0}
          icon={<GraduationCap className="h-7 w-7" />}
          intervalMs={8300}
          backTitle="Danh mục môn học"
          backLines={['Tạo & chỉnh sửa môn', 'Gắn với đề thi']}
        />
        <MetroLiveTile
          color="cobalt"
          href="/admin/exams"
          title="Toàn bộ Đề thi (xem)"
          subtitle="Tổng đề hiện có"
          metric={examsCount ?? 0}
          icon={<ClipboardList className="h-7 w-7" />}
          intervalMs={5900}
          backTitle="Giám sát thi"
          backLines={['Xem toàn bộ bài nộp', 'Kiểm tra mã biên nhận']}
        />
        <MetroLiveTile
          color="crimson"
          href="/admin/audit-logs"
          title="Nhật ký"
          subtitle="Theo dõi hoạt động"
          icon={<FileText className="h-7 w-7" />}
          intervalMs={7800}
          backTitle="Sự kiện gần nhất"
          backLines={logs.length > 0 ? logs.slice(0, 3).map((l) => l.action) : ['Chưa có sự kiện']}
        />
        <MetroLiveTile
          size="wide"
          color="slate"
          href="/admin/audit-logs"
          title="Bảo mật & Hệ thống"
          subtitle="Phân quyền và lưu trữ an toàn"
          icon={<ShieldCheck className="h-8 w-8 text-[#00ABA9]" />}
          intervalMs={9100}
          backTitle="Bảo vệ dữ liệu"
          backLines={['Phân quyền theo vai trò', 'Kiểm tra lịch sử truy cập']}
        />
        <MetroLiveTile
          size="wide"
          color="orange"
          href="/admin/submissions"
          title="Quản lý bài nộp"
          subtitle="Kiểm tra toàn bộ bài nộp học sinh"
          icon={<FileCheck2 className="h-8 w-8" />}
          intervalMs={6800}
          backTitle="Đối chiếu dữ liệu"
          backLines={['Xem chi tiết điểm số', 'Tra cứu lịch sử nộp bài']}
        />
        <MetroLiveTile
          size="wide"
          color="teal"
          href="/admin/classes"
          title="Phân công lớp học"
          subtitle="Quản lý thành viên lớp theo năm học"
          icon={<BookOpen className="h-8 w-8" />}
          intervalMs={8600}
          backTitle="Tổ chức giảng dạy"
          backLines={['Thêm / gỡ thành viên', 'Cập nhật niên khóa']}
        />
      </div>

      {/* Audit Log Flat Feed (strictly capped at max 5 items) */}
      <div className="bg-card border-2 border-border p-4 space-y-2.5">
        <MetroSectionHeader
          title="Hoạt động hệ thống gần đây (tối đa 5)"
          actionLabel="Tất cả nhật ký →"
          actionHref="/admin/audit-logs"
        />
        {logs.length === 0 ? (
          <p className="text-xs text-muted-foreground py-3">Chưa có sự kiện nào được ghi nhận.</p>
        ) : (
          <div className="divide-y divide-border">
            {logs.map((log) => (
              <div key={log.id} className="flex items-center justify-between px-1 py-2 text-sm">
                <span className="font-mono text-xs">{log.action}</span>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-muted-foreground">
                    {new Date(log.created_at).toLocaleString('vi-VN')}
                  </span>
                  <span className="bg-[#5133AB] text-white px-2 py-0.5 text-[11px] font-semibold">
                    {log.resource_type}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
