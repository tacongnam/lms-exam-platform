'use client';

import * as React from 'react';
import { BookMarked, CheckCircle2, Clock, Eye, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MathContent } from '@/components/exam-workspace/MathContent';
import {
  ReadableAnswerCard,
  buildCorrectPayload,
  type ReadableOptionItem,
} from '@/components/exam-workspace/ReadableAnswerCard';
import { useToast } from '@/components/ui/toast';

interface MistakeItem {
  id: string;
  exam_id: string;
  question_id: string;
  student_answer: Record<string, unknown>;
  personal_note: string;
  is_understood: boolean;
  interval_days: number;
  next_review_at: string;
  last_reviewed_at: string | null;
  canRevealAnswer: boolean;
  exams: { title: string; subjects: { name: string } | null } | null;
  questions: {
    id: string;
    type: string;
    prompt_html: string;
    explanation_html: string | null;
    answer_key: Record<string, unknown> | null;
    question_options: ReadableOptionItem[];
  } | null;
}

export default function MistakeNotebookPage() {
  const { toast } = useToast();
  const [items, setItems] = React.useState<MistakeItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [revealedIds, setRevealedIds] = React.useState<Record<string, boolean>>({});
  const [notesDraft, setNotesDraft] = React.useState<Record<string, string>>({});

  const ignoreLoadRef = React.useRef(false);

  async function loadItems() {
    setLoading(true);
    try {
      const res = await fetch('/api/mistakes');
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Lỗi tải Sổ lỗi sai', description: data.error, variant: 'destructive' });
        return;
      }
      if (!ignoreLoadRef.current) {
        const list = (data.items as MistakeItem[]) ?? [];
        setItems(list);
        const map: Record<string, string> = {};
        list.forEach((it) => {
          map[it.id] = it.personal_note ?? '';
        });
        setNotesDraft(map);
      }
    } finally {
      if (!ignoreLoadRef.current) {
        setLoading(false);
      }
    }
  }

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      await loadItems();
    })();
    return () => { ignoreLoadRef.current = true; };
  }, []);

  async function rateReview(id: string, rating: 'again' | 'hard' | 'good' | 'easy') {
    const res = await fetch('/api/mistakes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mistakeId: id, rating }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: 'Không thể cập nhật lịch ôn tập', description: data.error, variant: 'destructive' });
      return;
    }
    toast({
      title: 'Đã lên lịch ôn tập tiếp theo',
      description: `Lần ôn tiếp theo sau ${data.interval_days} ngày`,
      variant: 'success',
    });
    loadItems();
  }

  async function saveNoteAndStatus(id: string, isUnderstood?: boolean) {
    const res = await fetch('/api/mistakes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mistakeId: id,
        personalNote: notesDraft[id] ?? '',
        isUnderstood,
      }),
    });
    if (!res.ok) {
      toast({ title: 'Lưu ghi chú thất bại', variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã lưu ghi chú vào Sổ lỗi sai', variant: 'success' });
    loadItems();
  }

  const now = new Date();
  const dueToday = items.filter((it) => !it.is_understood && new Date(it.next_review_at) <= now);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BookMarked className="h-6 w-6 text-[var(--role-primary)]" />
            Sổ lỗi sai & Ôn tập ngắt quãng (Spaced Repetition)
          </h1>
          <p className="text-base text-muted-foreground">
            Lưu lại các câu trả lời sai từ bài thi, ghi chú cá nhân và ôn tập theo lịch thông minh.
          </p>
        </div>
        <Badge variant="outline" className="text-sm px-3 py-1">
          Cần ôn hôm nay: {dueToday.length} câu
        </Badge>
      </div>

      {loading ? (
        <p className="text-base text-muted-foreground">Đang tải Sổ lỗi sai...</p>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center space-y-2">
            <p className="text-base font-medium">Sổ lỗi sai của bạn đang trống.</p>
            <p className="text-sm text-muted-foreground">
              Mở trang xem lại kết quả bài thi trong Lịch sử nộp bài và bấm &ldquo;Lưu vào Sổ lỗi sai&rdquo; ở những câu cần ôn tập.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((it) => {
            const q = it.questions;
            const opts = q?.question_options ?? [];
            const isDue = !it.is_understood && new Date(it.next_review_at) <= now;
            const revealed = Boolean(revealedIds[it.id]);
            const correctPayload =
              it.canRevealAnswer && q ? buildCorrectPayload(q.type, q.answer_key, opts) : null;

            return (
              <Card key={it.id} className={isDue ? 'border-amber-400' : ''}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="text-base">
                      {it.exams?.title ?? 'Kỳ thi'} · {it.exams?.subjects?.name ?? 'Chung'}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      Ôn tiếp theo: {new Date(it.next_review_at).toLocaleDateString('vi-VN')} (chu kỳ {it.interval_days} ngày)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {it.is_understood ? (
                      <Badge variant="success">Đã hiểu</Badge>
                    ) : isDue ? (
                      <Badge variant="destructive">Đến hạn ôn tập</Badge>
                    ) : (
                      <Badge variant="secondary">Đã lên lịch</Badge>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => saveNoteAndStatus(it.id, !it.is_understood)}
                      className="gap-1"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {it.is_understood ? 'Ôn lại' : 'Đánh dấu đã hiểu'}
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <MathContent html={q?.prompt_html ?? ''} />

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setRevealedIds((prev) => ({ ...prev, [it.id]: !prev[it.id] }))}
                      className="gap-1.5"
                    >
                      <Eye className="h-4 w-4" />
                      {revealed ? 'Ẩn bài làm & đáp án' : 'Xem bài làm & đáp án'}
                    </Button>
                  </div>

                  {revealed && (
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-xl border bg-muted/25 p-4 space-y-2">
                        <p className="text-xs font-semibold uppercase text-muted-foreground">Bài làm cũ của bạn</p>
                        <ReadableAnswerCard
                          type={q?.type ?? ''}
                          payload={it.student_answer}
                          options={opts}
                          tone="student"
                        />
                      </div>
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
                        <p className="text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                          Đáp án đúng
                        </p>
                        {it.canRevealAnswer && correctPayload ? (
                          <ReadableAnswerCard
                            type={q?.type ?? ''}
                            payload={correctPayload}
                            options={opts}
                            tone="correct"
                          />
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            Đề thi chưa đến thời điểm công bố đáp án.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 items-center">
                    <textarea
                      rows={2}
                      className="flex-1 min-w-[240px] rounded-xl border bg-background p-2.5 text-sm"
                      placeholder="Ghi chú cách giải hoặc lỗi cần tránh..."
                      value={notesDraft[it.id] ?? ''}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({ ...prev, [it.id]: e.target.value }))
                      }
                    />
                    <Button size="sm" variant="outline" onClick={() => saveNoteAndStatus(it.id)}>
                      Lưu ghi chú
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
                    <span className="text-xs font-medium text-muted-foreground mr-1 flex items-center gap-1">
                      <RotateCcw className="h-3.5 w-3.5" /> Đánh giá mức độ nhớ:
                    </span>
                    <Button size="sm" variant="destructive" onClick={() => rateReview(it.id, 'again')}>
                      Làm lại (1 ngày)
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => rateReview(it.id, 'hard')}>
                      Khó
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => rateReview(it.id, 'good')}>
                      Tốt
                    </Button>
                    <Button size="sm" variant="default" onClick={() => rateReview(it.id, 'easy')}>
                      Dễ
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
