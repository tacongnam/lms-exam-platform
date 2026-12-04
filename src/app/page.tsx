import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getDefaultHomeRoute, getPrimaryRole } from '@/lib/auth/rbac';
import type { AppRole } from '@/types/exam';

export default async function HomePage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: roleRows } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id);

  const roles = (roleRows ?? []).map((r) => r.role as AppRole);
  const primary = getPrimaryRole(roles);
  redirect(getDefaultHomeRoute(primary));
}
