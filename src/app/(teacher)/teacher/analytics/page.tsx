'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, BarChart3, CheckCircle2, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface ExamOption {
  id: string;
  title: string;
}

interface QuestionStat {
  questionId: string;
  promptPreview: string;
  type: string;
  maxPoints: number;
  sampleCount: number;
  avgScore: number;
  correctRate: number;
}

interface StudentPulseRow {
  studentId: string;
  name: string;
  attemptsCount: number;
  avgPct: number;
  statusLabel: string;
}

export default function TeacherAnalyticsPage() {
  const { toast } = useToast();
  const [exams, setExams] = React.useState<ExamOption[]>([]);
  const [selectedExamId, setSelectedExamId] = React.useState('');
  const [questionStats, setQuestionStats] = React.useState<QuestionStat[]>([]);
  const [studentPulse, setStudentPulse] = React.useState<StudentPulseRow[]>([]);
  const [dismissedAtRisk, setDismissedAtRisk] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const supabase = createClient();
    Promise.all([
      supabase.from('exams').select('id, title').order('created_at', { ascending: false }),
      supabase
        .from('exam_attempts')
        .select('student_id, status, profiles(full_name), grading_results(percentage)')
        .neq('status', 'in_progress'),
    ]).then(([exRes, attRes]) => {
      setLoading(false);
      if (exRes.error) {
        toast({ title: 'Lỗi tải dữ liệu phân tích', description: exRes.error.message, variant: 'destructive' });
        return;
      }
      const exList = (exRes.data as ExamOption[]) ?? [];
      setExams(exList);
      if (exList[0]) setSelectedExamId(exList[0].id);

      // Compute per-student neutral pulse
      const byStudent = new Map<string, { name: string; pcts: number[]; count: number }>();
      (attRes.data ?? []).forEach((row) => {
        const sid = row.student_id;
        const prof = row.profiles as unknown as { full_name?: string } | null;
        const gr = row.grading_results as unknown as { percentage?: number } | null;
        const cur = byStudent.get(sid) ?? { name: prof?.full_name ?? 'Học sinh', pcts: [], count: 0 };
        cur.count += 1;
        if (gr?.percentage !== undefined) cur.pcts.push(Number(gr.percentage));
        byStudent.set(sid, cur);
      });

      const pulseList: StudentPulseRow[] = Array.from(byStudent.entries()).map(([studentId, v]) => {
        const avg = v.pcts.length > 0 ? v.pcts.reduce((a, b) => a + b, 0) / v.pcts.length : 0;
        let statusLabel = 'Đang tiến bộ';
        if (v.pcts.length === 0) statusLabel = 'Thiếu dữ liệu điểm';
        else if (avg < 50) statusLabel = 'Cần luyện tập thêm';
        else if (avg < 70) statusLabel = 'Cần củng cố thêm';
        return {
          studentId,
          name: v.name,
          attemptsCount: v.count,
          avgPct: Number(avg.toFixed(1)),
          statusLabel,
        };
      });
      setStudentPulse(pulseList);
    });
  }, [toast]);

  React.useEffect(() => {
    if (!selectedExamId) return;
    const supabase = createClient();
    Promise.all([
      supabase
        .from('questions')
        .select('id, prompt_html, type, points, sort_order')
        .eq('exam_id', selectedExamId)
        .order('sort_order'),
      supabase
        .from('exam_attempts')
        .select('id')
        .eq('exam_id', selectedExamId)
        .neq('status', 'in_progress'),
    ]).then(async ([qRes, aRes]) => {
      const attemptIds = (aRes.data ?? []).map((a) => a.id);
      let ansRows: Array<{ question_id: string; final_score: number | null }> = [];
      if (attemptIds.length > 0) {
        const { data } = await supabase
          .from('attempt_answers')
          .select('question_id, final_score')
          .in('attempt_id', attemptIds);
        ansRows = (data as Array<{ question_id: string; final_score: number | null }>) ?? [];
      }

      const stats: QuestionStat[] = (qRes.data ?? []).map((q) => {
        const matching = ansRows.filter((r) => r.question_id === q.id && r.final_score !== null);
        const sampleCount = matching.length;
        const maxPts = Number(q.points ?? 1);
        const avgScore =
          sampleCount > 0
            ? matching.reduce((s, r) => s + Number(r.final_score ?? 0), 0) / sampleCount
            : 0;
        const fullCorrectCount = matching.filter((r) => Number(r.final_score ?? 0) >= maxPts).length;
        const correctRate = sampleCount > 0 ? Math.round((fullCorrectCount / sampleCount) * 100) : 0;
        return {
          questionId: q.id,
          promptPreview: String(q.prompt_html ?? '').replace(/<[^>]+>/g, '').slice(0, 90),
          type: q.type,
          maxPoints: maxPts,
          sampleCount,
          avgScore: Number(avgScore.toFixed(2)),
          correctRate,
        };
      });
      setQuestionStats(stats);
    });
  }, [selectedExamId]);

  const atRiskStudents = studentPulse.filter(
    (s) => s.avgPct > 0 && s.avgPct < 55 && !dismissedAtRisk.includes(s.studentId)
  );
  const classAvg =
    studentPulse.length > 0
      ? (studentPulse.reduce((s, x) => s + x.avgPct, 0) / studentPulse.length).toFixed(1)
      : '—';

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <BarChart3 className="h-6 w-6 text-[var(--role-primary)]" />
          Class Pulse & Phân tích Chất lượng Câu hỏi
        </h1>
        <p className="text-base text-muted-foreground">
          Thống kê từ dữ liệu bài nộp thực tế, phát hiện học sinh cần hỗ trợ theo quy tắc minh bạch.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Điểm trung bình chung</CardTitle>
          </CardHeader>
          <CardContent className="text-3xl font-bold">{classAvg}%</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Học sinh có bài nộp</CardTitle>
          </CardHeader>
          <CardContent className="text-3xl font-bold">{studentPulse.length}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Cảnh báo cần hỗ trợ</CardTitle>
          </CardHeader>
          <CardContent className="text-3xl font-bold text-amber-600">{atRiskStudents.length}</CardContent>
        </Card>
      </div>

      {/* At-risk Student Detection (Rule-based & Neutral) */}
      {atRiskStudents.length > 0 && (
        <Card className="border-amber-400">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
              Gợi ý hỗ trợ học sinh (Điểm trung bình dưới 55%)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {atRiskStudents.map((s) => (
              <div key={s.studentId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-sm">
                <div>
                  <Link href={`/teacher/students/${s.studentId}`} className="font-semibold text-base hover:underline">
                    {s.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    Điểm TB: {s.avgPct}% qua {s.attemptsCount} lượt thi · Trạng thái: {s.statusLabel}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link href={`/teacher/students/${s.studentId}`}>
                    <Button size="sm" variant="outline">Lập kế hoạch hỗ trợ</Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDismissedAtRisk((prev) => [...prev, s.studentId])}
                    className="gap-1"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Đã ghi nhận
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Question Quality Analysis */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-lg">Phân tích chất lượng từng câu hỏi</CardTitle>
          <select
            className="rounded-md border bg-background px-3 py-2 text-sm"
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
          >
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <p className="text-sm text-muted-foreground">Đang tải dữ liệu phân tích...</p>
          ) : questionStats.length === 0 ? (
            <p className="text-sm text-muted-foreground">Đề thi chưa có câu hỏi nào.</p>
          ) : (
            questionStats.map((qs, idx) => (
              <div key={qs.questionId} className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="space-y-1 max-w-xl">
                  <p className="font-semibold">
                    Câu {idx + 1} ({qs.type}) — {qs.promptPreview || '...'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Số bài mẫu hợp lệ: N = {qs.sampleCount} · Điểm TB: {qs.avgScore}/{qs.maxPoints}
                  </p>
                </div>
                {qs.sampleCount === 0 ? (
                  <Badge variant="secondary">Chưa đủ dữ liệu mẫu</Badge>
                ) : (
                  <div className="flex items-center gap-2">
                    <Badge variant={qs.correctRate < 40 ? 'destructive' : qs.correctRate >= 75 ? 'success' : 'outline'}>
                      Tỷ lệ đúng: {qs.correctRate}%
                    </Badge>
                    <Badge variant="secondary">
                      {qs.correctRate >= 75 ? 'Dễ' : qs.correctRate >= 45 ? 'Trung bình' : 'Khó'}
                    </Badge>
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Class Pulse Student Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Tiến độ từng học sinh
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {studentPulse.map((s) => (
            <div key={s.studentId} className="flex items-center justify-between border-b pb-2.5 last:border-0 text-sm">
              <Link href={`/teacher/students/${s.studentId}`} className="font-medium hover:underline">
                {s.name}
              </Link>
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">{s.attemptsCount} lượt thi</span>
                <Badge variant="outline">{s.avgPct}%</Badge>
                <Badge variant="secondary">{s.statusLabel}</Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
