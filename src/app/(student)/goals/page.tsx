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
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      supabase
        .from('personal_goals')
        .select('high_school_name, high_school_class, target_university, target_major, target_exam_score')
        .eq('student_id', user.id)
        .maybeSingle()
        .then(({ data, error }) => {
          if (error) {
            toast({ title: 'Không thể tải mục tiêu', description: error.message, variant: 'destructive' });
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
      } = await supabase.auth.getUser();
      if (!user) return;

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
        toast({ title: 'Lưu mục tiêu thất bại', description: error.message, variant: 'destructive' });
        return;
      }
      toast({ title: 'Đã lưu mục tiêu cá nhân', variant: 'success' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Mục tiêu cá nhân</h1>
        <p className="text-sm text-muted-foreground">
          Cập nhật Trường THPT đang theo học, Lớp và điểm thi mục tiêu của bạn.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thông tin & Định hướng</CardTitle>
          <CardDescription>Lưu trữ trực tiếp trên Supabase cho tài khoản của bạn.</CardDescription>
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
                placeholder="90"
              />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu mục tiêu'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
