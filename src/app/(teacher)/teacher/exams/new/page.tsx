'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

export default function NewExamPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [title, setTitle] = React.useState('');
  const [subjects, setSubjects] = React.useState<Array<{ id: string; name: string }>>([]);
  const [classes, setClasses] = React.useState<Array<{ id: string; name: string }>>([]);
  const [subjectId, setSubjectId] = React.useState('');
  const [classId, setClassId] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  React.useEffect(() => {
    const supabase = createClient();
    supabase
      .from('subjects')
      .select('id, name')
      .order('name')
      .then(({ data, error }) => {
        if (error) {
          toast({ title: 'Không thể tải danh sách môn học', description: error.message, variant: 'destructive' });
          return;
        }
        setSubjects(data ?? []);
      });
    supabase
      .from('classes')
      .select('id, name')
      .eq('is_archived', false)
      .order('name')
      .then(({ data, error }) => {
        if (error) {
          toast({ title: 'Không thể tải danh sách lớp học', description: error.message, variant: 'destructive' });
          return;
        }
        setClasses(data ?? []);
      });
  }, [toast]);

  async function handleInitExam(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !subjectId || !classId) {
      toast({ title: 'Vui lòng nhập tên đề thi, chọn môn và lớp', variant: 'destructive' });
      return;
    }

    setCreating(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user) {
        toast({ title: 'Phiên đăng nhập không hợp lệ', description: authError?.message, variant: 'destructive' });
        return;
      }

      const now = new Date();
      const close = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

      const { data: exam, error } = await supabase
        .from('exams')
        .insert({
          title: title.trim(),
          subject_id: subjectId,
          class_id: classId,
          created_by: user.id,
          status: 'draft',
          open_at: now.toISOString(),
          close_at: close.toISOString(),
          duration_minutes: 60,
          max_attempts: 1,
        })
        .select('id')
        .single();

      if (error || !exam) {
        toast({ title: 'Không thể khởi tạo đề thi', description: error?.message, variant: 'destructive' });
        return;
      }

      const { error: secError } = await supabase.from('exam_sections').insert({
        exam_id: exam.id,
        title: 'Phần 1',
        description: 'Phần câu hỏi chính',
        weight: 1,
        sort_order: 0,
      });

      if (secError) {
        toast({ title: 'Tạo đề thi thành công nhưng lỗi tạo phần mặc định', description: secError.message, variant: 'destructive' });
      } else {
        toast({ title: 'Đã tạo đề thi mới' });
      }

      router.replace(`/teacher/exams/${exam.id}/edit`);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto py-8">
      <Card>
        <CardHeader>
          <CardTitle>Khởi tạo Đề thi mới</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleInitExam} className="space-y-4">
            <div>
              <label className="text-sm font-medium">Tên đề thi</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Kiểm tra giữa kỳ Giải tích 12"
                required
              />
            </div>
            <div>
              <label className="text-sm font-medium">Môn học</label>
              <select
                className="w-full rounded-md border bg-background px-3 py-2 text-base"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                required
              >
                <option value="">Chọn môn học...</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium">Lớp áp dụng</label>
              <select
                className="w-full rounded-md border bg-background px-3 py-2 text-base"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                required
              >
                <option value="">Chọn lớp học...</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" className="w-full" disabled={creating}>
              {creating ? 'Đang mở Exam Builder...' : 'Tạo & Mở Exam Builder'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
