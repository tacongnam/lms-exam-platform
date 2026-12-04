import type { AppRole } from '@/types/exam';

export type Permission =
  | 'platform:configure'
  | 'users:manage'
  | 'classes:manage'
  | 'subjects:manage'
  | 'exams:create'
  | 'exams:grade'
  | 'exams:take'
  | 'analytics:all'
  | 'analytics:class'
  | 'analytics:self'
  | 'audit:view';

const ROLE_PERMISSIONS: Record<AppRole, Set<Permission>> = {
  super_admin: new Set([
    'platform:configure',
    'users:manage',
    'classes:manage',
    'subjects:manage',
    'exams:create',
    'exams:grade',
    'analytics:all',
    'analytics:class',
    'audit:view',
  ]),
  teacher: new Set([
    'classes:manage',
    'exams:create',
    'exams:grade',
    'analytics:class',
  ]),
  student: new Set([
    'exams:take',
    'analytics:self',
  ]),
};

export function hasPermission(roles: AppRole[], permission: Permission): boolean {
  return roles.some((role) => ROLE_PERMISSIONS[role]?.has(permission));
}

export function getPrimaryRole(roles: AppRole[]): AppRole {
  const priority: AppRole[] = ['super_admin', 'teacher', 'student'];
  for (const r of priority) {
    if (roles.includes(r)) return r;
  }
  return 'student';
}

export function getDefaultHomeRoute(role: AppRole): string {
  switch (role) {
    case 'super_admin':
      return '/admin/dashboard';
    case 'teacher':
      return '/teacher/dashboard';
    case 'student':
    default:
      return '/dashboard';
  }
}
