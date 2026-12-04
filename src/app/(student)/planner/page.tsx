'use client';

import * as React from 'react';
import { Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface StudyTask {
  id: string;
  title: string;
  due_at: string | null;
  is_completed: boolean;
  priority: string;
}

export default function StudyPlannerPage() {
  const { toast } = useToast();
  const [tasks, setTasks] = React.useState<StudyTask[]>([]);
  const [newTitle, setNewTitle] = React.useState('');
  const [newDue, setNewDue] = React.useState('');

  const fetchTasks = React.useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('study_tasks')
      .select('id, title, due_at, is_completed, priority')
      .order('is_completed', { ascending: true })
      .order('due_at', { ascending: true });
    if (error) {
      toast({ title: 'Không thể tải danh sách nhiệm vụ', description: error.message, variant: 'destructive' });
      return null;
    }
    return (data as StudyTask[]) ?? [];
  }, [toast]);

  async function loadTasks() {
    const data = await fetchTasks();
    if (data) setTasks(data);
  }

  React.useEffect(() => {
    fetchTasks().then((data) => {
      if (data) setTasks(data);
    });
  }, [fetchTasks]);

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) {
      toast({ title: 'Vui lòng nhập tên nhiệm vụ', variant: 'destructive' });
      return;
    }
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      toast({ title: 'Phiên đăng nhập không hợp lệ', description: authError?.message, variant: 'destructive' });
      return;
    }

    const { error } = await supabase.from('study_tasks').insert({
      student_id: user.id,
      title: newTitle.trim(),
      due_at: newDue ? new Date(newDue).toISOString() : null,
    });
    if (error) {
      toast({ title: 'Không thể thêm nhiệm vụ', description: error.message, variant: 'destructive' });
      return;
    }

    toast({ title: 'Đã thêm nhiệm vụ học tập mới' });
    setNewTitle('');
    setNewDue('');
    loadTasks();
  }

  async function toggleTask(task: StudyTask) {
    const supabase = createClient();
    const { error } = await supabase
      .from('study_tasks')
      .update({
        is_completed: !task.is_completed,
        completed_at: !task.is_completed ? new Date().toISOString() : null,
      })
      .eq('id', task.id);

    if (error) {
      toast({ title: 'Lỗi cập nhật trạng thái nhiệm vụ', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: !task.is_completed ? 'Đã hoàn thành nhiệm vụ' : 'Đã mở lại nhiệm vụ' });
    loadTasks();
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Kế hoạch học tập</h1>
        <p className="text-base text-muted-foreground">Tạo nhiệm vụ ôn tập, đặt hạn hoàn thành và theo dõi tiến độ.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Thêm nhiệm vụ mới</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addTask} className="flex flex-wrap gap-2">
            <Input
              className="flex-1 min-w-[200px]"
              placeholder="Ví dụ: Ôn tập Tích phân Chương 4"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <Input
              type="date"
              className="w-44"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
            />
            <Button type="submit" className="gap-1">
              <Plus className="h-4 w-4" />
              Thêm
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Danh sách nhiệm vụ</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {tasks.length === 0 ? (
            <p className="text-base text-muted-foreground">Chưa có nhiệm vụ học tập nào.</p>
          ) : (
            tasks.map((task) => (
              <label
                key={task.id}
                className="flex items-center justify-between rounded-md border p-3 cursor-pointer hover:bg-accent/40"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={task.is_completed}
                    onChange={() => toggleTask(task)}
                  />
                  <span className={task.is_completed ? 'line-through text-muted-foreground text-base' : 'text-base'}>
                    {task.title}
                  </span>
                </div>
                {task.due_at && (
                  <span className="text-sm text-muted-foreground">
                    Hạn: {new Date(task.due_at).toLocaleDateString('vi-VN')}
                  </span>
                )}
              </label>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
