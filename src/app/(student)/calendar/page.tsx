'use client';

import * as React from 'react';
import { Calendar as CalendarIcon, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CalendarBoard, type CalendarBoardEvent } from '@/components/calendar/CalendarBoard';
import { useToast } from '@/components/ui/toast';

export default function StudentCalendarPage() {
  const { toast } = useToast();
  const [events, setEvents] = React.useState<CalendarBoardEvent[]>([]);
  const [title, setTitle] = React.useState('');
  const [startsAt, setStartsAt] = React.useState('');

  const ignoreLoadRef = React.useRef(false);

  async function loadEvents() {
    const supabase = createClient();
    const [evRes, exRes] = await Promise.all([
      supabase.from('study_events').select('id, title, event_type, starts_at, ends_at').order('starts_at'),
      supabase.from('exams').select('id, title, open_at, close_at').eq('status', 'published').order('open_at'),
    ]);
    if (evRes.error) {
      toast({ title: 'Không thể tải lịch học', description: evRes.error.message, variant: 'destructive' });
      return;
    }
    if (!ignoreLoadRef.current) {
      const manual = (evRes.data as CalendarBoardEvent[]) ?? [];
      const synced: CalendarBoardEvent[] = (exRes.data ?? []).map((ex) => ({
        id: `exam-${ex.id}`,
        title: `Kỳ thi: ${ex.title}`,
        event_type: 'exam',
        starts_at: ex.open_at,
        ends_at: ex.close_at,
        isExam: true,
      }));
      setEvents(
        [...manual, ...synced].sort(
          (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
        )
      );
    }
  }

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      await loadEvents();
    })();
    return () => { ignoreLoadRef.current = true; };
  }, []);

  async function addEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !startsAt) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const start = new Date(startsAt);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const { error } = await supabase.from('study_events').insert({
      user_id: user.id,
      title: title.trim(),
      event_type: 'personal_study',
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
    });
    if (error) {
      toast({ title: 'Thêm lịch thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    setTitle('');
    setStartsAt('');
    toast({ title: 'Đã thêm sự kiện vào lịch', variant: 'success' });
    loadEvents();
  }

  async function deleteEvent(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from('study_events').delete().eq('id', id);
    if (error) {
      toast({ title: 'Xóa lịch thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    setEvents((prev) => prev.filter((e) => e.id !== id));
    toast({ title: 'Đã xóa sự kiện' });
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <CalendarIcon className="h-5 w-5 text-[#5B46F6]" />
          Lịch học & Kỳ thi
        </h1>
        <p className="text-sm text-muted-foreground">
          Xem lịch theo Tuần, Tháng hoặc Ngày; tự động đồng bộ kỳ thi và lịch tự học cá nhân.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thêm lịch tự học</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addEvent} className="flex flex-wrap gap-2">
            <Input
              className="flex-1 min-w-[200px]"
              placeholder="Tên buổi tự học..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Input type="datetime-local" className="w-56" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            <Button type="submit" className="gap-1">
              <Plus className="h-4 w-4" /> Thêm
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <CalendarBoard events={events} onDeleteEvent={deleteEvent} defaultView="week" />
        </CardContent>
      </Card>
    </div>
  );
}
