'use client';

import * as React from 'react';
import { Flame, Snowflake } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';

export interface WeekDayStatus {
  label: string;
  key: string;
  isToday: boolean;
  isActive: boolean;
}

export function StreakCardClient({
  userId,
  initialStreak,
  initialFreezesAvailable,
  initialFrozenDates,
  todayKey,
  weekDays,
}: {
  userId: string;
  initialStreak: number;
  initialFreezesAvailable: number;
  initialFrozenDates: string[];
  todayKey: string;
  weekDays: WeekDayStatus[];
}) {
  const { toast } = useToast();
  const [freezesAvailable, setFreezesAvailable] = React.useState(initialFreezesAvailable);
  const [frozenDates, setFrozenDates] = React.useState<string[]>(initialFrozenDates);
  const [freezing, setFreezing] = React.useState(false);

  const isTodayFrozen = frozenDates.includes(todayKey);
  const todayEntry = weekDays.find((d) => d.isToday);
  const isTodayActive = Boolean(todayEntry?.isActive);

  async function handleUseFreeze() {
    if (isTodayFrozen || isTodayActive || freezesAvailable <= 0) return;
    setFreezing(true);
    try {
      const supabase = createClient();
      const nextFrozen = [...frozenDates, todayKey];
      const nextAvailable = Math.max(0, freezesAvailable - 1);

      const { error } = await supabase.from('personal_goals').upsert(
        {
          student_id: userId,
          streak_freezes_available: nextAvailable,
          streak_frozen_dates: nextFrozen,
        },
        { onConflict: 'student_id' }
      );

      if (error) {
        toast({ title: 'Không thể kích hoạt Streak Freeze', description: error.message, variant: 'destructive' });
        return;
      }
      setFrozenDates(nextFrozen);
      setFreezesAvailable(nextAvailable);
      toast({
        title: 'Đã kích hoạt Đóng băng chuỗi (Streak Freeze)',
        description: `Chuỗi học tập hôm nay được bảo vệ. Còn ${nextAvailable} Freeze.`,
        variant: 'success',
      });
    } finally {
      setFreezing(false);
    }
  }

  return (
    <div className="rounded-3xl border-2 border-amber-400/50 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 text-white p-6 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
            {isTodayFrozen ? (
              <Snowflake className="h-10 w-10 text-sky-100" />
            ) : (
              <Flame className="h-10 w-10 text-yellow-200 fill-yellow-200" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-100">
                CHUỖI HỌC TẬP (DUOLINGO STREAK)
              </p>
              <Badge className="bg-sky-500/90 text-white border-0 gap-1">
                <Snowflake className="h-3 w-3" /> {freezesAvailable} Freeze
              </Badge>
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-4xl font-extrabold">{initialStreak}</span>
              <span className="text-lg font-semibold">ngày liên tiếp</span>
            </div>
            <p className="text-sm text-amber-50 mt-0.5">
              {isTodayFrozen
                ? 'Hôm nay đang được đóng băng bảo vệ chuỗi!'
                : isTodayActive
                ? 'Tuyệt vời! Bạn đã giữ lửa thành công hôm nay.'
                : 'Làm 1 bài thi hoặc hoàn thành nhiệm vụ hôm nay để giữ chuỗi, hoặc dùng Freeze!'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 bg-black/15 rounded-2xl px-4 py-3">
            {weekDays.map((day) => {
              const frozen = frozenDates.includes(day.key);
              return (
                <div key={day.key} className="flex flex-col items-center gap-1.5">
                  <span className="text-xs font-semibold text-amber-100">{day.label}</span>
                  <div
                    className={`h-9 w-9 rounded-full flex items-center justify-center border-2 transition-all ${
                      day.isActive
                        ? 'bg-white text-orange-600 border-white shadow-sm'
                        : frozen
                        ? 'bg-sky-400 text-white border-sky-100 shadow-sm'
                        : day.isToday
                        ? 'border-white/90 bg-white/15 text-white'
                        : 'border-white/30 bg-transparent text-white/60'
                    }`}
                  >
                    {day.isActive ? (
                      <Flame className="h-5 w-5 fill-orange-500 text-orange-500" />
                    ) : frozen ? (
                      <Snowflake className="h-4 w-4" />
                    ) : (
                      '·'
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {!isTodayActive && !isTodayFrozen && (
            <Button
              type="button"
              size="sm"
              disabled={freezing || freezesAvailable <= 0}
              onClick={handleUseFreeze}
              className="bg-sky-500 hover:bg-sky-600 text-white border-0 gap-1.5 shadow-sm"
            >
              <Snowflake className="h-4 w-4" />
              {freezing ? 'Đang đóng băng...' : 'Dùng Streak Freeze'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
