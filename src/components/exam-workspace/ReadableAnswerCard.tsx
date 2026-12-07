'use client';

import * as React from 'react';
import { ArrowLeftRight, Check, ExternalLink, FileText } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { MathContent } from '@/components/exam-workspace/MathContent';

export interface ReadableOptionItem {
  id: string;
  label: string;
  content_html: string;
  match_target?: string | null;
  is_correct?: boolean;
}

export function buildCorrectPayload(
  type: string,
  answerKey: Record<string, unknown> | null | undefined,
  options: ReadableOptionItem[]
): Record<string, unknown> | null {
  const key = answerKey ?? {};
  switch (type) {
    case 'single_choice': {
      const correctId =
        (key.correctOptionId as string | undefined) ?? options.find((o) => o.is_correct)?.id;
      return correctId ? { type: 'single_choice', selectedOptionId: correctId } : null;
    }
    case 'multiple_choice': {
      const correctIds =
        (key.correctOptionIds as string[] | undefined) ??
        options.filter((o) => o.is_correct).map((o) => o.id);
      return correctIds.length > 0 ? { type: 'multiple_choice', selectedOptionIds: correctIds } : null;
    }
    case 'true_false': {
      if (key.statements && typeof key.statements === 'object' && Object.keys(key.statements).length > 0) {
        return { type: 'true_false', statements: key.statements };
      }
      if (typeof key.correctValue === 'boolean') {
        return { type: 'true_false', value: key.correctValue };
      }
      return null;
    }
    case 'numeric': {
      if (key.expectedValue !== undefined && key.expectedValue !== null) {
        return {
          type: 'numeric',
          value: key.expectedValue,
          tolerance: key.tolerance ?? 0,
        };
      }
      return null;
    }
    case 'short_answer': {
      const accepted = (key.acceptedAnswers as string[] | undefined) ?? [];
      return accepted.length > 0 ? { type: 'short_answer', text: accepted.join(' | ') } : null;
    }
    case 'fill_in_blank': {
      const blanks = (key.blanks as Record<string, string> | undefined) ?? {};
      if (Object.keys(blanks).length > 0) {
        return { type: 'fill_in_blank', blanks };
      }
      if (options.length > 0) {
        const fromOpts: Record<string, string> = {};
        options.forEach((o) => {
          if (o.label) fromOpts[o.label] = o.content_html;
        });
        return { type: 'fill_in_blank', blanks: fromOpts };
      }
      return null;
    }
    case 'matching':
    case 'drag_and_drop': {
      const pairs = (key.pairs as Record<string, string> | undefined) ?? {};
      if (Object.keys(pairs).length > 0) {
        return { type: 'matching', pairs };
      }
      if (options.length > 0) {
        const fromOpts: Record<string, string> = {};
        options.forEach((o) => {
          if (o.match_target) fromOpts[o.id] = o.match_target;
        });
        return { type: 'matching', pairs: fromOpts };
      }
      return null;
    }
    case 'ordering': {
      const orderedIds =
        (key.orderedIds as string[] | undefined) ?? options.map((o) => o.id);
      return orderedIds.length > 0 ? { type: 'ordering', orderedIds } : null;
    }
    default:
      return null;
  }
}

export function ReadableAnswerCard({
  type,
  payload,
  options,
  tone = 'student',
}: {
  type: string;
  payload: Record<string, unknown> | null | undefined;
  options: ReadableOptionItem[];
  tone?: 'student' | 'correct';
}) {
  const optMap = React.useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);

  if (!payload || !payload.type) {
    return (
      <p className="text-sm italic text-muted-foreground">
        {tone === 'correct' ? 'Câu hỏi tự luận / chấm thủ công (không có đáp án cố định).' : 'Chưa trả lời.'}
      </p>
    );
  }

  const resolvedType = String(payload.type || type);

  if (resolvedType === 'single_choice') {
    const opt = optMap.get(String(payload.selectedOptionId ?? ''));
    if (!opt) return <p className="text-sm italic text-muted-foreground">Chưa chọn phương án.</p>;
    return (
      <div className="rounded-xl border bg-background px-3.5 py-2.5 flex items-start gap-2.5 text-sm">
        <span
          className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
            tone === 'correct'
              ? 'bg-emerald-600 text-white'
              : 'bg-primary text-primary-foreground'
          }`}
        >
          {opt.label}
        </span>
        <div className="pt-0.5">
          <MathContent html={opt.content_html} />
        </div>
      </div>
    );
  }

  if (resolvedType === 'multiple_choice') {
    const ids = (payload.selectedOptionIds as string[]) ?? [];
    if (ids.length === 0) return <p className="text-sm italic text-muted-foreground">Chưa chọn phương án.</p>;
    return (
      <div className="space-y-1.5">
        {ids.map((id) => {
          const opt = optMap.get(id);
          return (
            <div
              key={id}
              className="rounded-xl border bg-background px-3.5 py-2 flex items-start gap-2.5 text-sm"
            >
              <span
                className={`h-6 w-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${
                  tone === 'correct'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-primary text-primary-foreground'
                }`}
              >
                {opt?.label ?? <Check className="h-3.5 w-3.5" />}
              </span>
              <div className="pt-0.5">
                {opt ? <MathContent html={opt.content_html} /> : <span>{id}</span>}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (resolvedType === 'true_false') {
    const stmts = payload.statements as Record<string, boolean> | undefined;
    if (stmts && Object.keys(stmts).length > 0) {
      return (
        <div className="space-y-1.5">
          {options.map((opt) => {
            const val = stmts[opt.id];
            return (
              <div key={opt.id} className="flex items-center justify-between rounded-lg border bg-background px-3 py-1.5 text-sm">
                <span className="font-medium">
                  {opt.label}) {opt.content_html.replace(/<[^>]+>/g, '')}
                </span>
                <Badge variant={val === true ? 'success' : val === false ? 'secondary' : 'outline'}>
                  {val === true ? 'Đúng' : val === false ? 'Sai' : 'Chưa chọn'}
                </Badge>
              </div>
            );
          })}
        </div>
      );
    }
    const val = payload.value;
    if (typeof val !== 'boolean') {
      return <p className="text-sm italic text-muted-foreground">Chưa chọn.</p>;
    }
    return (
      <Badge variant={val ? 'success' : 'secondary'} className="text-sm px-3 py-1">
        {val ? 'Đúng' : 'Sai'}
      </Badge>
    );
  }

  if (resolvedType === 'numeric') {
    const val = payload.value;
    if (val === null || val === undefined) {
      return <p className="text-sm italic text-muted-foreground">Chưa nhập số.</p>;
    }
    const tol = Number(payload.tolerance ?? 0);
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border bg-background px-3.5 py-2 text-base font-mono font-semibold">
        <span>{String(val)}</span>
        {tone === 'correct' && tol > 0 && (
          <span className="text-xs font-normal text-muted-foreground">(±{tol})</span>
        )}
      </div>
    );
  }

  if (resolvedType === 'short_answer') {
    const text = String(payload.text ?? '');
    if (!text) return <p className="text-sm italic text-muted-foreground">Chưa nhập câu trả lời.</p>;
    return (
      <div className="rounded-xl border bg-background px-3.5 py-2.5 text-sm font-medium">
        {text}
      </div>
    );
  }

  if (resolvedType === 'fill_in_blank') {
    const blanks = (payload.blanks as Record<string, string>) ?? {};
    const entries = Object.entries(blanks);
    if (entries.length === 0) return <p className="text-sm italic text-muted-foreground">Chưa điền ô trống.</p>;
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {entries.map(([k, v]) => (
          <div key={k} className="rounded-xl border bg-background px-3 py-2 flex items-center justify-between gap-2 text-sm">
            <Badge variant="outline" className="font-mono shrink-0">
              {k}
            </Badge>
            <span className="font-semibold truncate">{v || '—'}</span>
          </div>
        ))}
      </div>
    );
  }

  if (resolvedType === 'matching' || resolvedType === 'drag_and_drop') {
    const pairs = (payload.pairs as Record<string, string>) ?? {};
    const entries = Object.entries(pairs);
    if (entries.length === 0) return <p className="text-sm italic text-muted-foreground">Chưa nối cặp nào.</p>;
    return (
      <div className="space-y-2">
        {entries.map(([leftId, rightVal]) => {
          const leftOpt = optMap.get(leftId);
          return (
            <div
              key={leftId}
              className="rounded-xl border bg-background px-3 py-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm"
            >
              <div className="font-medium">
                {leftOpt ? <MathContent html={leftOpt.content_html} /> : <span>{leftId}</span>}
              </div>
              <ArrowLeftRight className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="font-semibold text-right">{rightVal || '—'}</div>
            </div>
          );
        })}
      </div>
    );
  }

  if (resolvedType === 'ordering') {
    const ids = (payload.orderedIds as string[]) ?? [];
    if (ids.length === 0) return <p className="text-sm italic text-muted-foreground">Chưa sắp xếp.</p>;
    return (
      <ol className="space-y-2">
        {ids.map((id, i) => {
          const opt = optMap.get(id);
          return (
            <li
              key={`${id}-${i}`}
              className="rounded-xl border bg-background px-3.5 py-2.5 flex items-center gap-3 text-sm"
            >
              <span
                className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  tone === 'correct'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-primary/15 text-primary'
                }`}
              >
                {i + 1}
              </span>
              <div className="font-medium">
                {opt ? <MathContent html={opt.content_html} /> : <span>{id}</span>}
              </div>
            </li>
          );
        })}
      </ol>
    );
  }

  if (resolvedType === 'essay') {
    const html = String(payload.html ?? '');
    if (!html) return <p className="text-sm italic text-muted-foreground">Chưa viết bài.</p>;
    return (
      <div className="rounded-xl border bg-background p-3.5 text-sm">
        <MathContent html={html} />
      </div>
    );
  }

  if (resolvedType === 'file_upload') {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border bg-background px-3.5 py-2 text-sm">
        <FileText className="h-4 w-4 text-primary" />
        <span>{String(payload.fileName ?? 'Tệp đính kèm')}</span>
      </div>
    );
  }

  if (resolvedType === 'external_link') {
    const url = String(payload.url ?? '');
    if (!url) return <p className="text-sm italic text-muted-foreground">Chưa nhập liên kết.</p>;
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        <ExternalLink className="h-4 w-4" />
        {url}
      </a>
    );
  }

  return <p className="text-sm text-muted-foreground">Đã trả lời.</p>;
}
