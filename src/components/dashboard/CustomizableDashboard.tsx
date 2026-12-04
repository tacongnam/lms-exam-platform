'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Eye, EyeOff, Flame, SlidersHorizontal } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { createClient } from '@/lib/supabase/client';

export interface DashboardData {
  userId: string;
  studentName: string;
  streakDays: number;
  totalStudyMinutes: number;
  targetUniversity: string | null;
  targetMajor: string | null;
  upcomingExams: Array<{ id: string; title: string; open_at: string; close_at: string }>;
  pendingTasks: Array<{ id: string; title: string; due_at: string | null }>;
  recentResults: Array<{ id: string; examTitle: string; percentage: number }>;
  announcements: Array<{ id: string; title: string; published_at: string }>;
  initialOrder: string[];
  initialHidden: string[];
}

const DEFAULT_WIDGET_ORDER = [
  'upcoming_exams',
  'pending_tasks',
  'learning_progress',
  'recent_results',
  'announcements',
];

const WIDGET_TITLES: Record<string, string> = {
  upcoming_exams: 'Kỳ thi sắp tới',
  pending_tasks: 'Nhiệm vụ học tập chưa hoàn thành',
  learning_progress: 'Tiến độ & Chuỗi ngày học',
  recent_results: 'Kết quả thi gần đây',
  announcements: 'Thông báo mới',
};

export function CustomizableDashboard({ data }: { data: DashboardData }) {
  const [order, setOrder] = React.useState<string[]>(
    data.initialOrder.length > 0 ? data.initialOrder : DEFAULT_WIDGET_ORDER
  );
  const [hidden, setHidden] = React.useState<string[]>(data.initialHidden ?? []);
  const [customizing, setCustomizing] = React.useState(false);

  async function persistPreferences(nextOrder: string[], nextHidden: string[]) {
    const supabase = createClient();
    await supabase
      .from('user_preferences')
      .update({
        dashboard_layout: nextOrder,
        hidden_widgets: nextHidden,
      })
      .eq('user_id', data.userId);
  }

  function moveWidget(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[idx], next[target]] = [next[target], next[idx]];
    setOrder(next);
    persistPreferences(next, hidden);
  }

  function toggleVisibility(id: string) {
    const next = hidden.includes(id) ? hidden.filter((w) => w !== id) : [...hidden, id];
    setHidden(next);
    persistPreferences(order, next);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Xin chào, {data.studentName}</h1>
          <p className="text-sm text-muted-foreground">
            {data.targetUniversity
              ? `Mục tiêu: ${data.targetMajor ?? 'Ngành học'} — ${data.targetUniversity}`
              : 'Theo dõi lớp học, kỳ thi sắp tới và tiến độ học tập của bạn.'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setCustomizing((c) => !c)} className="gap-2">
          <SlidersHorizontal className="h-4 w-4" />
          {customizing ? 'Hoàn tất tùy chỉnh' : 'Tùy chỉnh giao diện'}
        </Button>
      </div>

      {customizing && (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="text-sm">Sắp xếp & Ẩn/Hiện khối thông tin</CardTitle>
            <CardDescription>Thay đổi được lưu tự động vào tùy chọn cá nhân của bạn.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {order.map((id, idx) => {
              const isHidden = hidden.includes(id);
              return (
                <div key={id} className="flex items-center justify-between rounded border px-3 py-2 text-sm">
                  <span>{WIDGET_TITLES[id] ?? id}</span>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" onClick={() => moveWidget(idx, -1)}>
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => moveWidget(idx, 1)}>
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => toggleVisibility(id)}>
                      {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {order
          .filter((id) => !hidden.includes(id))
          .map((id) => {
            if (id === 'learning_progress') {
              return (
                <Card key={id}>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Flame className="h-4 w-4 text-amber-500" />
                      Tiến độ học tập
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Chuỗi ngày học</span>
                      <span className="font-semibold">{data.streakDays} ngày</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Tổng thời gian học</span>
                      <span className="font-semibold">
                        {Math.floor(data.totalStudyMinutes / 60)} giờ {data.totalStudyMinutes % 60} phút
                      </span>
                    </div>
                    <Link href="/analytics" className="block pt-2 text-xs text-primary hover:underline">
                      Xem thống kê chi tiết →
                    </Link>
                  </CardContent>
                </Card>
              );
            }

            if (id === 'upcoming_exams') {
              return (
                <Card key={id}>
                  <CardHeader>
                    <CardTitle>Kỳ thi sắp tới</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {data.upcomingExams.length === 0 ? (
                      <p className="text-muted-foreground">Chưa có kỳ thi nào sắp diễn ra.</p>
                    ) : (
                      data.upcomingExams.map((ex) => (
                        <div key={ex.id} className="flex items-center justify-between border-b pb-2 last:border-0">
                          <span className="font-medium truncate pr-2">{ex.title}</span>
                          <Badge variant="outline">
                            {new Date(ex.open_at).toLocaleDateString('vi-VN')}
                          </Badge>
                        </div>
                      ))
                    )}
                    <Link href="/exams" className="block pt-1 text-xs text-primary hover:underline">
                      Đi tới danh sách kỳ thi →
                    </Link>
                  </CardContent>
                </Card>
              );
            }

            if (id === 'pending_tasks') {
              return (
                <Card key={id}>
                  <CardHeader>
                    <CardTitle>Nhiệm vụ học tập</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {data.pendingTasks.length === 0 ? (
                      <p className="text-muted-foreground">Bạn đã hoàn thành hết nhiệm vụ.</p>
                    ) : (
                      data.pendingTasks.map((t) => (
                        <div key={t.id} className="flex items-center justify-between">
                          <span className="truncate">{t.title}</span>
                          {t.due_at && (
                            <span className="text-xs text-muted-foreground">
                              {new Date(t.due_at).toLocaleDateString('vi-VN')}
                            </span>
                          )}
                        </div>
                      ))
                    )}
                    <Link href="/planner" className="block pt-1 text-xs text-primary hover:underline">
                      Mở kế hoạch học tập →
                    </Link>
                  </CardContent>
                </Card>
              );
            }

            if (id === 'recent_results') {
              return (
                <Card key={id}>
                  <CardHeader>
                    <CardTitle>Kết quả thi gần đây</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {data.recentResults.length === 0 ? (
                      <p className="text-muted-foreground">Chưa có bài thi nào được chấm.</p>
                    ) : (
                      data.recentResults.map((r) => (
                        <div key={r.id} className="flex items-center justify-between">
                          <span className="truncate">{r.examTitle}</span>
                          <Badge variant="success">{r.percentage}%</Badge>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              );
            }

            return (
              <Card key={id}>
                <CardHeader>
                  <CardTitle>Thông báo mới</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {data.announcements.length === 0 ? (
                    <p className="text-muted-foreground">Chưa có thông báo mới.</p>
                  ) : (
                    data.announcements.map((a) => (
                      <div key={a.id} className="border-b pb-2 last:border-0">
                        <p className="font-medium">{a.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(a.published_at).toLocaleDateString('vi-VN')}
                        </p>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          })}
      </div>
    </div>
  );
}
