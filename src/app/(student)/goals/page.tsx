'use client';

import * as React from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';

export default function PersonalGoalsPage() {
  const { toast } = useToast();
  const [schoolName, setSchoolName] = React.useState('');
  const [className, setClassName] = React.useState('');
  const [targetScore, setTargetScore] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user }, error: authError }) => {
      if (authError || !user) return;
      supabase
        .from('personal_goals')
        .select('*')
        .eq('student_id', user.id)
        .maybeSingle()
        .then(({ data, error }) => {
          if (error) {
            toast({ title: 'Không thể tải mục tiêu cá nhân', description: error.message, variant: 'destructive' });
            return;
          }
          if (data) {
            setSchoolName(data.high_school_name ?? data.target_university ?? '');
            setClassName(data.high_school_class ?? data.target_major ?? '');
            setTargetScore(data.target_exam_score ? String(data.target_exam_score) : '');
          }
        });
    });
  }, [toast]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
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

      const { error } = await supabase.from('personal_goals').upsert(
        {
          student_id: user.id,
          high_school_name: schoolName || null,
          high_school_class: className || null,
          target_exam_score: targetScore ? Number(targetScore) : null,
        },
        { onConflict: 'student_id' }
      );
      if (error) {
        toast({ title: 'Không thể lưu mục tiêu', description: error.message, variant: 'destructive' });
        return;
      }
      toast({ title: 'Đã lưu thông tin & mục tiêu cá nhân thành công', variant: 'success' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Mục tiêu & Thông tin học tập</h1>
        <p className="text-base text-muted-foreground">
          Cập nhật trường THPT đang theo học, lớp học và điểm thi mục tiêu của bạn.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Thông tin học sinh THPT</CardTitle>
          <CardDescription>Hiển thị trực tiếp trên Trang chủ và thanh tiện ích bên phải.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="text-sm font-medium">Trường THPT</label>
              <Input
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Ví dụ: THPT Chuyên Hà Nội - Amsterdam"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Lớp</label>
              <Input
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="Ví dụ: 12A1"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Điểm thi mục tiêu (%)</label>
              <Input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={targetScore}
                onChange={(e) => setTargetScore(e.target.value)}
                placeholder="Ví dụ: 90"
              />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu thông tin'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
