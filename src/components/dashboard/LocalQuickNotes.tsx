'use client';

import * as React from 'react';
import { StickyNote, Check } from 'lucide-react';
import { getLocalNotes, saveLocalNotes } from '@/lib/local-prefs';

/**
 * Local-only scratchpad tile saved strictly in localStorage.
 * Does NOT touch Supabase schema or trigger any network calls.
 */
export const LocalQuickNotes = React.memo(function LocalQuickNotes({
  scope,
  title = 'Ghi chú nhanh (lưu trên máy)',
}: {
  scope: string;
  title?: string;
}) {
  const [text, setText] = React.useState('');
  const [savedFlash, setSavedFlash] = React.useState(false);

  React.useEffect(() => {
    setText(getLocalNotes(scope));
  }, [scope]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      saveLocalNotes(scope, text);
      setSavedFlash(true);
      const clear = setTimeout(() => setSavedFlash(false), 1200);
      return () => clearTimeout(clear);
    }, 500);
    return () => clearTimeout(timer);
  }, [scope, text]);

  return (
    <div className="bg-[#1D1D1D] text-white p-4 flex flex-col justify-between min-h-[150px] border border-white/10">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/80">
          <StickyNote className="h-4 w-4 text-[#00ABA9]" />
          {title}
        </span>
        {savedFlash && (
          <span className="inline-flex items-center gap-1 text-[11px] text-[#00ABA9]">
            <Check className="h-3 w-3" /> Đã lưu cục bộ
          </span>
        )}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Viết nhắc nhở, công thức cần nhớ... (chỉ lưu trong trình duyệt này)"
        rows={3}
        className="w-full bg-white/10 text-white placeholder:text-white/40 text-sm p-2.5 border border-white/15 focus:outline-none focus:border-[#00ABA9] resize-none rounded-none"
      />
    </div>
  );
});
