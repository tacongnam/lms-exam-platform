import { redirect } from 'next/navigation';
import { Flame, Trophy, CheckCircle2, Clock, Target } from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

function toLocalDateKey(dateInput: string | Date): string {
  const d = new Date(dateInput);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getCurrentWeekDays(): Array<{ label: string; key: string; isToday: boolean }> {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0=CN, 1=T2 ... 6=T7
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMon);

  const labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const todayKey = toLocalDateKey(now);

  return labels.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const key = toLocalDateKey(d);
    return { label, key, isToday: key === todayKey };
  });
}

function computeStreakDays(activeKeys: Set<string>): number {
  if (activeKeys.size === 0) return 0;
  const today = new Date();
  const cursor = new Date(today);
  if (!activeKeys.has(toLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!activeKeys.has(toLocalDateKey(cursor))) return 0;
  }
  let streak = 0;
  while (activeKeys.has(toLocalDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export default async function StudentAnalyticsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: goals }, { data: attempts }, { data: tasks }] = await Promise.all([
    supabase.from('personal_goals').select('*').eq('student_id', user.id).maybeSingle(),
    supabase
      .from('exam_attempts')
      .select(
        'id, status, started_at, submitted_at, exams(title, subjects(name)), grading_results(total_score, max_score, percentage, status)'
      )
      .eq('student_id', user.id)
      .order('submitted_at', { ascending: false }),
    supabase
      .from('study_tasks')
      .select('id, is_completed, completed_at')
      .eq('student_id', user.id),
  ]);

  const completedAttempts = (attempts ?? []).filter((a) => a.status !== 'in_progress');
  const gradedWithScores = completedAttempts.filter((a) => {
    const gr = a.grading_results as unknown as { percentage?: number } | null;
    return gr !== null && gr.percentage !== undefined;
  });

  const percentages = gradedWithScores.map((a) => {
    const gr = a.grading_results as unknown as { percentage: number };
    return Number(gr.percentage);
  });

  const avgPct =
    percentages.length > 0
      ? (percentages.reduce((s, p) => s + p, 0) / percentages.length).toFixed(1)
      : '—';

  const bestPct = percentages.length > 0 ? Math.max(...percentages).toFixed(1) : '—';

  // Total actual time spent on submitted exams
  const totalExamSeconds = completedAttempts.reduce((sum, a) => {
    if (!a.started_at || !a.submitted_at) return sum;
    const diff = Math.max(
      0,
      Math.floor((new Date(a.submitted_at).getTime() - new Date(a.started_at).getTime()) / 1000)
    );
    return sum + diff;
  }, 0);
  const totalExamMinutes = Math.round(totalExamSeconds / 60);

  // Active days from exam submissions + completed tasks
  const activeDateKeys = new Set<string>();
  completedAttempts.forEach((a) => {
    if (a.submitted_at) activeDateKeys.add(toLocalDateKey(a.submitted_at));
  });
  (tasks ?? []).forEach((t) => {
    if (t.is_completed && t.completed_at) activeDateKeys.add(toLocalDateKey(t.completed_at));
  });

  const computedStreak = Math.max(
    computeStreakDays(activeDateKeys),
    goals?.current_streak_days ?? 0
  );
  const weekDays = getCurrentWeekDays();
  const completedTasksCount = (tasks ?? []).filter((t) => t.is_completed).length;

  // Subject accuracy breakdown
  const subjectStats = new Map<string, { count: number; sumPct: number }>();
  gradedWithScores.forEach((a) => {
    const ex = a.exams as unknown as { subjects?: { name?: string } | null } | null;
    const gr = a.grading_results as unknown as { percentage?: number } | null;
    const subjectName = ex?.subjects?.name ?? 'Chung';
    const cur = subjectStats.get(subjectName) ?? { count: 0, sumPct: 0 };
    cur.count += 1;
    cur.sumPct += Number(gr?.percentage ?? 0);
    subjectStats.set(subjectName, cur);
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Thống kê học tập</h1>
        <p className="text-base text-muted-foreground">
          Tổng hợp chính xác kết quả thi, thời gian học, nhiệm vụ hoàn thành và chuỗi học tập mỗi ngày.
        </p>
      </div>

      {/* Duolingo-style Streak Banner */}
      <div className="rounded-3xl border-2 border-amber-400/50 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 text-white p-6 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
              <Flame className="h-10 w-10 text-yellow-200 fill-yellow-200" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-100">
                CHUỖI HỌC TẬP (STREAK)
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-extrabold">{computedStreak}</span>
                <span className="text-lg font-semibold">ngày liên tiếp</span>
              </div>
              <p className="text-sm text-amber-50 mt-0.5">
                {computedStreak > 0
                  ? 'Tuyệt vời! Duy trì làm bài hoặc hoàn thành nhiệm vụ mỗi ngày để giữ lửa.'
                  : 'Hoàn thành 1 bài thi hoặc nhiệm vụ hôm nay để bắt đầu chuỗi lửa mới!'}
              </p>
            </div>
          </div>

          {/* 7-day T2 -> CN Streak Tracker */}
          <div className="flex items-center gap-2.5 bg-black/15 rounded-2xl px-4 py-3">
            {weekDays.map((day) => {
              const active = activeDateKeys.has(day.key);
              return (
                <div key={day.key} className="flex flex-col items-center gap-1.5">
                  <span className="text-xs font-semibold text-amber-100">{day.label}</span>
                  <div
                    className={`h-9 w-9 rounded-full flex items-center justify-center border-2 transition-all ${
                      active
                        ? 'bg-white text-orange-600 border-white shadow-sm'
                        : day.isToday
                        ? 'border-white/90 bg-white/15 text-white'
                        : 'border-white/30 bg-transparent text-white/60'
                    }`}
                  >
                    {active ? <Flame className="h-5 w-5 fill-orange-500 text-orange-500" /> : '·'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Accurate KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-1.5">
              <Target className="h-4 w-4 text-primary" /> Điểm trung bình
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{avgPct}%</p>
            <p className="text-xs text-muted-foreground mt-1">
              Mục tiêu: {goals?.target_exam_score ? `${goals.target_exam_score}%` : 'Chưa đặt'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-1.5">
              <Trophy className="h-4 w-4 text-amber-500" /> Điểm cao nhất
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{bestPct}%</p>
            <p className="text-xs text-muted-foreground mt-1">
              Trên {gradedWithScores.length} bài đã có điểm
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-sky-500" /> Thời gian làm bài
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{totalExamMinutes} phút</p>
            <p className="text-xs text-muted-foreground mt-1">
              {completedAttempts.length} lượt đã nộp bài
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Nhiệm vụ hoàn thành
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">
              {completedTasksCount}/{(tasks ?? []).length}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Theo kế hoạch học tập</p>
          </CardContent>
        </Card>
      </div>

      {/* Subject Breakdown + Recent History */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-lg">Kết quả theo môn học</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {subjectStats.size === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có dữ liệu điểm theo môn.</p>
            ) : (
              Array.from(subjectStats.entries()).map(([subject, stat]) => {
                const avg = Math.round(stat.sumPct / stat.count);
                return (
                  <div key={subject} className="space-y-1.5">
                    <div className="flex justify-between text-sm font-medium">
                      <span>{subject}</span>
                      <span>
                        {avg}% ({stat.count} bài)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--role-primary)]"
                        style={{ width: `${Math.min(100, avg)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-lg">Lịch sử làm bài gần đây</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(attempts ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có lượt thi nào được ghi nhận.</p>
            ) : (
              (attempts ?? []).slice(0, 10).map((a) => {
                const ex = a.exams as unknown as { title?: string } | null;
                const gr = a.grading_results as unknown as {
                  total_score?: number;
                  max_score?: number;
                  percentage?: number;
                } | null;
                return (
                  <div
                    key={a.id}
                    className="flex items-center justify-between border-b pb-2.5 last:border-0 text-sm"
                  >
                    <div>
                      <p className="font-medium text-base">{ex?.title ?? 'Bài thi'}</p>
                      <p className="text-xs text-muted-foreground">
                        {a.submitted_at
                          ? new Date(a.submitted_at).toLocaleString('vi-VN')
                          : 'Đang làm bài'}
                      </p>
                    </div>
                    {gr ? (
                      <Badge variant="success">
                        {gr.total_score}/{gr.max_score} ({gr.percentage}%)
                      </Badge>
                    ) : (
                      <Badge variant="secondary">{a.status.replace('_', ' ')}</Badge>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
