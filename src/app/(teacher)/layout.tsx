import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/AppShell';
import { getPrimaryRole } from '@/lib/auth/rbac';
import type { AppRole } from '@/types/exam';

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: profile }, { data: roleRows }] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', user.id).single(),
    supabase.from('user_roles').select('role').eq('user_id', user.id),
  ]);

  const roles = (roleRows ?? []).map((r) => r.role as AppRole);
  const primary = getPrimaryRole(roles);
  if (!['teacher', 'super_admin'].includes(primary)) {
    redirect('/dashboard');
  }

  return (
    <AppShell role={primary} userName={profile?.full_name ?? 'Giáo viên'}>
      {children}
    </AppShell>
  );
}
