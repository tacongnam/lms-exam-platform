'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Lock, Plus, Target, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface ProfileInfo {
  id: string;
  full_name: string;
  email: string;
  student_code: string | null;
}

interface AttemptRow {
  id: string;
  status: string;
  submitted_at: string | null;
  exams: { title: string; subjects: { name: string } | null } | null;
  grading_results: { total_score: number; max_score: number; percentage: number } | null;
}

interface PrivateNote {
  id: string;
  note: string;
  created_at: string;
}

interface InterventionPlan {
  id: string;
  topic: string;
  difficulty_description: string | null;
  learning_objective: string;
  assigned_activities: string | null;
  target_date: string | null;
  status: 'active' | 'in_progress' | 'completed' | 'dismissed';
}

export default function TeacherStudentProfilePage() {
  const { studentId } = useParams<{ studentId: string }>();
  const { toast } = useToast();

  const [loading, setLoading] = React.useState(true);
  const [student, setStudent] = React.useState<ProfileInfo | null>(null);
  const [attempts, setAttempts] = React.useState<AttemptRow[]>([]);
  const [notes, setNotes] = React.useState<PrivateNote[]>([]);
  const [plans, setPlans] = React.useState<InterventionPlan[]>([]);

  const [newNote, setNewNote] = React.useState('');
  const [planTopic, setPlanTopic] = React.useState('');
  const [planObjective, setPlanObjective] = React.useState('');
  const [planActivities, setPlanActivities] = React.useState('');
  const [planDate, setPlanDate] = React.useState('');

  const ignoreLoadRef = React.useRef(false);

  async function loadAll() {
    setLoading(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [profRes, attRes, noteRes, planRes] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, student_code').eq('id', studentId).single(),
      supabase
        .from('exam_attempts')
        .select('id, status, submitted_at, exams(title, subjects(name)), grading_results(total_score, max_score, percentage)')
        .eq('student_id', studentId)
        .order('submitted_at', { ascending: false })
        .limit(20),
      supabase
        .from('teacher_private_notes')
        .select('id, note, created_at')
        .eq('student_id', studentId)
        .eq('teacher_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('student_intervention_plans')
        .select('id, topic, difficulty_description, learning_objective, assigned_activities, target_date, status')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false }),
    ]);

    if (!ignoreLoadRef.current) {
      setLoading(false);
      if (profRes.error) {
        toast({ title: 'Không thể tải hồ sơ học sinh', description: profRes.error.message, variant: 'destructive' });
        return;
      }
      setStudent(profRes.data as ProfileInfo);
      setAttempts((attRes.data as unknown as AttemptRow[]) ?? []);
      setNotes((noteRes.data as PrivateNote[]) ?? []);
      setPlans((planRes.data as InterventionPlan[]) ?? []);
    }
  }

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      await loadAll();
    })();
    return () => { ignoreLoadRef.current = true; };
  }, [studentId]);

  async function addPrivateNote(e: React.FormEvent) {
    e.preventDefault();
    if (!newNote.trim()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('teacher_private_notes').insert({
      student_id: studentId,
      teacher_id: user.id,
      note: newNote.trim(),
    });
    if (error) {
      toast({ title: 'Lỗi lưu ghi chú riêng', description: error.message, variant: 'destructive' });
      return;
    }
    setNewNote('');
    toast({ title: 'Đã lưu ghi chú riêng của giáo viên', variant: 'success' });
    loadAll();
  }

  async function deletePrivateNote(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from('teacher_private_notes').delete().eq('id', id);
    if (error) {
      toast({ title: 'Lỗi xóa ghi chú', description: error.message, variant: 'destructive' });
      return;
    }
    setNotes((prev) => prev.filter((n) => n.id !== id));
    toast({ title: 'Đã xóa ghi chú' });
  }

  async function addInterventionPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!planTopic.trim() || !planObjective.trim()) {
      toast({ title: 'Vui lòng nhập chủ đề và mục tiêu hỗ trợ', variant: 'destructive' });
      return;
    }
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('student_intervention_plans').insert({
      student_id: studentId,
      teacher_id: user.id,
      topic: planTopic.trim(),
      learning_objective: planObjective.trim(),
      assigned_activities: planActivities.trim() || null,
      target_date: planDate || null,
      status: 'active',
    });
    if (error) {
      toast({ title: 'Không thể tạo kế hoạch hỗ trợ', description: error.message, variant: 'destructive' });
      return;
    }
    setPlanTopic('');
    setPlanObjective('');
    setPlanActivities('');
    setPlanDate('');
    toast({ title: 'Đã tạo kế hoạch hỗ trợ học tập', variant: 'success' });
    loadAll();
  }

  async function updatePlanStatus(id: string, status: InterventionPlan['status']) {
    const supabase = createClient();
    const { error } = await supabase.from('student_intervention_plans').update({ status }).eq('id', id);
    if (error) {
      toast({ title: 'Lỗi cập nhật trạng thái', description: error.message, variant: 'destructive' });
      return;
    }
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    toast({ title: 'Đã cập nhật tiến độ kế hoạch' });
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <Link href="/teacher/classes" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Quay lại danh sách lớp
        </Link>
        <h1 className="text-2xl font-bold tracking-tight mt-1">
          Hồ sơ học tập: {student?.full_name ?? 'Đang tải...'}
        </h1>
        {student && (
          <p className="text-sm text-muted-foreground">
            {student.email} {student.student_code ? `· Mã HS: ${student.student_code}` : ''}
          </p>
        )}
      </div>

      {loading ? (
        <p className="text-base text-muted-foreground">Đang tải hồ sơ học sinh...</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Lịch sử thi */}
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="text-lg">Lịch sử kiểm tra ({attempts.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {attempts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Học sinh chưa có lượt thi nào.</p>
              ) : (
                attempts.map((a) => (
                  <div key={a.id} className="flex items-center justify-between rounded-xl border p-3 text-sm">
                    <div>
                      <p className="font-semibold">{a.exams?.title ?? 'Kỳ thi'}</p>
                      <p className="text-xs text-muted-foreground">
                        {a.exams?.subjects?.name ?? 'Chung'} ·{' '}
                        {a.submitted_at ? new Date(a.submitted_at).toLocaleString('vi-VN') : 'Đang làm'}
                      </p>
                    </div>
                    {a.grading_results ? (
                      <Badge variant="success">
                        {a.grading_results.total_score}/{a.grading_results.max_score} ({a.grading_results.percentage}%)
                      </Badge>
                    ) : (
                      <Badge variant="secondary">{a.status}</Badge>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Ghi chú riêng của Giáo viên */}
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-600" />
                Ghi chú riêng của giáo viên (Học sinh không thấy)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addPrivateNote} className="flex gap-2">
                <Input
                  placeholder="Nhập ghi chú theo dõi riêng..."
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                />
                <Button type="submit" size="sm" className="gap-1">
                  <Plus className="h-4 w-4" /> Lưu
                </Button>
              </form>
              <div className="space-y-2">
                {notes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Chưa có ghi chú riêng nào.</p>
                ) : (
                  notes.map((n) => (
                    <div key={n.id} className="flex items-start justify-between gap-2 rounded-xl border bg-amber-500/5 p-3 text-sm">
                      <div>
                        <p>{n.note}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {new Date(n.created_at).toLocaleString('vi-VN')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deletePrivateNote(n.id)}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Kế hoạch hỗ trợ học tập (Intervention Plan) */}
          <Card className="lg:col-span-12">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Target className="h-5 w-5 text-primary" />
                Kế hoạch hỗ trợ cá nhân (Intervention Plan)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <form onSubmit={addInterventionPlan} className="grid gap-3 md:grid-cols-4 rounded-xl border bg-muted/20 p-4">
                <Input
                  placeholder="Chủ đề cần hỗ trợ (vd: Tích phân)"
                  value={planTopic}
                  onChange={(e) => setPlanTopic(e.target.value)}
                />
                <Input
                  placeholder="Mục tiêu cần đạt..."
                  value={planObjective}
                  onChange={(e) => setPlanObjective(e.target.value)}
                />
                <Input
                  placeholder="Bài tập / hoạt động giao thêm..."
                  value={planActivities}
                  onChange={(e) => setPlanActivities(e.target.value)}
                />
                <div className="flex gap-2">
                  <Input type="date" value={planDate} onChange={(e) => setPlanDate(e.target.value)} />
                  <Button type="submit" className="shrink-0">
                    Tạo kế hoạch
                  </Button>
                </div>
              </form>

              <div className="space-y-2.5">
                {plans.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Chưa có kế hoạch hỗ trợ nào.</p>
                ) : (
                  plans.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
                      <div className="space-y-1">
                        <p className="font-semibold text-base">{p.topic} — {p.learning_objective}</p>
                        {p.assigned_activities && (
                          <p className="text-muted-foreground">Hoạt động giao: {p.assigned_activities}</p>
                        )}
                        {p.target_date && (
                          <p className="text-xs text-muted-foreground">
                            Mục tiêu hoàn thành: {new Date(p.target_date).toLocaleDateString('vi-VN')}
                          </p>
                        )}
                      </div>
                      <select
                        className="rounded-md border bg-background px-3 py-1.5 text-sm"
                        value={p.status}
                        onChange={(e) => updatePlanStatus(p.id, e.target.value as InterventionPlan['status'])}
                      >
                        <option value="active">Đang mở</option>
                        <option value="in_progress">Đang thực hiện</option>
                        <option value="completed">Hoàn thành</option>
                        <option value="dismissed">Đóng</option>
                      </select>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
