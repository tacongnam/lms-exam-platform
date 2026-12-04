'use client';

import * as React from 'react';
import { Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface SubjectRow {
  id: string;
  code: string;
  name: string;
  color_hex: string;
}

export default function AdminSubjectsPage() {
  const { toast } = useToast();
  const [subjects, setSubjects] = React.useState<SubjectRow[]>([]);
  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [color, setColor] = React.useState('#2563eb');

  async function fetchSubjects() {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('subjects')
      .select('id, code, name, color_hex')
      .order('name', { ascending: true });
    if (error) {
      toast({ title: 'Lỗi tải môn học', description: error.message, variant: 'destructive' });
      return null;
    }
    return (data as SubjectRow[]) ?? [];
  }

  async function loadSubjects() {
    const data = await fetchSubjects();
    if (data) setSubjects(data);
  }

  React.useEffect(() => {
    fetchSubjects().then((data) => {
      if (data) setSubjects(data);
    });
  }, []);

  async function createSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    const supabase = createClient();
    const { error } = await supabase.from('subjects').insert({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      color_hex: color,
    });
    if (error) {
      toast({ title: 'Tạo môn học thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã thêm môn học mới', variant: 'success' });
    setCode('');
    setName('');
    loadSubjects();
  }

  async function deleteSubject(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from('subjects').delete().eq('id', id);
    if (error) {
      toast({ title: 'Không thể xóa môn học', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã xóa môn học', variant: 'success' });
    loadSubjects();
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Quản lý Môn học</h1>
        <p className="text-sm text-muted-foreground">Thêm và quản lý danh mục môn học của nhà trường.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thêm môn học</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createSubject} className="flex flex-wrap gap-2">
            <Input className="w-32" placeholder="Mã (TOAN12)" value={code} onChange={(e) => setCode(e.target.value)} />
            <Input className="flex-1 min-w-[180px]" placeholder="Tên môn học (Toán học)" value={name} onChange={(e) => setName(e.target.value)} />
            <Input type="color" className="w-14 p-1" value={color} onChange={(e) => setColor(e.target.value)} />
            <Button type="submit">Thêm môn</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Danh sách môn học ({subjects.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {subjects.map((s) => (
            <div key={s.id} className="flex items-center justify-between rounded-md border p-3 text-sm">
              <div className="flex items-center gap-3">
                <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: s.color_hex }} />
                <span className="font-mono text-xs text-muted-foreground">{s.code}</span>
                <span className="font-medium">{s.name}</span>
              </div>
              <Button variant="ghost" size="icon" onClick={() => deleteSubject(s.id)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
