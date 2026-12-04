'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface CalendarEvent {
  id: string;
  title: string;
  event_type: 'lesson' | 'tutoring' | 'exam' | 'assignment' | 'personal_study';
  starts_at: string;
  ends_at: string;
  location?: string | null;
}

const EVENT_TYPE_LABELS: Record<CalendarEvent['event_type'], string> = {
  lesson: 'Buổi học',
  tutoring: 'Phụ đạo',
  exam: 'Kỳ thi',
  assignment: 'Hạn bài tập',
  personal_study: 'Tự học',
};

export default function StudentCalendarPage() {
  const { toast } = useToast();
  const [view, setView] = React.useState<'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = React.useState(() => new Date());
  const [events, setEvents] = React.useState<CalendarEvent[]>([]);

  React.useEffect(() => {
    const supabase = createClient();
    Promise.all([
      supabase
        .from('study_events')
        .select('id, title, event_type, starts_at, ends_at, location')
        .order('starts_at', { ascending: true }),
      supabase
        .from('exams')
        .select('id, title, open_at, close_at')
        .eq('status', 'published')
        .order('open_at', { ascending: true }),
    ]).then(([evRes, exRes]) => {
      if (evRes.error) {
        toast({ title: 'Không thể tải lịch học', description: evRes.error.message, variant: 'destructive' });
        return;
      }
      const manual = (evRes.data as CalendarEvent[]) ?? [];
      const syncedExams: CalendarEvent[] = (exRes.data ?? []).map((ex) => ({
        id: `exam-${ex.id}`,
        title: `Kỳ thi: ${ex.title}`,
        event_type: 'exam',
        starts_at: ex.open_at,
        ends_at: ex.close_at,
      }));
      setEvents(
        [...manual, ...syncedExams].sort(
          (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
        )
      );
    });
  }, [toast]);

  function shiftRange(dir: -1 | 1) {
    const next = new Date(anchorDate);
    if (view === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setMonth(next.getMonth() + dir);
    setAnchorDate(next);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Lịch học & Kỳ thi</h1>
          <p className="text-base text-muted-foreground">
            Lịch học chính khóa, phụ đạo, thời gian mở/đóng đề thi và lịch tự học cá nhân.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant={view === 'week' ? 'default' : 'outline'} size="sm" onClick={() => setView('week')}>
            Theo tuần
          </Button>
          <Button variant={view === 'month' ? 'default' : 'outline'} size="sm" onClick={() => setView('month')}>
            Theo tháng
          </Button>
          <Button variant="outline" size="icon" onClick={() => shiftRange(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAnchorDate(new Date())}>
            Hôm nay
          </Button>
          <Button variant="outline" size="icon" onClick={() => shiftRange(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {anchorDate.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })} (
            {view === 'week' ? 'Xem theo tuần' : 'Xem theo tháng'})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {events.length === 0 ? (
            <p className="text-base text-muted-foreground">
              Không có sự kiện nào trong khoảng thời gian này.
            </p>
          ) : (
            events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3.5 text-base"
              >
                <div>
                  <p className="font-medium">{ev.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {new Date(ev.starts_at).toLocaleString('vi-VN')} →{' '}
                    {new Date(ev.ends_at).toLocaleString('vi-VN')}
                    {ev.location ? ` • ${ev.location}` : ''}
                  </p>
                </div>
                <Badge variant="outline">{EVENT_TYPE_LABELS[ev.event_type]}</Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
