'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface ClassItem {
  id: string;
  name: string;
  academic_year: string;
}

export default function TeacherClassesPage() {
  const { toast } = useToast();
  const [classes, setClasses] = React.useState<ClassItem[]>([]);
  const [classId, setClassId] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');

  React.useEffect(() => {
    const supabase = createClient();
    supabase
      .from('classes')
      .select('id, name, academic_year')
      .eq('is_archived', false)
      .order('name')
      .then(({ data }) => setClasses((data as ClassItem[]) ?? []));
  }, []);

  async function publishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      toast({ title: 'Vui lòng nhập tiêu đề và nội dung thông báo', variant: 'destructive' });
      return;
    }

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from('announcements').insert({
      author_id: user.id,
      class_id: classId || null,
      title: title.trim(),
      body_html: body.trim(),
    });

    if (error) {
      toast({ title: 'Đăng thông báo thất bại', description: error.message, variant: 'destructive' });
      return;
    }

    toast({ title: 'Đã đăng thông báo thành công', variant: 'success' });
    setTitle('');
    setBody('');
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Quản lý Lớp học & Thông báo</h1>
        <p className="text-sm text-muted-foreground">
          Chọn một lớp để xem danh sách học sinh chi tiết, thêm/xóa học sinh và theo dõi kết quả.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-base">Danh sách lớp học ({classes.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {classes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có lớp học nào.</p>
            ) : (
              classes.map((c) => (
                <Link
                  key={c.id}
                  href={`/teacher/classes/${c.id}`}
                  className="rounded-xl border p-3.5 text-sm flex items-center justify-between hover:border-[var(--role-primary)] transition-colors"
                >
                  <div>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-xs text-muted-foreground">Năm học: {c.academic_year}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--role-primary)]">
                    Chi tiết lớp <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Đăng thông báo lớp học</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={publishAnnouncement} className="space-y-3">
              <select
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                <option value="">Toàn trường (tất cả lớp)</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.academic_year})
                  </option>
                ))}
              </select>
              <Input placeholder="Tiêu đề thông báo" value={title} onChange={(e) => setTitle(e.target.value)} />
              <textarea
                rows={3}
                className="w-full rounded-md border bg-background p-3 text-sm"
                placeholder="Nội dung thông báo..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <Button type="submit" className="w-full">
                Đăng thông báo
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
