'use client';

import * as React from 'react';
import { AlertTriangle, Calendar, Plus, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface ScheduleItem {
  id: string;
  title: string;
  schedule_type: 'lesson' | 'consultation' | 'prep' | 'activity' | 'exam';
  starts_at: string;
  ends_at: string;
  notes?: string | null;
  readOnlyExam?: boolean;
}

const TYPE_LABELS: Record<ScheduleItem['schedule_type'], string> = {
  lesson: 'Buổi dạy',
  consultation: 'Tư vấn học sinh',
  prep: 'Soạn bài',
  activity: 'Hoạt động lớp',
  exam: 'Kỳ thi đã xuất bản (Khóa sửa)',
};

export default function TeacherPlannerPage() {
  const { toast } = useToast();
  const [items, setItems] = React.useState<ScheduleItem[]>([]);
  const [title, setTitle] = React.useState('');
  const [type, setType] = React.useState<'lesson' | 'consultation' | 'prep' | 'activity'>('lesson');
  const [startsAt, setStartsAt] = React.useState('');
  const [endsAt, setEndsAt] = React.useState('');

  const ignoreLoadRef = React.useRef(false);

  async function loadSchedules() {
    const supabase = createClient();
    const [schRes, exRes] = await Promise.all([
      supabase.from('teaching_schedules').select('*').order('starts_at', { ascending: true }),
      supabase.from('exams').select('id, title, open_at, close_at').eq('status', 'published'),
    ]);
    if (schRes.error) {
      toast({ title: 'Không thể tải lịch giảng dạy', description: schRes.error.message, variant: 'destructive' });
      return;
    }
    if (!ignoreLoadRef.current) {
      const manual: ScheduleItem[] = (schRes.data ?? []).map((s) => ({
        id: s.id,
        title: s.title,
        schedule_type: s.schedule_type,
        starts_at: s.starts_at,
        ends_at: s.ends_at,
        notes: s.notes,
        readOnlyExam: false,
      }));
      const exams: ScheduleItem[] = (exRes.data ?? []).map((ex) => ({
        id: `exam-${ex.id}`,
        title: `Kỳ thi: ${ex.title}`,
        schedule_type: 'exam',
        starts_at: ex.open_at,
        ends_at: ex.close_at,
        readOnlyExam: true,
      }));
      setItems(
        [...manual, ...exams].sort(
          (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
        )
      );
    }
  }

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      await loadSchedules();
    })();
    return () => { ignoreLoadRef.current = true; };
  }, []);

  async function addSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !startsAt || !endsAt) {
      toast({ title: 'Vui lòng nhập đầy đủ tiêu đề và thời gian', variant: 'destructive' });
      return;
    }
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('teaching_schedules').insert({
      teacher_id: user.id,
      title: title.trim(),
      schedule_type: type,
      starts_at: new Date(startsAt).toISOString(),
      ends_at: new Date(endsAt).toISOString(),
    });
    if (error) {
      toast({ title: 'Không thể thêm lịch', description: error.message, variant: 'destructive' });
      return;
    }
    setTitle('');
    setStartsAt('');
    setEndsAt('');
    toast({ title: 'Đã thêm vào lịch giảng dạy', variant: 'success' });
    loadSchedules();
  }

  async function deleteSchedule(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from('teaching_schedules').delete().eq('id', id);
    if (error) {
      toast({ title: 'Không thể xóa lịch', description: error.message, variant: 'destructive' });
      return;
    }
    setItems((prev) => prev.filter((it) => it.id !== id));
    toast({ title: 'Đã xóa lịch' });
  }

  // Detect overlapping schedules
  const conflictIds = React.useMemo(() => {
    const conflicts = new Set<string>();
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const aStart = new Date(items[i].starts_at).getTime();
        const aEnd = new Date(items[i].ends_at).getTime();
        const bStart = new Date(items[j].starts_at).getTime();
        const bEnd = new Date(items[j].ends_at).getTime();
        if (aStart < bEnd && bStart < aEnd) {
          conflicts.add(items[i].id);
          conflicts.add(items[j].id);
        }
      }
    }
    return conflicts;
  }, [items]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Calendar className="h-6 w-6 text-[var(--role-primary)]" />
          Lịch Giảng dạy (Teaching Planner)
        </h1>
        <p className="text-base text-muted-foreground">
          Quản lý lịch dạy, tư vấn học sinh, soạn bài và tự động cảnh báo trùng lịch với kỳ thi.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Thêm lịch mới</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addSchedule} className="grid gap-3 md:grid-cols-4">
            <Input
              placeholder="Nội dung (vd: Ôn tập Chương 3)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <select
              className="rounded-md border bg-background px-3 py-2 text-sm"
              value={type}
              onChange={(e) => setType(e.target.value as 'lesson' | 'consultation' | 'prep' | 'activity')}
            >
              <option value="lesson">Buổi dạy</option>
              <option value="consultation">Tư vấn học sinh</option>
              <option value="prep">Soạn bài</option>
              <option value="activity">Hoạt động lớp</option>
            </select>
            <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            <div className="flex gap-2">
              <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
              <Button type="submit" className="gap-1 shrink-0">
                <Plus className="h-4 w-4" /> Thêm
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Lịch trình sắp tới ({items.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có lịch nào.</p>
          ) : (
            items.map((it) => {
              const hasConflict = conflictIds.has(it.id);
              return (
                <div
                  key={it.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-sm ${
                    hasConflict ? 'border-amber-400 bg-amber-500/5' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-base">{it.title}</p>
                      {hasConflict && (
                        <Badge variant="destructive" className="gap-1">
                          <AlertTriangle className="h-3 w-3" /> Trùng lịch
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {new Date(it.starts_at).toLocaleString('vi-VN')} →{' '}
                      {new Date(it.ends_at).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{TYPE_LABELS[it.schedule_type]}</Badge>
                    {!it.readOnlyExam && (
                      <Button size="icon" variant="ghost" onClick={() => deleteSchedule(it.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
