'use client';

import * as React from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface QuestionRow {
  id: string;
  title: string;
  body: string;
  status: 'open' | 'resolved';
  created_at: string;
  subjects: { name: string } | null;
  teacher_question_replies: Array<{ id: string; body: string; created_at: string; sender_id: string }>;
}

export default function AskTeacherPage() {
  const { toast } = useToast();
  const [questions, setQuestions] = React.useState<QuestionRow[]>([]);
  const [subjects, setSubjects] = React.useState<Array<{ id: string; name: string }>>([]);
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [subjectId, setSubjectId] = React.useState('');
  const [sending, setSending] = React.useState(false);

  const ignoreLoadRef = React.useRef(false);

  async function loadData() {
    const supabase = createClient();
    const [qRes, sRes] = await Promise.all([
      supabase
        .from('teacher_questions')
        .select('id, title, body, status, created_at, subjects(name), teacher_question_replies(id, body, created_at, sender_id)')
        .order('created_at', { ascending: false }),
      supabase.from('subjects').select('id, name').order('name'),
    ]);
    if (qRes.error) {
      toast({ title: 'Lỗi tải danh sách câu hỏi', description: qRes.error.message, variant: 'destructive' });
      return;
    }
    setQuestions((qRes.data as unknown as QuestionRow[]) ?? []);
    setSubjects(sRes.data ?? []);
  }

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      await loadData();
    })();
    return () => { ignoreLoadRef.current = true; };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      toast({ title: 'Vui lòng nhập tiêu đề và nội dung câu hỏi', variant: 'destructive' });
      return;
    }
    setSending(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase.from('teacher_questions').insert({
        student_id: user.id,
        subject_id: subjectId || null,
        title: title.trim(),
        body: body.trim(),
      });
      if (error) {
        toast({ title: 'Gửi câu hỏi thất bại', description: error.message, variant: 'destructive' });
        return;
      }
      setTitle('');
      setBody('');
      toast({ title: 'Đã gửi câu hỏi tới giáo viên', variant: 'success' });
      loadData();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <MessageSquare className="h-6 w-6 text-[var(--role-primary)]" />
          Hỏi đáp riêng với Giáo viên
        </h1>
        <p className="text-base text-muted-foreground">
          Gửi thắc mắc bài học trực tiếp cho giáo viên và theo dõi phản hồi ngay trong ứng dụng.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Gửi câu hỏi mới</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                className="sm:col-span-2"
                placeholder="Tiêu đề câu hỏi..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
              >
                <option value="">Chọn môn học (tùy chọn)</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              className="w-full rounded-xl border bg-background p-3 text-sm"
              placeholder="Mô tả chi tiết bài tập hoặc kiến thức bạn chưa rõ..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <Button type="submit" disabled={sending} className="gap-1.5">
              <Send className="h-4 w-4" />
              {sending ? 'Đang gửi...' : 'Gửi câu hỏi'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {questions.map((q) => (
          <Card key={q.id}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <CardTitle className="text-base">
                {q.title}{' '}
                {q.subjects?.name && (
                  <span className="text-xs font-normal text-muted-foreground">({q.subjects.name})</span>
                )}
              </CardTitle>
              <Badge variant={q.status === 'resolved' ? 'success' : 'secondary'}>
                {q.status === 'resolved' ? 'Đã giải đáp' : 'Đang chờ'}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>{q.body}</p>
              {(q.teacher_question_replies ?? []).length > 0 && (
                <div className="space-y-2 border-t pt-3">
                  <p className="text-xs font-semibold text-muted-foreground">Phản hồi:</p>
                  {q.teacher_question_replies.map((r) => (
                    <div key={r.id} className="rounded-xl bg-muted/40 p-3">
                      <p>{r.body}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {new Date(r.created_at).toLocaleString('vi-VN')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
