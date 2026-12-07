'use client';

import * as React from 'react';
import { CheckCircle2, MessageSquare, Send } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface TeacherQuestionItem {
  id: string;
  student_id: string;
  title: string;
  body: string;
  status: 'open' | 'resolved';
  created_at: string;
  profiles: { full_name: string } | null;
  subjects: { name: string } | null;
  teacher_question_replies: Array<{ id: string; body: string; created_at: string }>;
}

export default function TeacherQAPage() {
  const { toast } = useToast();
  const [questions, setQuestions] = React.useState<TeacherQuestionItem[]>([]);
  const [replyDrafts, setReplyDrafts] = React.useState<Record<string, string>>({});
  const [loading, setLoading] = React.useState(true);

  const ignoreLoadRef = React.useRef(false);

  async function loadQuestions() {
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('teacher_questions')
      .select(
        'id, student_id, title, body, status, created_at, profiles(full_name), subjects(name), teacher_question_replies(id, body, created_at)'
      )
      .order('status', { ascending: true })
      .order('created_at', { ascending: false });
    if (!ignoreLoadRef.current) {
      setLoading(false);
      if (error) {
        toast({ title: 'Lỗi tải câu hỏi học sinh', description: error.message, variant: 'destructive' });
        return;
      }
      setQuestions((data as unknown as TeacherQuestionItem[]) ?? []);
    }
  }

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      await loadQuestions();
    })();
    return () => { ignoreLoadRef.current = true; };
  }, []);

  async function sendReply(q: TeacherQuestionItem, markResolved = false) {
    const text = (replyDrafts[q.id] ?? '').trim();
    if (!text && !markResolved) return;

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    if (text) {
      const { error } = await supabase.from('teacher_question_replies').insert({
        question_id: q.id,
        sender_id: user.id,
        body: text,
      });
      if (error) {
        toast({ title: 'Gửi trả lời thất bại', description: error.message, variant: 'destructive' });
        return;
      }

      // In-app notification for student
      await supabase.from('notifications').insert({
        user_id: q.student_id,
        title: 'Giáo viên đã trả lời câu hỏi của bạn',
        message: `Câu hỏi "${q.title}" vừa có phản hồi mới.`,
        link_url: '/ask-teacher',
      });
    }

    if (markResolved) {
      await supabase.from('teacher_questions').update({ status: 'resolved' }).eq('id', q.id);
    }

    setReplyDrafts((prev) => ({ ...prev, [q.id]: '' }));
    toast({ title: markResolved ? 'Đã trả lời & đánh dấu giải quyết' : 'Đã gửi phản hồi', variant: 'success' });
    loadQuestions();
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <MessageSquare className="h-6 w-6 text-[var(--role-primary)]" />
          Hỏi đáp Học sinh
        </h1>
        <p className="text-base text-muted-foreground">
          Xem và trả lời thắc mắc từ học sinh, gửi thông báo trong ứng dụng khi có phản hồi.
        </p>
      </div>

      {loading ? (
        <p className="text-base text-muted-foreground">Đang tải danh sách câu hỏi...</p>
      ) : questions.length === 0 ? (
        <p className="text-base text-muted-foreground">Chưa có câu hỏi nào từ học sinh.</p>
      ) : (
        <div className="space-y-4">
          {questions.map((q) => (
            <Card key={q.id}>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
                <div>
                  <CardTitle className="text-base">{q.title}</CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {q.profiles?.full_name ?? 'Học sinh'} · {q.subjects?.name ?? 'Chung'} ·{' '}
                    {new Date(q.created_at).toLocaleString('vi-VN')}
                  </p>
                </div>
                <Badge variant={q.status === 'resolved' ? 'success' : 'secondary'}>
                  {q.status === 'resolved' ? 'Đã giải đáp' : 'Đang mở'}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p>{q.body}</p>
                {q.teacher_question_replies.map((r) => (
                  <div key={r.id} className="rounded-xl bg-muted/40 p-3">
                    <p>{r.body}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(r.created_at).toLocaleString('vi-VN')}
                    </p>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2 pt-2">
                  <Input
                    className="flex-1 min-w-[220px]"
                    placeholder="Nhập câu trả lời..."
                    value={replyDrafts[q.id] ?? ''}
                    onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  />
                  <Button size="sm" onClick={() => sendReply(q, false)} className="gap-1">
                    <Send className="h-3.5 w-3.5" /> Trả lời
                  </Button>
                  {q.status !== 'resolved' && (
                    <Button size="sm" variant="outline" onClick={() => sendReply(q, true)} className="gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Đánh dấu xong
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
