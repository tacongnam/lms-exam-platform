'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  ChevronRight,
  ClipboardList,
  Clock,
  FileCheck2,
  FilePlus2,
  FileText,
  GraduationCap,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  Moon,
  Sun,
  Target,
  Users,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from './ThemeProvider';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/components/ui/button';
import type { AppRole } from '@/types/exam';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_BY_ROLE: Record<AppRole, NavItem[]> = {
  student: [
    { label: 'Trang chủ', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Kỳ thi', href: '/exams', icon: ClipboardList },
    { label: 'Bài nộp', href: '/submissions', icon: FileCheck2 },
    { label: 'Nhiệm vụ', href: '/planner', icon: ListTodo },
    { label: 'Lịch học', href: '/calendar', icon: Calendar },
    { label: 'Mục tiêu', href: '/goals', icon: Target },
  ],
  teacher: [
    { label: 'Trang chủ', href: '/teacher/dashboard', icon: LayoutDashboard },
    { label: 'Lớp học', href: '/teacher/classes', icon: BookOpen },
    { label: 'Đề thi', href: '/teacher/exams', icon: ClipboardList },
    { label: 'Tạo đề', href: '/teacher/exams/new', icon: FilePlus2 },
    { label: 'Chấm bài', href: '/teacher/submissions', icon: CheckSquare },
  ],
  super_admin: [
    { label: 'Tổng quan', href: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'Tài khoản', href: '/admin/users', icon: Users },
    { label: 'Lớp học', href: '/admin/classes', icon: BookOpen },
    { label: 'Môn học', href: '/admin/subjects', icon: GraduationCap },
    { label: 'Bài nộp', href: '/admin/submissions', icon: FileCheck2 },
    { label: 'Nhật ký', href: '/admin/audit-logs', icon: FileText },
  ],
};

const ROLE_LABELS: Record<AppRole, string> = {
  student: 'Học sinh',
  teacher: 'Giáo viên',
  super_admin: 'Quản trị viên',
};

export function AppShell({
  role,
  userName,
  children,
}: {
  role: AppRole;
  userName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [mobileOpen, setMobileOpen] = React.useState(false);

  async function handleLogout() {
    const supabase = createClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast({ title: 'Lỗi đăng xuất', description: error.message, variant: 'destructive' });
      return;
    }
    router.push('/login');
    router.refresh();
  }

  const navItems = NAV_BY_ROLE[role] ?? NAV_BY_ROLE.student;
  const activeItem =
    navItems.find(
      (item) =>
        pathname === item.href ||
        (item.href !== '/teacher/exams' &&
          item.href !== '/dashboard' &&
          pathname.startsWith(item.href + '/'))
    ) ?? navItems[0];

  const todayDisplay = new Date().toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div
      data-role={role}
      className="min-h-screen flex bg-[var(--role-background)] text-[var(--role-text)]"
    >
      {/* Compact Vertical Rail (Icon + Label stacked, 3px left Violet indicator bar matching image_74bb20.png) */}
      <aside className="hidden md:flex flex-col w-24 bg-card border-r shrink-0 justify-between py-5">
        <div className="space-y-6 flex flex-col items-center">
          <Link
            href={navItems[0].href}
            className="h-11 w-11 rounded-2xl bg-[#101828] dark:bg-[#5B46F6] text-white flex items-center justify-center font-extrabold text-sm shadow-sm hover:scale-105 transition-transform"
            title="ScholarExam"
          >
            SE
          </Link>

          <nav className="w-full space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.href === activeItem.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'relative flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-[11px] font-semibold transition-colors',
                    active
                      ? 'text-[#5B46F6] dark:text-[#818CF8]'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#5B46F6] dark:bg-[#818CF8]" />
                  )}
                  <span
                    className={cn(
                      'h-9 w-9 rounded-xl flex items-center justify-center transition-colors',
                      active ? 'bg-[#5B46F6]/10' : 'hover:bg-muted'
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-center leading-tight">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="px-2 flex flex-col items-center gap-2">
          <button
            onClick={handleLogout}
            className="w-full py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors"
            title="Đăng xuất"
          >
            <LogOut className="h-4 w-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-card p-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b">
                <span className="font-bold text-base">ScholarExam</span>
                <button onClick={() => setMobileOpen(false)}>
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === activeItem.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold',
                        active ? 'bg-[#5B46F6]/10 text-[#5B46F6]' : 'text-muted-foreground'
                      )}
                    >
                      <Icon className="h-5 w-5" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
            <button
              onClick={handleLogout}
              className="w-full h-11 rounded-xl bg-rose-50 text-rose-600 inline-flex items-center justify-center gap-2 text-sm font-semibold"
            >
              <LogOut className="h-4 w-4" />
              <span>Đăng xuất</span>
            </button>
          </aside>
        </div>
      )}

      {/* Main White Workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-card md:bg-[var(--role-background)]">
        {/* Clean Top Header Bar (Breadcrumb + Date/Time + Theme Toggle + Profile Pill) */}
        <header className="h-16 border-b bg-card px-5 md:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="md:hidden h-10 w-10 rounded-xl border flex items-center justify-center"
              aria-label="Mở menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground">
              <span>ScholarExam</span>
              <ChevronRight className="h-4 w-4" />
              <span className="font-semibold text-[#5B46F6] dark:text-[#818CF8]">
                {activeItem.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              {todayDisplay}
            </span>
            <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              {ROLE_LABELS[role]}
            </span>

            <button
              onClick={toggleTheme}
              className="h-9 w-9 rounded-full border bg-card hover:bg-muted flex items-center justify-center transition-colors"
              title="Đổi Sáng / Tối"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="inline-flex items-center gap-2.5 rounded-full border bg-card pl-1.5 pr-3.5 py-1 shadow-2xs">
              <span className="h-7 w-7 rounded-full bg-[#5B46F6] text-white flex items-center justify-center text-xs font-bold">
                {userName.slice(0, 1).toUpperCase()}
              </span>
              <span className="text-sm font-semibold hidden sm:inline truncate max-w-[140px]">
                {userName}
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:border-rose-900 dark:text-rose-300 px-3 py-1.5 text-xs font-semibold transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full px-5 md:px-8 py-6 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
