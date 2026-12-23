'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Trophy,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

interface CalendarItem {
  id: string;
  kind: 'exam' | 'event';
  title: string;
  startKey: string; // YYYY-MM-DD
  endKey: string;   // YYYY-MM-DD
  color: string;
  href: string;
}

function toDayKey(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayVi(key: string): string {
  const [y, m, d] = key.split('-');
  if (!y || !m || !d) return key;
  return `${d}/${m}/${y}`;
}

/**
 * Sharp 0px Metro Month Calendar with:
 * - Dot indicators ONLY on opening dates (green) and closing/deadline dates (crimson).
 * - Click any day to display the right-hand taskbar listing all tasks/exams active on that day
 *   (multi-day exams appear in the taskbar across every day they are open).
 */
export function MetroMiniCalendar({
  href = '/calendar',
  title = 'Lịch tháng',
}: {
  href?: string;
  title?: string;
}) {
  const [cursor, setCursor] = React.useState<{ year: number; month: number } | null>(null);
  const [todayKey, setTodayKey] = React.useState('');
  const [selectedKey, setSelectedKey] = React.useState('');
  const [items, setItems] = React.useState<CalendarItem[]>([]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      const now = new Date();
      setCursor({ year: now.getFullYear(), month: now.getMonth() });
      const tKey = toDayKey(now);
      setTodayKey(tKey);
      setSelectedKey(tKey);
    }, 0);

    const supabase = createClient();
    (async () => {
      const [exRes, evRes] = await Promise.all([
        supabase
          .from('exams')
          .select('id, title, open_at, close_at, status')
          .in('status', ['published', 'draft'])
          .limit(200),
        supabase
          .from('lms_events')
          .select('id, title, start_at, end_at, accent_color')
          .limit(100),
      ]);

      const nextItems: CalendarItem[] = [];

      ((exRes.data ?? []) as Array<{ id: string; title: string; open_at: string; close_at: string }>).forEach(
        (ex) => {
          const s = toDayKey(ex.open_at);
          const e = toDayKey(ex.close_at);
          if (!s && !e) return;
          nextItems.push({
            id: `exam-${ex.id}`,
            kind: 'exam',
            title: ex.title,
            startKey: s || e,
            endKey: e || s,
            color: '#0050EF',
            href: '/exams',
          });
        }
      );

      if (!evRes.error && evRes.data) {
        (evRes.data as Array<{ id: string; title: string; start_at: string | null; end_at: string | null; accent_color?: string }>).forEach(
          (ev) => {
            const s = ev.start_at ? ev.start_at.slice(0, 10) : '';
            const e = ev.end_at ? ev.end_at.slice(0, 10) : '';
            if (!s && !e) return;
            nextItems.push({
              id: `event-${ev.id}`,
              kind: 'event',
              title: ev.title,
              startKey: s || e,
              endKey: e || s,
              color: ev.accent_color || '#008299',
              href: '/events',
            });
          }
        );
      }

      setItems(nextItems);
    })();
    return () => window.clearTimeout(timer);
  }, []);

  if (!cursor) {
    return <div className="border-2 border-border bg-card p-4 h-[290px] rounded-none" />;
  }

  const { year, month } = cursor;
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<number | null> = [
    ...Array.from({ length: startOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  function shiftMonth(delta: number) {
    const next = new Date(year, month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  }

  // Only items that are active on selectedKey (multi-day exams show on EVERY day in range)
  const selectedDayItems = items.filter(
    (item) => selectedKey && selectedKey >= item.startKey && selectedKey <= item.endKey
  );

  return (
    <div className="border-2 border-border bg-card rounded-none overflow-hidden flex flex-col">
      {/* Header */}
      <div className="bg-[#008299] text-white px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
          <CalendarIcon className="h-4 w-4 shrink-0" />
          <span>
            {title} · Tháng {month + 1}/{year}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="p-1 hover:bg-black/20 rounded-none"
            aria-label="Tháng trước"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="p-1 hover:bg-black/20 rounded-none"
            aria-label="Tháng sau"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Split: Calendar Grid (Left) + Day Taskbar (Right) */}
      <div className="grid grid-cols-1 md:grid-cols-12">
        {/* Month Grid */}
        <div className="md:col-span-7 border-b md:border-b-0 md:border-r border-border">
          <div className="grid grid-cols-7 border-b border-border bg-muted/40 text-center">
            {WEEKDAYS.map((w) => (
              <div
                key={w}
                className="py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
              >
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-px bg-border p-px">
            {cells.map((day, idx) => {
              if (day === null) {
                return <div key={`e-${idx}`} className="h-10 bg-card/50 rounded-none" />;
              }
              const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isToday = key === todayKey;
              const isSelected = key === selectedKey;

              // Dot indicator ONLY if this day is an OPENING date or CLOSING/DEADLINE date
              const hasOpen = items.some((it) => it.startKey === key);
              const hasClose = items.some((it) => it.endKey === key);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedKey(key)}
                  className={`h-10 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold rounded-none transition-colors ${
                    isSelected
                      ? 'bg-[#0050EF] text-white font-bold'
                      : isToday
                      ? 'bg-[#008299]/25 text-foreground font-bold outline outline-2 outline-[#008299] -outline-offset-2'
                      : 'bg-card text-foreground hover:bg-muted/70'
                  }`}
                >
                  <span>{day}</span>
                  {(hasOpen || hasClose) && (
                    <span className="flex items-center gap-1">
                      {hasOpen && (
                        <span
                          className={`h-1.5 w-1.5 ${isSelected ? 'bg-[#90EE90]' : 'bg-[#008A00]'}`}
                          title="Có lịch mở bài / bắt đầu"
                        />
                      )}
                      {hasClose && (
                        <span
                          className={`h-1.5 w-1.5 ${isSelected ? 'bg-[#FFB4B4]' : 'bg-[#AC193D]'}`}
                          title="Có hạn chót đóng bài / kết thúc"
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="px-3 py-2 border-t border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 bg-[#008A00] inline-block" /> Ngày mở
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 bg-[#AC193D] inline-block" /> Ngày đóng / Deadline
              </span>
            </div>
            <Link
              href={href}
              className="inline-flex items-center gap-1 font-bold text-[#0050EF] hover:underline"
            >
              Mở lịch <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* Right-hand Taskbar showing all items active on the selected day */}
        <div className="md:col-span-5 flex flex-col bg-muted/10">
          <div className="px-3.5 py-2 border-b border-border bg-muted/40 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Công việc ngày {formatDayVi(selectedKey)}
            </span>
            <span className="text-[11px] font-mono font-bold text-[#008299]">
              {selectedDayItems.length}
            </span>
          </div>

          <div className="p-3 space-y-2 flex-1 max-h-[260px] overflow-y-auto">
            {selectedDayItems.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Không có kỳ thi hay sự kiện nào trong ngày này.
              </p>
            ) : (
              selectedDayItems.map((item) => {
                const isOpenDay = item.startKey === selectedKey;
                const isCloseDay = item.endKey === selectedKey;
                const badgeText =
                  isOpenDay && isCloseDay
                    ? 'Mở & Đóng hôm nay'
                    : isOpenDay
                    ? 'Mở hôm nay'
                    : isCloseDay
                    ? 'Hạn chót hôm nay'
                    : 'Đang mở';
                const badgeBg = isCloseDay
                  ? 'bg-[#AC193D] text-white'
                  : isOpenDay
                  ? 'bg-[#008A00] text-white'
                  : 'bg-[#0050EF]/20 text-foreground';

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="block border border-border border-l-4 bg-card p-2.5 hover:bg-muted/40 space-y-1 rounded-none"
                    style={{ borderLeftColor: item.color }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold leading-snug inline-flex items-center gap-1.5 min-w-0">
                        {item.kind === 'event' ? (
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-[#008299]" />
                        ) : (
                          <ClipboardList className="h-3.5 w-3.5 shrink-0 text-[#0050EF]" />
                        )}
                        <span className="truncate">{item.title}</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                      <span className={`px-1.5 py-0.5 font-bold uppercase ${badgeBg}`}>
                        {badgeText}
                      </span>
                      <span className="text-muted-foreground">
                        {formatDayVi(item.startKey)} → {formatDayVi(item.endKey)}
                      </span>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
