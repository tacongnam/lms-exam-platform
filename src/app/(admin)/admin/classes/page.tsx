'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

interface ClassRow {
  id: string;
  name: string;
  academic_year: string;
  is_archived: boolean;
}

export default function AdminClassesPage() {
  const { toast } = useToast();
  const [classes, setClasses] = React.useState<ClassRow[]>([]);
  const [name, setName] = React.useState('');
  const [academicYear, setAcademicYear] = React.useState('2026-2027');

  async function fetchClasses() {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('classes')
      .select('id, name, academic_year, is_archived')
      .order('created_at', { ascending: false });
    if (error) {
      toast({ title: 'Lỗi tải danh sách lớp', description: error.message, variant: 'destructive' });
      return null;
    }
    return (data as ClassRow[]) ?? [];
  }

  async function loadClasses() {
    const data = await fetchClasses();
    if (data) setClasses(data);
  }

  React.useEffect(() => {
    fetchClasses().then((data) => {
      if (data) setClasses(data);
    });
  }, []);

  async function createClass(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const supabase = createClient();
    const { error } = await supabase.from('classes').insert({
      name: name.trim(),
      academic_year: academicYear.trim(),
    });
    if (error) {
      toast({ title: 'Tạo lớp thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Đã tạo lớp học mới', variant: 'success' });
    setName('');
    loadClasses();
  }

  async function toggleArchive(cls: ClassRow) {
    const supabase = createClient();
    const { error } = await supabase
      .from('classes')
      .update({ is_archived: !cls.is_archived })
      .eq('id', cls.id);
    if (error) {
      toast({ title: 'Cập nhật thất bại', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: cls.is_archived ? 'Đã mở lại lớp' : 'Đã lưu trữ lớp', variant: 'success' });
    loadClasses();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Quản lý Lớp học</h1>
        <p className="text-sm text-muted-foreground">
          Tạo lớp học mới và mở trang chi tiết lớp để quản lý danh sách học sinh bằng dropdown chọn nhiều.
        </p>
      </div>

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="text-base">Tạo lớp học mới</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createClass} className="flex flex-wrap gap-2">
            <Input
              className="flex-1 min-w-[180px]"
              placeholder="Tên lớp (vd: 12A1 - Toán)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              className="w-36"
              placeholder="2026-2027"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
            />
            <Button type="submit">Tạo lớp</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Danh sách lớp ({classes.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {classes.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-sm">
              <div>
                <Link href={`/admin/classes/${c.id}`} className="font-semibold hover:underline">
                  {c.name}
                </Link>
                <p className="text-xs text-muted-foreground">Năm học: {c.academic_year}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={c.is_archived ? 'secondary' : 'success'}>
                  {c.is_archived ? 'Đã lưu trữ' : 'Đang mở'}
                </Badge>
                <Link href={`/admin/classes/${c.id}`}>
                  <Button size="sm" variant="outline" className="gap-1">
                    Chi tiết & Học sinh <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
                <Button size="sm" variant="ghost" onClick={() => toggleArchive(c)}>
                  {c.is_archived ? 'Mở lại' : 'Lưu trữ'}
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
