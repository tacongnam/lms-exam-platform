'use client';

import * as React from 'react';
import Link from 'next/link';
import { Clock, Trophy, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import type { AppRole } from '@/types/exam';

const SESSION_POPUP_KEY = 'scholarexam:event-popup-shown:v1';

interface PopupEventRow {
  id: string;
  title: string;
  description: string;
  accent_color: string;
  start_at: string | null;
  end_at: string | null;
  target_score_pct: number;
}

/**
 * Displays a Metro popup listing active Events once per browser session
 * on the first load when at least one Event exists in Supabase.
 */
export function EventWelcomePopup({ role }: { role: AppRole }) {
  const [open, setOpen] = React.useState(false);
  const [events, setEvents] = React.useState<PopupEventRow[]>([]);

  React.useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SESSION_POPUP_KEY) === '1') {
        return;
      }
    } catch {
      return;
    }

    let cancelled = false;
    const supabase = createClient();

    supabase
      .from('lms_events')
      .select('id, title, description, accent_color, start_at, end_at, target_score_pct')
      .order('created_at', { ascending: false })
      .limit(5)
      .then(({ data, error }) => {
        if (cancelled || error || !data || data.length === 0) return;
        setEvents(data as PopupEventRow[]);
        setOpen(true);
        try {
          window.sessionStorage.setItem(SESSION_POPUP_KEY, '1');
        } catch {
          // Ignore storage error
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open || events.length === 0) return null;

  const eventsHref =
    role === 'teacher'
      ? '/teacher/events'
      : role === 'super_admin'
      ? '/admin/events'
      : '/events';

  return (
    <div
      className="fixed inset-0 z-[115] bg-black/65 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-welcome-popup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="bg-card text-card-foreground border-2 border-foreground/25 max-w-lg w-full rounded-none overflow-hidden">
        <div className="bg-[#008299] text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 shrink-0" />
            <h2 id="event-welcome-popup-title" className="text-base font-bold uppercase tracking-wide">
              Events đang diễn ra ({events.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1 hover:bg-black/20 rounded-none"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="border-2 border-border border-l-[6px] p-3.5 space-y-1 bg-muted/20"
              style={{ borderLeftColor: ev.accent_color || '#008299' }}
            >
              <p className="font-bold text-sm">{ev.title}</p>
              {ev.description && (
                <p className="text-xs text-muted-foreground line-clamp-2">{ev.description}</p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground">
                {(ev.start_at || ev.end_at) && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {ev.start_at || '—'} → {ev.end_at || '—'}
                  </span>
                )}
                <span>Mục tiêu: {ev.target_score_pct}%</span>
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3.5 border-t border-border bg-muted/20 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            className="rounded-none"
          >
            Đóng
          </Button>
          <Link href={eventsHref} onClick={() => setOpen(false)}>
            <Button className="rounded-none bg-[#008299] hover:bg-[#006E82] text-white font-bold">
              Xem tất cả Events
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
