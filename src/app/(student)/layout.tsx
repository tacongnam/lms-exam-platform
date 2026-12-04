import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { AppShell } from '@/components/layout/AppShell';
import { getPrimaryRole } from '@/lib/auth/rbac';
import type { AppRole } from '@/types/exam';

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const [{ data: profile }, { data: roleRows }] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', user.id).single(),
    supabase.from('user_roles').select('role').eq('user_id', user.id),
  ]);

  const role = getPrimaryRole((roleRows ?? []).map((r) => r.role as AppRole));

  return (
    <AppShell role={role} userName={profile?.full_name ?? user.email ?? 'Student'}>
      {children}
    </AppShell>
  );
}
