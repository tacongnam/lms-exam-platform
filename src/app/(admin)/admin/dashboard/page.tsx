import Link from 'next/link';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { BentoCard, BentoGrid } from '@/components/ui/object-system';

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

  return (
    <BentoGrid>
      {/* Large Panel: Tổng quan hệ thống */}
      <BentoCard span="lg" tone="surface" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
              QUẢN TRỊ NỀN TẢNG
            </p>
            <h1 className="text-xl font-bold tracking-tight mt-0.5">Tổng quan Hệ thống</h1>
          </div>
          <Link href="/admin/users" className="text-xs font-medium text-[var(--role-primary)] hover:underline">
            Tài khoản →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Link href="/admin/users" className="rounded-2xl border p-3.5 hover:border-[var(--role-primary)]">
            <p className="text-xs text-muted-foreground">Tài khoản</p>
            <p className="text-2xl font-bold mt-1">{usersCount ?? 0}</p>
          </Link>
          <Link href="/admin/classes" className="rounded-2xl border p-3.5 hover:border-[var(--role-primary)]">
            <p className="text-xs text-muted-foreground">Lớp học</p>
            <p className="text-2xl font-bold mt-1">{classesCount ?? 0}</p>
          </Link>
          <Link href="/admin/subjects" className="rounded-2xl border p-3.5 hover:border-[var(--role-primary)]">
            <p className="text-xs text-muted-foreground">Môn học</p>
            <p className="text-2xl font-bold mt-1">{subjectsCount ?? 0}</p>
          </Link>
          <div className="rounded-2xl border p-3.5">
            <p className="text-xs text-muted-foreground">Kỳ thi</p>
            <p className="text-2xl font-bold mt-1">{examsCount ?? 0}</p>
          </div>
        </div>
      </BentoCard>

      {/* Highlight Panel (Violet): Quản lý tài khoản */}
      <BentoCard span="sm" tone="highlight" className="space-y-4 flex flex-col justify-between">
        <div>
          <span className="text-[11px] font-mono uppercase opacity-80">QUẢN LÝ TÀI KHOẢN</span>
          <p className="text-3xl font-bold mt-2">{usersCount ?? 0}</p>
          <p className="text-xs opacity-90 mt-1">Super Admin · Teacher · Student</p>
        </div>
        <Link
          href="/admin/users"
          className="block text-center rounded-full bg-white text-[#0F172A] py-2.5 text-xs font-semibold"
        >
          Thêm / Sửa tài khoản
        </Link>
      </BentoCard>

      {/* Dark Panel: Bảo mật & Supabase Free */}
      <BentoCard span="sm" tone="dark" className="space-y-4 flex flex-col justify-between">
        <div>
          <span className="text-[11px] font-mono uppercase text-zinc-400">KIẾN TRÚC BẢO MẬT</span>
          <p className="text-lg font-semibold mt-2">RLS + IndexedDB</p>
          <p className="text-xs text-zinc-400 mt-1">Không lưu nháp thi lên PostgreSQL</p>
        </div>
        <Link
          href="/admin/audit-logs"
          className="block text-center rounded-full border border-zinc-700 py-2.5 text-xs font-medium text-white hover:bg-zinc-800"
        >
          Xem nhật ký
        </Link>
      </BentoCard>

      {/* Wide Panel: Nhật ký hoạt động gần đây */}
      <BentoCard span="wide" tone="surface" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Hoạt động hệ thống gần đây</h2>
          <Link href="/admin/audit-logs" className="text-xs text-[var(--role-primary)] hover:underline">
            Tất cả nhật ký →
          </Link>
        </div>
        <div className="space-y-2">
          {(recentLogs ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">Chưa có sự kiện nào được ghi nhận.</p>
          ) : (
            (recentLogs ?? []).map((log) => (
              <div key={log.id} className="flex items-center justify-between rounded-2xl border px-4 py-2.5 text-sm">
                <span className="font-mono text-xs">{log.action}</span>
                <span className="rounded-full bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300 px-2.5 py-0.5 text-xs">
                  {log.resource_type}
                </span>
              </div>
            ))
          )}
        </div>
      </BentoCard>

      {/* Medium Panel: Lối tắt quản trị */}
      <BentoCard span="md" tone="surface" className="space-y-3">
        <h2 className="text-sm font-semibold">Lối tắt quản trị</h2>
        <div className="grid gap-2">
          <Link href="/admin/classes" className="rounded-xl border px-3 py-2.5 text-xs font-medium hover:border-[var(--role-primary)]">
            Quản lý Lớp học & Thành viên
          </Link>
          <Link href="/admin/subjects" className="rounded-xl border px-3 py-2.5 text-xs font-medium hover:border-[var(--role-primary)]">
            Quản lý Danh mục Môn học
          </Link>
        </div>
      </BentoCard>
    </BentoGrid>
  );
}
