'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Edit3,
  FileCheck2,
  FilePlus2,
  FileText,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelRight,
  Plus,
  Save,
  Sun,
  Target,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from './ThemeProvider';
import { useToast } from '@/components/ui/toast';
import { Button, cn } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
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
    { label: 'Lịch sử nộp bài', href: '/submissions', icon: FileCheck2 },
    { label: 'Thống kê học tập', href: '/analytics', icon: TrendingUp },
  ],
  teacher: [
    { label: 'Trang chủ', href: '/teacher/dashboard', icon: LayoutDashboard },
    { label: 'Lớp học', href: '/teacher/classes', icon: BookOpen },
    { label: 'Quản lý đề thi', href: '/teacher/exams', icon: ClipboardList },
    { label: 'Tạo đề thi mới', href: '/teacher/exams/new', icon: FilePlus2 },
    { label: 'Bài nộp & Chấm bài', href: '/teacher/submissions', icon: CheckSquare },
  ],
  super_admin: [
    { label: 'Tổng quan', href: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'Tài khoản', href: '/admin/users', icon: Users },
    { label: 'Lớp học', href: '/admin/classes', icon: BookOpen },
    { label: 'Môn học', href: '/admin/subjects', icon: GraduationCap },
    { label: 'Lịch sử nộp bài', href: '/admin/submissions', icon: FileCheck2 },
    { label: 'Nhật ký hệ thống', href: '/admin/audit-logs', icon: FileText },
  ],
};

interface QuickTask {
  id: string;
  title: string;
  due_at: string | null;
  is_completed: boolean;
}

interface QuickEvent {
  id: string;
  title: string;
  event_type: string;
  starts_at: string;
  ends_at: string;
  location?: string | null;
  isSyncedExam?: boolean;
}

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

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  // Right utility dock (Google Tasks / Calendar / Goals style for Student)
  const [rightTab, setRightTab] = React.useState<'tasks' | 'calendar' | 'goals' | null>(null);

  // Tasks state
  const [tasks, setTasks] = React.useState<QuickTask[]>([]);
  const [newTaskTitle, setNewTaskTitle] = React.useState('');
  const [newTaskDue, setNewTaskDue] = React.useState('');
  const [editingTaskId, setEditingTaskId] = React.useState<string | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = React.useState('');

  // Calendar state
  const [events, setEvents] = React.useState<QuickEvent[]>([]);
  const [showAddEvent, setShowAddEvent] = React.useState(false);
  const [newEventTitle, setNewEventTitle] = React.useState('');
  const [newEventStart, setNewEventStart] = React.useState('');
  const [newEventEnd, setNewEventEnd] = React.useState('');
  const [newEventType, setNewEventType] = React.useState<'personal_study' | 'lesson' | 'assignment'>('personal_study');

  // Goals state
  const [goalUni, setGoalUni] = React.useState('');
  const [goalMajor, setGoalMajor] = React.useState('');
  const [goalScore, setGoalScore] = React.useState('');
  const [goalStreak, setGoalStreak] = React.useState(0);
  const [savingGoal, setSavingGoal] = React.useState(false);

  const loadRightTab = React.useCallback(
    async (tab: 'tasks' | 'calendar' | 'goals') => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      if (tab === 'tasks') {
        const { data, error } = await supabase
          .from('study_tasks')
          .select('id, title, due_at, is_completed')
          .eq('student_id', user.id)
          .order('is_completed', { ascending: true })
          .order('created_at', { ascending: false })
          .limit(25);
        if (error) {
          toast({ title: 'Không thể tải nhiệm vụ', description: error.message, variant: 'destructive' });
          return;
        }
        setTasks((data as QuickTask[]) ?? []);
      } else if (tab === 'calendar') {
        const [evRes, exRes] = await Promise.all([
          supabase
            .from('study_events')
            .select('id, title, event_type, starts_at, ends_at, location')
            .order('starts_at', { ascending: true })
            .limit(25),
          supabase
            .from('exams')
            .select('id, title, open_at, close_at')
            .eq('status', 'published')
            .order('open_at', { ascending: true })
            .limit(20),
        ]);
        if (evRes.error) {
          toast({ title: 'Không thể tải lịch học', description: evRes.error.message, variant: 'destructive' });
          return;
        }
        const manualEvents: QuickEvent[] = (evRes.data ?? []).map((e) => ({
          id: e.id,
          title: e.title,
          event_type: e.event_type,
          starts_at: e.starts_at,
          ends_at: e.ends_at,
          location: e.location,
          isSyncedExam: false,
        }));
        const examEvents: QuickEvent[] = (exRes.data ?? []).map((ex) => ({
          id: `exam-${ex.id}`,
          title: `Kỳ thi: ${ex.title}`,
          event_type: 'exam',
          starts_at: ex.open_at,
          ends_at: ex.close_at,
          isSyncedExam: true,
        }));
        const merged = [...manualEvents, ...examEvents].sort(
          (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
        );
        setEvents(merged);
      } else if (tab === 'goals') {
        const { data, error } = await supabase
          .from('personal_goals')
          .select('high_school_name, high_school_class, target_university, target_major, target_exam_score, current_streak_days')
          .eq('student_id', user.id)
          .maybeSingle();
        if (error) {
          toast({ title: 'Không thể tải mục tiêu cá nhân', description: error.message, variant: 'destructive' });
          return;
        }
        setGoalUni(data?.high_school_name ?? data?.target_university ?? '');
        setGoalMajor(data?.high_school_class ?? data?.target_major ?? '');
        setGoalScore(data?.target_exam_score ? String(data.target_exam_score) : '');
        setGoalStreak(data?.current_streak_days ?? 0);
      }
    },
    [toast]
  );

  const handleSelectTab = React.useCallback(
    (tab: 'tasks' | 'calendar' | 'goals' | null) => {
      setRightTab(tab);
      if (tab && role === 'student') {
        loadRightTab(tab);
      }
    },
    [role, loadRightTab]
  );

  async function addQuickTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('study_tasks').insert({
      student_id: user.id,
      title: newTaskTitle.trim(),
      due_at: newTaskDue ? new Date(newTaskDue).toISOString() : null,
    });
    if (error) {
      toast({ title: 'Không thể thêm nhiệm vụ', description: error.message, variant: 'destructive' });
      return;
    }
    setNewTaskTitle('');
    setNewTaskDue('');
    toast({ title: 'Đã thêm nhiệm vụ mới', variant: 'success' });
    loadRightTab('tasks');
  }

  async function toggleQuickTask(id: string, current: boolean) {
    const supabase = createClient();
    const { error } = await supabase
      .from('study_tasks')
      .update({
        is_completed: !current,
        completed_at: !current ? new Date().toISOString() : null,
      })
      .eq('id', id);

    if (error) {
      toast({ title: 'Lỗi cập nhật nhiệm vụ', description: error.message, variant: 'destructive' });
      return;
    }
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, is_completed: !current } : t)));
    toast({ title: !current ? 'Đã hoàn thành nhiệm vụ' : 'Đã mở lại nhiệm vụ' });
  }

  async function saveTaskEdit(id: string) {
    if (!editingTaskTitle.trim()) return;
    const supabase = createClient();
    const { error } = await supabase
      .from('study_tasks')
      .update({ title: editingTaskTitle.trim() })
      .eq('id', id);
    if (error) {
      toast({ title: 'Lỗi sửa nhiệm vụ', description: error.message, variant: 'destructive' });
      return;
    }
    setEditingTaskId(null);
    toast({ title: 'Đã cập nhật nhiệm vụ', variant: 'success' });
    loadRightTab('tasks');
  }

  async function deleteQuickTask(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from('study_tasks').delete().eq('id', id);
    if (error) {
      toast({ title: 'Lỗi xóa nhiệm vụ', description: error.message, variant: 'destructive' });
      return;
    }
    setTasks((prev) => prev.filter((t) => t.id !== id));
    toast({ title: 'Đã xóa nhiệm vụ' });
  }

  async function addQuickEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!newEventTitle.trim() || !newEventStart) {
      toast({ title: 'Vui lòng nhập tiêu đề và thời gian bắt đầu', variant: 'destructive' });
      return;
    }
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const startDate = new Date(newEventStart);
    const endDate = newEventEnd ? new Date(newEventEnd) : new Date(startDate.getTime() + 60 * 60 * 1000);
    const { error } = await supabase.from('study_events').insert({
      user_id: user.id,
      title: newEventTitle.trim(),
      event_type: newEventType,
      starts_at: startDate.toISOString(),
      ends_at: endDate.toISOString(),
    });
    if (error) {
      toast({ title: 'Không thể thêm lịch học', description: error.message, variant: 'destructive' });
      return;
    }
    setNewEventTitle('');
    setNewEventStart('');
    setNewEventEnd('');
    setShowAddEvent(false);
    toast({ title: 'Đã thêm sự kiện vào lịch', variant: 'success' });
    loadRightTab('calendar');
  }

  async function deleteQuickEvent(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from('study_events').delete().eq('id', id);
    if (error) {
      toast({ title: 'Không thể xóa sự kiện', description: error.message, variant: 'destructive' });
      return;
    }
    setEvents((prev) => prev.filter((ev) => ev.id !== id));
    toast({ title: 'Đã xóa sự kiện khỏi lịch' });
  }

  async function saveQuickGoal(e: React.FormEvent) {
    e.preventDefault();
    setSavingGoal(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase.from('personal_goals').upsert(
        {
          student_id: user.id,
          high_school_name: goalUni || null,
          high_school_class: goalMajor || null,
          target_exam_score: goalScore ? Number(goalScore) : null,
        },
        { onConflict: 'student_id' }
      );
      if (error) {
        toast({ title: 'Không thể lưu mục tiêu', description: error.message, variant: 'destructive' });
        return;
      }
      toast({ title: 'Đã cập nhật mục tiêu cá nhân', variant: 'success' });
    } finally {
      setSavingGoal(false);
    }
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

  return (
    <div
      data-role={role}
      className="min-h-screen flex bg-[var(--role-background)] text-[var(--role-text)]"
    >
      {/* Left Collapsible Sidebar */}
      <aside
        className={cn(
          'hidden md:flex flex-col border-r bg-card shrink-0 transition-all duration-150',
          collapsed ? 'w-16' : 'w-64'
        )}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b">
          {!collapsed && (
            <Link href={navItems[0].href} className="flex items-center gap-2.5 font-bold text-base">
              <span
                className="h-8 w-8 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: 'var(--role-primary)' }}
              >
                <Home className="h-4 w-4" />
              </span>
              <span>ScholarExam</span>
            </Link>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg border p-1.5 text-muted-foreground hover:text-foreground mx-auto"
            title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== '/teacher/exams' &&
                item.href !== '/dashboard' &&
                pathname.startsWith(item.href + '/'));
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'text-white'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  collapsed && 'justify-center px-0'
                )}
                style={active ? { backgroundColor: 'var(--role-primary)' } : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t space-y-2">
          {!collapsed && <div className="px-2 py-1 text-sm font-medium truncate">{userName}</div>}
          <div className={cn('flex gap-2', collapsed && 'flex-col items-center')}>
            <button
              onClick={toggleTheme}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium hover:bg-muted"
              title="Đổi Sáng / Tối"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {!collapsed && <span>{theme === 'dark' ? 'Sáng' : 'Tối'}</span>}
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center justify-center rounded-xl border p-2 text-muted-foreground hover:text-foreground hover:bg-muted"
              title="Đăng xuất"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-card border-r p-4 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b">
              <span className="font-bold text-base">ScholarExam</span>
              <button onClick={() => setMobileOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 py-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                      active ? 'text-white' : 'text-muted-foreground'
                    )}
                    style={active ? { backgroundColor: 'var(--role-primary)' } : undefined}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden h-14 border-b bg-card px-4 flex items-center justify-between">
          <button onClick={() => setMobileOpen(true)} aria-label="Mở menu">
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-semibold text-sm">{userName}</span>
          <button onClick={toggleTheme}>
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>
        <main className="flex-1 w-full px-5 md:px-8 py-6 overflow-y-auto">{children}</main>
      </div>

      {/* Google Workspace-style Right Utility Dock for Student (Larger icons + Full CRUD in Sidebar) */}
      {role === 'student' && (
        <div className="hidden lg:flex border-l bg-card shrink-0">
          {rightTab && (
            <div className="w-80 sm:w-96 border-r p-5 space-y-4 overflow-y-auto max-h-screen">
              <div className="flex items-center justify-between border-b pb-3">
                <h2 className="font-semibold text-base flex items-center gap-2">
                  <PanelRight className="h-5 w-5 text-[var(--role-primary)]" />
                  {rightTab === 'tasks'
                    ? 'Nhiệm vụ học tập'
                    : rightTab === 'calendar'
                    ? 'Lịch học & Kỳ thi'
                    : 'Mục tiêu cá nhân'}
                </h2>
                <button
                  onClick={() => setRightTab(null)}
                  className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {rightTab === 'tasks' && (
                <div className="space-y-4">
                  <form onSubmit={addQuickTask} className="space-y-2 rounded-xl border bg-muted/20 p-3">
                    <Input
                      placeholder="Thêm nhiệm vụ mới..."
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Input
                        type="date"
                        className="flex-1"
                        value={newTaskDue}
                        onChange={(e) => setNewTaskDue(e.target.value)}
                      />
                      <Button type="submit" size="sm" className="gap-1">
                        <Plus className="h-4 w-4" /> Thêm
                      </Button>
                    </div>
                  </form>

                  <div className="space-y-2">
                    {tasks.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Chưa có nhiệm vụ nào.</p>
                    ) : (
                      tasks.map((t) => (
                        <div key={t.id} className="rounded-xl border p-3 space-y-2">
                          {editingTaskId === t.id ? (
                            <div className="flex gap-1.5">
                              <Input
                                value={editingTaskTitle}
                                onChange={(e) => setEditingTaskTitle(e.target.value)}
                                className="h-8 text-sm"
                              />
                              <Button size="sm" onClick={() => saveTaskEdit(t.id)}>
                                <Save className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setEditingTaskId(null)}>
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-2">
                              <label className="flex items-start gap-2.5 text-sm cursor-pointer flex-1">
                                <input
                                  type="checkbox"
                                  checked={t.is_completed}
                                  onChange={() => toggleQuickTask(t.id, t.is_completed)}
                                  className="mt-1 h-4 w-4"
                                />
                                <div className="min-w-0">
                                  <span className={t.is_completed ? 'line-through text-muted-foreground' : 'font-medium'}>
                                    {t.title}
                                  </span>
                                  {t.due_at && (
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                      Hạn: {new Date(t.due_at).toLocaleDateString('vi-VN')}
                                    </p>
                                  )}
                                </div>
                              </label>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTaskId(t.id);
                                    setEditingTaskTitle(t.title);
                                  }}
                                  className="p-1 text-muted-foreground hover:text-foreground"
                                  title="Sửa nhiệm vụ"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteQuickTask(t.id)}
                                  className="p-1 text-muted-foreground hover:text-destructive"
                                  title="Xóa nhiệm vụ"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {rightTab === 'calendar' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      Tự động đồng bộ kỳ thi & sự kiện cá nhân
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAddEvent((s) => !s)}
                      className="gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm lịch
                    </Button>
                  </div>

                  {showAddEvent && (
                    <form onSubmit={addQuickEvent} className="space-y-2.5 rounded-xl border bg-muted/20 p-3">
                      <Input
                        placeholder="Tên sự kiện / buổi học..."
                        value={newEventTitle}
                        onChange={(e) => setNewEventTitle(e.target.value)}
                      />
                      <select
                        className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                        value={newEventType}
                        onChange={(e) =>
                          setNewEventType(e.target.value as 'personal_study' | 'lesson' | 'assignment')
                        }
                      >
                        <option value="personal_study">Tự học</option>
                        <option value="lesson">Buổi học</option>
                        <option value="assignment">Hạn bài tập</option>
                      </select>
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">Bắt đầu</label>
                        <Input
                          type="datetime-local"
                          value={newEventStart}
                          onChange={(e) => setNewEventStart(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">Kết thúc (tùy chọn)</label>
                        <Input
                          type="datetime-local"
                          value={newEventEnd}
                          onChange={(e) => setNewEventEnd(e.target.value)}
                        />
                      </div>
                      <Button type="submit" size="sm" className="w-full">
                        Lưu sự kiện
                      </Button>
                    </form>
                  )}

                  <div className="space-y-2">
                    {events.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Chưa có lịch học hoặc kỳ thi sắp tới.</p>
                    ) : (
                      events.map((ev) => (
                        <div key={ev.id} className="rounded-xl border p-3 text-sm space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium">{ev.title}</p>
                            {ev.isSyncedExam ? (
                              <Badge variant="secondary" className="text-xs shrink-0">
                                Kỳ thi
                              </Badge>
                            ) : (
                              <button
                                type="button"
                                onClick={() => deleteQuickEvent(ev.id)}
                                className="p-1 text-muted-foreground hover:text-destructive shrink-0"
                                title="Xóa sự kiện"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {new Date(ev.starts_at).toLocaleString('vi-VN')} →{' '}
                            {new Date(ev.ends_at).toLocaleString('vi-VN')}
                          </p>
                          {ev.isSyncedExam && (
                            <Link href="/exams" className="inline-block text-xs text-[var(--role-primary)] hover:underline">
                              Đi tới phòng thi →
                            </Link>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {rightTab === 'goals' && (
                <form onSubmit={saveQuickGoal} className="space-y-3 text-sm">
                  <div className="rounded-xl border bg-muted/20 p-3 flex items-center justify-between">
                    <span className="font-medium">Chuỗi học tập hiện tại</span>
                    <Badge variant="success">{goalStreak} ngày</Badge>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Trường THPT đang học</label>
                    <Input
                      value={goalUni}
                      onChange={(e) => setGoalUni(e.target.value)}
                      placeholder="Ví dụ: THPT Chuyên Hà Nội - Amsterdam"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Lớp</label>
                    <Input
                      value={goalMajor}
                      onChange={(e) => setGoalMajor(e.target.value)}
                      placeholder="Ví dụ: 12A1"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Điểm thi mục tiêu (%)</label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={goalScore}
                      onChange={(e) => setGoalScore(e.target.value)}
                      placeholder="90"
                    />
                  </div>
                  <Button type="submit" className="w-full gap-1.5" disabled={savingGoal}>
                    <Save className="h-4 w-4" />
                    {savingGoal ? 'Đang lưu...' : 'Lưu mục tiêu'}
                  </Button>
                </form>
              )}
            </div>
          )}

          <div className="w-16 flex flex-col items-center py-5 gap-4">
            <button
              onClick={() => handleSelectTab(rightTab === 'tasks' ? null : 'tasks')}
              className={cn(
                'w-12 py-2.5 rounded-2xl flex flex-col items-center gap-1 transition-colors',
                rightTab === 'tasks' ? 'text-white' : 'text-muted-foreground hover:bg-muted'
              )}
              style={rightTab === 'tasks' ? { backgroundColor: 'var(--role-primary)' } : undefined}
              title="Nhiệm vụ học tập"
            >
              <CheckSquare className="h-6 w-6" />
              <span className="text-[10px] font-medium">Nhiệm vụ</span>
            </button>
            <button
              onClick={() => handleSelectTab(rightTab === 'calendar' ? null : 'calendar')}
              className={cn(
                'w-12 py-2.5 rounded-2xl flex flex-col items-center gap-1 transition-colors',
                rightTab === 'calendar' ? 'text-white' : 'text-muted-foreground hover:bg-muted'
              )}
              style={rightTab === 'calendar' ? { backgroundColor: 'var(--role-primary)' } : undefined}
              title="Lịch học & Thi"
            >
              <Calendar className="h-6 w-6" />
              <span className="text-[10px] font-medium">Lịch</span>
            </button>
            <button
              onClick={() => handleSelectTab(rightTab === 'goals' ? null : 'goals')}
              className={cn(
                'w-12 py-2.5 rounded-2xl flex flex-col items-center gap-1 transition-colors',
                rightTab === 'goals' ? 'text-white' : 'text-muted-foreground hover:bg-muted'
              )}
              style={rightTab === 'goals' ? { backgroundColor: 'var(--role-primary)' } : undefined}
              title="Mục tiêu cá nhân"
            >
              <Target className="h-6 w-6" />
              <span className="text-[10px] font-medium">Mục tiêu</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
