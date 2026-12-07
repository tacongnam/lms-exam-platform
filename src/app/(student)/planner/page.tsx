'use client';

import * as React from 'react';
import { Plus, Trash2 } from 'lucide-react';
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
}

export default function StudyPlannerPage() {
  const { toast } = useToast();
  const [tasks, setTasks] = React.useState<StudyTask[]>([]);
  const [newTitle, setNewTitle] = React.useState('');
  const [newDue, setNewDue] = React.useState('');

  const ignoreLoadRef = React.useRef(false);

  async function loadTasks() {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('study_tasks')
      .select('id, title, due_at, is_completed')
      .order('is_completed', { ascending: true })
      .order('due_at', { ascending: true });
    if (error) {
      toast({ title: 'Không thể tải nhiệm vụ', description: error.message, variant: 'destructive' });
      return;
    }
    if (!ignoreLoadRef.current) {
      setTasks((data as StudyTask[]) ?? []);
    }
  }

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      await loadTasks();
    })();
    return () => { ignoreLoadRef.current = true; };
  }, []);

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('study_tasks').insert({
      student_id: user.id,
      title: newTitle.trim(),
      due_at: newDue ? new Date(newDue).toISOString() : null,
    });
    if (error) {
      toast({ title: 'Không thể thêm nhiệm vụ', description: error.message, variant: 'destructive' });
      return;
    }
    setNewTitle('');
    setNewDue('');
    toast({ title: 'Đã thêm nhiệm vụ mới', variant: 'success' });
    loadTasks();
  }

  async function toggleTask(t: StudyTask) {
    const supabase = createClient();
    const { error } = await supabase
      .from('study_tasks')
      .update({
        is_completed: !t.is_completed,
        completed_at: !t.is_completed ? new Date().toISOString() : null,
      })
      .eq('id', t.id);
    if (error) {
      toast({ title: 'Lỗi cập nhật nhiệm vụ', description: error.message, variant: 'destructive' });
      return;
    }
    loadTasks();
  }

  async function deleteTask(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from('study_tasks').delete().eq('id', id);
    if (error) {
      toast({ title: 'Lỗi xóa nhiệm vụ', description: error.message, variant: 'destructive' });
      return;
    }
    setTasks((prev) => prev.filter((t) => t.id !== id));
    toast({ title: 'Đã xóa nhiệm vụ' });
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Nhiệm vụ học tập</h1>
        <p className="text-sm text-muted-foreground">Quản lý danh sách việc cần làm và hạn hoàn thành.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thêm nhiệm vụ mới</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addTask} className="flex flex-wrap gap-2">
            <Input
              className="flex-1 min-w-[200px]"
              placeholder="Ví dụ: Ôn tập Chương 4..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <Input type="date" className="w-44" value={newDue} onChange={(e) => setNewDue(e.target.value)} />
            <Button type="submit" className="gap-1">
              <Plus className="h-4 w-4" /> Thêm
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Danh sách nhiệm vụ ({tasks.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {tasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có nhiệm vụ nào.</p>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between rounded-xl border p-3">
                <label className="flex items-center gap-3 cursor-pointer flex-1">
                  <input type="checkbox" checked={t.is_completed} onChange={() => toggleTask(t)} />
                  <span className={t.is_completed ? 'line-through text-muted-foreground text-sm' : 'text-sm font-medium'}>
                    {t.title}
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  {t.due_at && (
                    <span className="text-xs text-muted-foreground">
                      Hạn: {new Date(t.due_at).toLocaleDateString('vi-VN')}
                    </span>
                  )}
                  <Button size="icon" variant="ghost" onClick={() => deleteTask(t.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
