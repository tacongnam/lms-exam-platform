import test from 'node:test';
import assert from 'node:assert/strict';

function formatTimeUntilClose(closeAt, now) {
  const diffSec = Math.max(0, Math.floor((closeAt.getTime() - now.getTime()) / 1000));
  if (diffSec === 0) return 'Đã đóng';
  if (diffSec > 86400) return `${Math.floor(diffSec / 86400)} ngày`;
  if (diffSec > 43200) return `${Math.floor(diffSec / 3600)} giờ`;
  if (diffSec > 3600) {
    const hrs = Math.floor(diffSec / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    return `${hrs} giờ ${mins} phút`;
  }
  if (diffSec > 60) {
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    return `${mins} phút ${secs} giây`;
  }
  return `${diffSec} giây`;
}

test('formatTimeUntilClose formats all 5 countdown tiers accurately', () => {
  const now = new Date('2026-12-07T00:00:00Z');
  assert.equal(formatTimeUntilClose(new Date('2026-12-10T05:00:00Z'), now), '3 ngày');
  assert.equal(formatTimeUntilClose(new Date('2026-12-07T15:30:00Z'), now), '15 giờ');
  assert.equal(formatTimeUntilClose(new Date('2026-12-07T03:25:00Z'), now), '3 giờ 25 phút');
  assert.equal(formatTimeUntilClose(new Date('2026-12-07T00:12:45Z'), now), '12 phút 45 giây');
  assert.equal(formatTimeUntilClose(new Date('2026-12-07T00:00:39Z'), now), '39 giây');
  assert.equal(formatTimeUntilClose(new Date('2026-12-06T23:59:00Z'), now), 'Đã đóng');
});
