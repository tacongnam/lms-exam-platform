'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export interface CalendarBoardEvent {
  id: string;
  title: string;
  event_type: 'lesson' | 'tutoring' | 'exam' | 'assignment' | 'personal_study';
  starts_at: string;
  ends_at: string;
  isExam?: boolean;
}

function toLocalDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function CalendarBoard({
  events,
  onDeleteEvent,
  defaultView = 'week',
}: {
  events: CalendarBoardEvent[];
  onDeleteEvent?: (id: string) => void;
  defaultView?: 'week' | 'month' | 'day';
}) {
  const [view, setView] = React.useState<'week' | 'month' | 'day'>(defaultView);
  const [anchorDate, setAnchorDate] = React.useState(() => new Date());

  const todayKey = toLocalDateKey(new Date());

  function shiftDate(dir: -1 | 1) {
    const next = new Date(anchorDate);
    if (view === 'day') next.setDate(next.getDate() + dir);
    else if (view === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setMonth(next.getMonth() + dir);
    setAnchorDate(next);
  }

  const eventsByDay = React.useMemo(() => {
    const map = new Map<string, CalendarBoardEvent[]>();
    events.forEach((ev) => {
      const key = toLocalDateKey(new Date(ev.starts_at));
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    });
    return map;
  }, [events]);

  const weekDays = React.useMemo(() => {
    const mon = getMonday(anchorDate);
    const names = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    return names.map((name, i) => {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      return { name, date: d, key: toLocalDateKey(d) };
    });
  }, [anchorDate]);

  const monthCells = React.useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startMon = getMonday(firstDay);
    return Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(startMon);
      d.setDate(startMon.getDate() + idx);
      return {
        date: d,
        key: toLocalDateKey(d),
        inMonth: d.getMonth() === month,
      };
    });
  }, [anchorDate]);

  const anchorKey = toLocalDateKey(anchorDate);
  const dayEvents = eventsByDay.get(anchorKey) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => shiftDate(-1)} className="rounded-none">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAnchorDate(new Date())} className="rounded-none">
            Hôm nay
          </Button>
          <Button size="sm" variant="outline" onClick={() => shiftDate(1)} className="rounded-none">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span className="font-bold text-sm sm:text-base ml-1 capitalize">
            {view === 'day'
              ? anchorDate.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
              : anchorDate.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })}
          </span>
        </div>

        <div className="flex items-center gap-1.5 rounded-none bg-muted p-1">
          {(
            [
              { id: 'week', label: 'Tuần' },
              { id: 'month', label: 'Tháng' },
              { id: 'day', label: 'Ngày' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`px-3 py-1.5 rounded-none text-xs font-semibold transition-colors ${
                view === tab.id
                  ? 'bg-card text-[#5B46F6] shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* WEEK VIEW (Default) */}
      {view === 'week' && (
        <div className="grid grid-cols-1 sm:grid-cols-7 gap-2.5">
          {weekDays.map((day) => {
            const list = eventsByDay.get(day.key) ?? [];
            const isToday = day.key === todayKey;
            return (
              <div
                key={day.key}
                className={`rounded-none border p-3 min-h-[140px] flex flex-col gap-2 ${
                  isToday ? 'border-[#5B46F6] bg-[#5B46F6]/5' : 'bg-card'
                }`}
              >
                <div className="flex items-center justify-between border-b pb-1.5">
                  <span className="text-xs font-semibold text-muted-foreground">{day.name}</span>
                  <span
                    className={`h-6 w-6 rounded-none flex items-center justify-center text-xs font-bold ${
                      isToday ? 'bg-[#5B46F6] text-white' : ''
                    }`}
                  >
                    {day.date.getDate()}
                  </span>
                </div>
                <div className="space-y-1.5 flex-1">
                  {list.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground/60">Trống</p>
                  ) : (
                    list.map((ev) => (
                      <div
                        key={ev.id}
                        className={`rounded-none p-2 text-xs space-y-0.5 ${
                          ev.isExam
                            ? 'bg-[#5B46F6]/10 text-[#5B46F6] dark:bg-[#5B46F6]/25 dark:text-indigo-200'
                            : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <p className="font-semibold leading-tight">{ev.title}</p>
                          {!ev.isExam && onDeleteEvent && (
                            <button
                              type="button"
                              onClick={() => onDeleteEvent(ev.id)}
                              className="text-rose-500 hover:text-rose-700 shrink-0"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <p className="text-[10px] opacity-80">
                          {new Date(ev.starts_at).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MONTH VIEW */}
      {view === 'month' && (
        <div className="space-y-2">
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-muted-foreground">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {monthCells.map((cell) => {
              const list = eventsByDay.get(cell.key) ?? [];
              const isToday = cell.key === todayKey;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    setAnchorDate(cell.date);
                    setView('day');
                  }}
                  className={`rounded-none border p-2 min-h-[76px] text-left flex flex-col gap-1 transition-colors hover:border-[#5B46F6] ${
                    !cell.inMonth ? 'opacity-40 bg-muted/30' : 'bg-card'
                  } ${isToday ? 'border-[#5B46F6] ring-1 ring-[#5B46F6]' : ''}`}
                >
                  <span
                    className={`text-xs font-bold ${
                      isToday ? 'text-[#5B46F6]' : ''
                    }`}
                  >
                    {cell.date.getDate()}
                  </span>
                  {list.slice(0, 2).map((ev) => (
                    <span
                      key={ev.id}
                      className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        ev.isExam
                          ? 'bg-[#5B46F6]/15 text-[#5B46F6]'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                      }`}
                    >
                      {ev.title}
                    </span>
                  ))}
                  {list.length > 2 && (
                    <span className="text-[10px] text-muted-foreground">+{list.length - 2} khác</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* DAY VIEW */}
      {view === 'day' && (
        <div className="rounded-none border bg-card p-4 space-y-2.5">
          {dayEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              Không có sự kiện nào trong ngày này.
            </p>
          ) : (
            dayEvents.map((ev) => (
              <div key={ev.id} className="flex items-center justify-between rounded-none border p-3.5 text-sm">
                <div>
                  <p className="font-semibold">{ev.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(ev.starts_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} →{' '}
                    {new Date(ev.ends_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={ev.isExam ? 'default' : 'secondary'}>
                    {ev.isExam ? 'Kỳ thi' : 'Tự học'}
                  </Badge>
                  {!ev.isExam && onDeleteEvent && (
                    <Button size="icon" variant="ghost" onClick={() => onDeleteEvent(ev.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
