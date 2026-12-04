'use client';

import * as React from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface PendingAttempt {
  id: string;
  submitted_at: string;
  exams: { title: string } | null;
  profiles: { full_name: string } | null;
}

export default function TeacherGradingPage() {
  const [attempts, setAttempts] = React.useState<PendingAttempt[]>([]);
  const [selectedAttemptId, setSelectedAttemptId] = React.useState<string | null>(null);
  const [questionId, setQuestionId] = React.useState('');
  const [score, setScore] = React.useState(0);
  const [comment, setComment] = React.useState('');
  const [message, setMessage] = React.useState<string | null>(null);

  async function fetchQueue() {
    const supabase = createClient();
    const { data } = await supabase
      .from('exam_attempts')
      .select('id, submitted_at, exams(title), profiles(full_name)')
      .eq('status', 'awaiting_grading')
      .order('submitted_at', { ascending: true });
    return (data as unknown as PendingAttempt[]) ?? [];
  }

  async function loadQueue() {
    const data = await fetchQueue();
    setAttempts(data);
  }

  React.useEffect(() => {
    fetchQueue().then((data) => {
      setAttempts(data);
    });
  }, []);

  async function submitManualGrade(finalize: boolean) {
    if (!selectedAttemptId || !questionId) return;
    const res = await fetch('/api/grading/manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        attemptId: selectedAttemptId,
        questionId,
        manualScore: score,
        comment,
        finalize,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage(`Đã lưu điểm (${data.totalScore}/${data.maxScore}).`);
      loadQueue();
    } else {
      setMessage(data.error ?? 'Không thể lưu điểm.');
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Hàng đợi Chấm bài thủ công</h1>
        <p className="text-sm text-muted-foreground">
          Chấm bài tự luận, tệp đính kèm và ghi nhận xét cho từng câu hỏi.
        </p>
      </div>

      {message && <div className="rounded bg-muted p-3 text-sm">{message}</div>}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Đang chờ chấm ({attempts.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {attempts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Không có bài thi nào đang chờ chấm.</p>
          ) : (
            attempts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded border p-3 text-sm"
              >
                <div>
                  <p className="font-medium">{a.profiles?.full_name ?? 'Học sinh'}</p>
                  <p className="text-xs text-muted-foreground">{a.exams?.title ?? 'Kỳ thi'}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setSelectedAttemptId(a.id)}>
                  Chấm bài
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {selectedAttemptId && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nhập điểm</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              placeholder="UUID câu hỏi"
              value={questionId}
              onChange={(e) => setQuestionId(e.target.value)}
            />
            <Input
              type="number"
              min={0}
              step={0.5}
              placeholder="Điểm chấm"
              value={score}
              onChange={(e) => setScore(Number(e.target.value))}
            />
            <textarea
              rows={3}
              className="w-full rounded-md border bg-background p-3 text-sm"
              placeholder="Nhận xét / ghi chú chấm bài của giáo viên..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => submitManualGrade(false)}>
                Lưu điểm tạm
              </Button>
              <Button onClick={() => submitManualGrade(true)}>Hoàn tất chấm bài</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
