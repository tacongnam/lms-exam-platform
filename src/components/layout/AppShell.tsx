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
  FileCheck2,
  FilePlus2,
  FileText,
  GraduationCap,
  LayoutGrid,
  ListTodo,
  LogOut,
  Menu,
  Moon,
  Palette,
  Sun,
  Target,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from './ThemeProvider';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/components/ui/button';
import { METRO_ACCENTS, getSavedAccentId, saveAccentId } from '@/lib/local-prefs';
import { EventWelcomePopup } from '@/components/events/EventWelcomePopup';
import type { AppRole } from '@/types/exam';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  tileBg: string;
}

const NAV_BY_ROLE: Record<AppRole, NavItem[]> = {
  student: [
    { label: 'Bắt đầu', href: '/dashboard', icon: LayoutGrid, tileBg: '#008299' },
    { label: 'Events', href: '/events', icon: Trophy, tileBg: '#00ABA9' },
    { label: 'Kỳ thi', href: '/exams', icon: ClipboardList, tileBg: '#0050EF' },
    { label: 'Bài nộp', href: '/submissions', icon: FileCheck2, tileBg: '#008A00' },
    { label: 'Lịch học', href: '/calendar', icon: Calendar, tileBg: '#5133AB' },
  ],
  teacher: [
    { label: 'Bắt đầu', href: '/teacher/dashboard', icon: LayoutGrid, tileBg: '#0050EF' },
    { label: 'Events', href: '/teacher/events', icon: Trophy, tileBg: '#00ABA9' },
    { label: 'Lớp học', href: '/teacher/classes', icon: BookOpen, tileBg: '#008299' },
    { label: 'Đề thi', href: '/teacher/exams', icon: ClipboardList, tileBg: '#5133AB' },
    { label: 'Tạo đề', href: '/teacher/exams/new', icon: FilePlus2, tileBg: '#008A00' },
    { label: 'Chấm bài', href: '/teacher/submissions', icon: CheckSquare, tileBg: '#D24726' },
  ],
  super_admin: [
    { label: 'Tổng quan', href: '/admin/dashboard', icon: LayoutGrid, tileBg: '#5133AB' },
    { label: 'Events', href: '/admin/events', icon: Trophy, tileBg: '#00ABA9' },
    { label: 'Tài khoản', href: '/admin/users', icon: Users, tileBg: '#0050EF' },
    { label: 'Lớp học', href: '/admin/classes', icon: BookOpen, tileBg: '#008299' },
    { label: 'Môn học', href: '/admin/subjects', icon: GraduationCap, tileBg: '#008A00' },
    { label: 'Đề thi', href: '/admin/exams', icon: ClipboardList, tileBg: '#0050EF' },
    { label: 'Bài nộp', href: '/admin/submissions', icon: FileCheck2, tileBg: '#D24726' },
    { label: 'Nhật ký', href: '/admin/audit-logs', icon: FileText, tileBg: '#AC193D' },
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
  const [accentOpen, setAccentOpen] = React.useState(false);
  const [activeAccent, setActiveAccent] = React.useState('cyan');

  React.useEffect(() => {
    const id = window.setTimeout(() => {
      const saved = getSavedAccentId();
      setActiveAccent(saved);
      if (saved) saveAccentId(saved);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  function handleSelectAccent(id: string) {
    setActiveAccent(id);
    saveAccentId(id);
    setAccentOpen(false);
  }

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
      {/* Windows 8 Metro Left Start Rail (flat charcoal, sharp tile buttons) */}
      <aside className="hidden md:flex flex-col w-20 bg-[#1D1D1D] text-white shrink-0 justify-between py-3">
        <div className="space-y-2 flex flex-col items-center">
          <Link
            href={navItems[0].href}
            className="h-12 w-12 bg-[var(--role-primary)] text-white flex items-center justify-center font-bold text-base tracking-tight metro-tile mb-2"
            title="ScholarExam Metro"
          >
            SE
          </Link>

          <nav className="w-full space-y-1 px-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.href === activeItem.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  style={active ? { backgroundColor: item.tileBg } : undefined}
                  className={cn(
                    'metro-tile relative flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-[11px] font-semibold transition-colors',
                    active ? 'text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-center leading-tight">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="px-1.5 flex flex-col items-center">
          <button
            onClick={handleLogout}
            className="metro-tile w-full py-2.5 bg-[#AC193D] hover:bg-[#8E1432] text-white flex flex-col items-center justify-center gap-1 text-[11px] font-semibold"
            title="Đăng xuất"
          >
            <LogOut className="h-4 w-4" />
            <span>Thoát</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-[#1D1D1D] text-white p-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-white/15">
                <span className="font-light text-xl tracking-tight">ScholarExam</span>
                <button onClick={() => setMobileOpen(false)} aria-label="Đóng menu">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="grid grid-cols-2 gap-2">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === activeItem.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      style={{ backgroundColor: active ? item.tileBg : '#2D2D2D' }}
                      className="metro-tile flex flex-col items-start justify-between p-3 min-h-[76px] text-white"
                    >
                      <Icon className="h-5 w-5" />
                      <span className="text-xs font-semibold">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
            <button
              onClick={handleLogout}
              className="metro-tile w-full h-11 bg-[#AC193D] text-white inline-flex items-center justify-center gap-2 text-sm font-semibold"
            >
              <LogOut className="h-4 w-4" />
              <span>Đăng xuất</span>
            </button>
          </aside>
        </div>
      )}

      {/* Main Metro Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-border bg-card px-4 md:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="md:hidden h-9 w-9 border border-border flex items-center justify-center"
              aria-label="Mở menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-light text-lg tracking-tight hidden sm:inline">ScholarExam</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground hidden sm:inline" />
              <span
                className="font-semibold text-sm uppercase tracking-wider truncate"
                style={{ color: activeItem.tileBg }}
              >
                {activeItem.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden lg:inline text-xs text-muted-foreground pr-2">
              {todayDisplay} · <strong className="text-foreground">{ROLE_LABELS[role]}</strong>
            </span>

            {/* Local-only Metro Accent Color Picker */}
            <div className="relative">
              <button
                onClick={() => setAccentOpen((v) => !v)}
                className="h-9 w-9 border border-border bg-card hover:bg-muted flex items-center justify-center"
                title="Đổi màu nhấn (lưu cục bộ)"
                aria-label="Đổi màu nhấn"
              >
                <Palette className="h-4 w-4" />
              </button>
              {accentOpen && (
                <div className="absolute right-0 mt-1 z-40 w-44 bg-card border-2 border-foreground/20 p-2 grid grid-cols-3 gap-1.5">
                  {METRO_ACCENTS.map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => handleSelectAccent(opt.id)}
                      style={{ backgroundColor: opt.hex }}
                      className={cn(
                        'h-9 w-full text-[10px] font-semibold text-white flex items-center justify-center',
                        activeAccent === opt.id && 'ring-2 ring-offset-1 ring-foreground'
                      )}
                      title={opt.label}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={toggleTheme}
              className="h-9 w-9 border border-border bg-card hover:bg-muted flex items-center justify-center"
              title="Đổi Sáng / Tối"
              aria-label="Đổi Sáng / Tối"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="inline-flex items-center gap-2 border border-border bg-card pr-3">
              <span className="h-9 w-9 bg-[var(--role-primary)] text-white flex items-center justify-center text-sm font-bold">
                {userName.slice(0, 1).toUpperCase()}
              </span>
              <span className="text-xs font-semibold hidden sm:inline truncate max-w-[130px]">
                {userName}
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="hidden sm:inline-flex items-center gap-1.5 bg-[#AC193D] hover:bg-[#8E1432] text-white px-3 h-9 text-xs font-semibold"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full px-4 md:px-6 py-5 overflow-y-auto"><EventWelcomePopup role={role} />
          {children}</main>
      </div>
    </div>
  );
}
