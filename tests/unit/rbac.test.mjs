import test from 'node:test';
import assert from 'node:assert/strict';

const ROLE_PERMISSIONS = {
  super_admin: new Set(['platform:configure', 'users:manage', 'exams:create', 'audit:view']),
  teacher: new Set(['exams:create', 'exams:grade']),
  student: new Set(['exams:take']),
};

function hasPermission(roles, perm) {
  return roles.some((r) => ROLE_PERMISSIONS[r]?.has(perm));
}

test('RBAC enforces strict 3-role separation (super_admin, teacher, student)', () => {
  assert.equal(hasPermission(['student'], 'exams:take'), true);
  assert.equal(hasPermission(['student'], 'exams:create'), false);
  assert.equal(hasPermission(['teacher'], 'exams:grade'), true);
  assert.equal(hasPermission(['teacher'], 'users:manage'), false);
  assert.equal(hasPermission(['super_admin'], 'platform:configure'), true);
});
