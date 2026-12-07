'use client';

import * as React from 'react';
import { Coffee, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface FocusSession {
  id: string;
  duration_minutes: number;
  break_minutes: number;
  mode: 'focus' | 'break';
  completed_at: string;
}

export default function FocusModePage() {
  const { toast } = useToast();
  const [focusMinutes, setFocusMinutes] = React.useState(25);
  const [breakMinutes, setBreakMinutes] = React.useState(5);
  const [mode, setMode] = React.useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = React.useState(25 * 60);
  const [running, setRunning] = React.useState(false);
  const [sessions, setSessions] = React.useState<FocusSession[]>([]);

  const ignoreLoadRef = React.useRef(false);

  async function loadSessions() {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('study_sessions')
      .select('id, duration_minutes, break_minutes, mode, completed_at')
      .order('completed_at', { ascending: false })
      .limit(20);
    if (error) {
      toast({ title: 'Không thể tải lịch sử tập trung', description: error.message, variant: 'destructive' });
      return;
    }
    if (!ignoreLoadRef.current) {
      setSessions((data as FocusSession[]) ?? []);
    }
  }

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      await loadSessions();
    })();
    return () => { ignoreLoadRef.current = true; };
  }, []);

  const recordCompletedSession = React.useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('study_sessions').insert({
      student_id: user.id,
      duration_minutes: mode === 'focus' ? focusMinutes : breakMinutes,
      break_minutes: breakMinutes,
      mode,
    });
    if (error) {
      toast({ title: 'Lỗi lưu phiên học tập trung', description: error.message, variant: 'destructive' });
      return;
    }
    toast({
      title: mode === 'focus' ? 'Hoàn thành phiên tập trung!' : 'Hết giờ nghỉ giải lao',
      description: `Đã ghi nhận ${mode === 'focus' ? focusMinutes : breakMinutes} phút.`,
      variant: 'success',
    });
    loadSessions();
  }, [mode, focusMinutes, breakMinutes, toast, loadSessions]);

  React.useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          recordCompletedSession();
          const nextMode = mode === 'focus' ? 'break' : 'focus';
          setMode(nextMode);
          return (nextMode === 'focus' ? focusMinutes : breakMinutes) * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running, mode, focusMinutes, breakMinutes, recordCompletedSession]);

  function resetTimer(nextMode: 'focus' | 'break' = mode) {
    setRunning(false);
    setMode(nextMode);
    setSecondsLeft((nextMode === 'focus' ? focusMinutes : breakMinutes) * 60);
  }

  const todayStr = new Date().toDateString();
  const todayFocusMins = sessions
    .filter((s) => s.mode === 'focus' && new Date(s.completed_at).toDateString() === todayStr)
    .reduce((sum, s) => sum + s.duration_minutes, 0);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Chế độ Tập trung (Focus Mode)</h1>
          <p className="text-base text-muted-foreground">
            Không gian học tập tối giản với đồng hồ Pomodoro, không thông báo gây xao nhãng.
          </p>
        </div>
        <Badge variant="secondary" className="text-sm px-3.5 py-1.5">
          Hôm nay: {todayFocusMins} phút tập trung
        </Badge>
      </div>

      <Card className="text-center py-8">
        <CardContent className="space-y-6">
          <div className="flex justify-center gap-2">
            <Button
              type="button"
              variant={mode === 'focus' ? 'default' : 'outline'}
              onClick={() => resetTimer('focus')}
              className="gap-1.5"
            >
              <Timer className="h-4 w-4" /> Tập trung ({focusMinutes}p)
            </Button>
            <Button
              type="button"
              variant={mode === 'break' ? 'default' : 'outline'}
              onClick={() => resetTimer('break')}
              className="gap-1.5"
            >
              <Coffee className="h-4 w-4" /> Nghỉ ngơi ({breakMinutes}p)
            </Button>
          </div>

          <div className="text-6xl md:text-7xl font-mono font-bold tracking-wider">
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </div>

          <div className="flex justify-center gap-3">
            <Button size="lg" onClick={() => setRunning((r) => !r)} className="gap-2 px-8">
              {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
              {running ? 'Tạm dừng' : 'Bắt đầu'}
            </Button>
            <Button size="lg" variant="outline" onClick={() => resetTimer(mode)} className="gap-2">
              <RotateCcw className="h-5 w-5" /> Đặt lại
            </Button>
          </div>

          <div className="flex flex-wrap justify-center gap-6 pt-4 border-t text-sm">
            <label className="flex items-center gap-2">
              <span>Thời gian học:</span>
              <select
                className="rounded-md border bg-background px-2.5 py-1"
                value={focusMinutes}
                disabled={running}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFocusMinutes(val);
                  if (mode === 'focus') setSecondsLeft(val * 60);
                }}
              >
                <option value={15}>15 phút</option>
                <option value={25}>25 phút</option>
                <option value={45}>45 phút</option>
                <option value={60}>60 phút</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span>Nghỉ giải lao:</span>
              <select
                className="rounded-md border bg-background px-2.5 py-1"
                value={breakMinutes}
                disabled={running}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setBreakMinutes(val);
                  if (mode === 'break') setSecondsLeft(val * 60);
                }}
              >
                <option value={5}>5 phút</option>
                <option value={10}>10 phút</option>
                <option value={15}>15 phút</option>
              </select>
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Lịch sử phiên tập trung gần đây</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có phiên học nào được ghi nhận.</p>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm">
                <span className="font-medium">
                  {s.mode === 'focus' ? 'Phiên tập trung' : 'Nghỉ giải lao'} · {s.duration_minutes} phút
                </span>
                <span className="text-xs text-muted-foreground">
                  {new Date(s.completed_at).toLocaleString('vi-VN')}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
