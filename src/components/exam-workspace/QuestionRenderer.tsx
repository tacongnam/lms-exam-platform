'use client';

import * as React from 'react';
import {
  DndContext,
  closestCenter,
  useDraggable,
  useDroppable,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowUpDown, GripVertical, Plus, X } from 'lucide-react';
import { MathContent } from './MathContent';
import { QrPdfSubmissionCard, parseQrPdfPrompt } from './QrPdfSubmissionCard';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import type { AnswerPayload, ExamQuestion } from '@/types/exam';

/** Deterministic Fisher-Yates shuffle seeded by attemptId + questionId */
function seededShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const nextRand = () => {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    return ((hash >>> 0) % 10000) / 10000;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function SortableOrderItem({
  id,
  index,
  label,
  onRemove,
}: {
  id: string;
  index: number;
  label: string;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center justify-between gap-3 rounded-none border bg-card p-3.5 text-sm shadow-xs"
    >
      <div
        {...attributes}
        {...listeners}
        className="flex items-center gap-3 flex-1 cursor-grab active:cursor-grabbing"
      >
        <ArrowUpDown className="h-4 w-4 text-muted-foreground shrink-0" />
        <span className="h-6 w-6 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center shrink-0">
          {index + 1}
        </span>
        <MathContent html={label} />
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="rounded-none p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
        title="Bỏ thẻ này khỏi kết quả"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function DraggablePoolCard({
  id,
  label,
  onPick,
}: {
  id: string;
  label: string;
  onPick: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `pool::${id}`,
  });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`inline-flex items-center gap-2 rounded-none border bg-card px-3.5 py-2 text-sm font-medium shadow-xs ${
        isDragging ? 'opacity-60 ring-2 ring-primary' : 'hover:border-primary'
      }`}
    >
      <span
        {...listeners}
        {...attributes}
        className="inline-flex items-center gap-1.5 cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
        <MathContent html={label} inline />
      </span>
      <button
        type="button"
        onClick={onPick}
        className="rounded-none p-0.5 text-primary hover:bg-primary/10"
        title="Chọn thẻ này"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function DroppableOrderZone({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'order-target' });
  return (
    <div
      ref={setNodeRef}
      className={`min-h-[96px] rounded-none border-2 border-dashed p-3 space-y-2 transition-colors ${
        isOver ? 'border-primary bg-primary/5' : 'border-border bg-muted/20'
      }`}
    >
      {children}
    </div>
  );
}

function DraggableMatchChip({ id, text }: { id: string; text: string }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`inline-flex items-center gap-2 rounded-none border bg-card px-3.5 py-2 text-sm font-medium cursor-grab active:cursor-grabbing shadow-sm ${
        isDragging ? 'opacity-60 ring-2 ring-primary' : 'hover:border-primary'
      }`}
    >
      <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
      <span>{text}</span>
    </div>
  );
}

function DroppableMatchSlot({
  id,
  leftHtml,
  assignedValue,
  onClear,
}: {
  id: string;
  leftHtml: string;
  assignedValue: string;
  onClear: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`grid grid-cols-2 gap-3 items-center rounded-none border p-3 transition-colors ${
        isOver ? 'border-primary bg-primary/10' : 'bg-card'
      }`}
    >
      <div className="text-sm font-medium">
        <MathContent html={leftHtml} />
      </div>
      <div className="min-h-[40px] rounded-none border border-dashed px-3 py-2 flex items-center justify-between text-sm bg-muted/30">
        {assignedValue ? (
          <>
            <span className="font-medium text-primary">{assignedValue}</span>
            <button type="button" onClick={onClear} className="text-xs text-muted-foreground hover:text-destructive">
              Bỏ
            </button>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">Kéo đáp án vào đây...</span>
        )}
      </div>
    </div>
  );
}

export const QuestionRenderer = React.memo(function QuestionRenderer({
  question,
  answer,
  attemptId,
  onChange,
}: {
  question: ExamQuestion;
  answer: AnswerPayload | undefined;
  userId?: string;
  attemptId: string;
  onChange: (next: AnswerPayload) => void;
  onFilePickerToggle?: (isOpen: boolean) => void;
}) {
  // Shuffle options deterministically per attempt & question so students don't see answers in exact correct order
  const shuffledOrderOptions = React.useMemo(
    () => seededShuffle(question.options, `${attemptId}:${question.id}:order`),
    [question.options, attemptId, question.id]
  );

  const shuffledMatchChips = React.useMemo(
    () =>
      seededShuffle(
        question.options.filter((o) => Boolean(o.match_target)),
        `${attemptId}:${question.id}:match`
      ),
    [question.options, attemptId, question.id]
  );

  // Ordering: placed IDs vs available pool IDs (removes by option ID, preserving duplicates)
  const placedOrderIds = answer?.type === 'ordering' ? answer.orderedIds ?? [] : [];
  const availableOrderOptions = shuffledOrderOptions.filter((o) => !placedOrderIds.includes(o.id));

  function handleOrderDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    if (activeId.startsWith('pool::')) {
      const optId = activeId.replace(/^pool::/, '');
      if (placedOrderIds.includes(optId)) return;
      if (overId === 'order-target') {
        onChange({ type: 'ordering', orderedIds: [...placedOrderIds, optId] });
      } else {
        const idx = placedOrderIds.indexOf(overId);
        const next = [...placedOrderIds];
        if (idx >= 0) next.splice(idx, 0, optId);
        else next.push(optId);
        onChange({ type: 'ordering', orderedIds: next });
      }
      return;
    }

    if (activeId !== overId && overId !== 'order-target') {
      const oldIndex = placedOrderIds.indexOf(activeId);
      const newIndex = placedOrderIds.indexOf(overId);
      if (oldIndex !== -1 && newIndex !== -1) {
        onChange({ type: 'ordering', orderedIds: arrayMove(placedOrderIds, oldIndex, newIndex) });
      }
    }
  }

  const [assignedMatchChipIds, setAssignedMatchChipIds] = React.useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    if (answer?.type === 'matching' && answer.pairs) {
      const usedChipIds = new Set<string>();
      for (const [slotId, val] of Object.entries(answer.pairs)) {
        const found = shuffledMatchChips.find(
          (c) => (c.match_target ?? '') === val && !usedChipIds.has(c.id)
        );
        if (found) {
          initial[slotId] = found.id;
          usedChipIds.add(found.id);
        }
      }
    }
    return initial;
  });

  function handleMatchDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    const raw = String(active.id);
    const parts = raw.split('::');
    const chipOptId = parts[1];
    const targetValue = parts.slice(2).join('::');
    const slotId = String(over.id).replace(/^slot::/, '');
    const currentPairs = answer?.type === 'matching' ? { ...answer.pairs } : {};
    currentPairs[slotId] = targetValue;
    setAssignedMatchChipIds((prev) => ({ ...prev, [slotId]: chipOptId }));
    onChange({ type: 'matching', pairs: currentPairs });
  }

  const blankOptions = React.useMemo(
    () =>
      question.options.length > 0
        ? question.options
        : [{ id: 'fallback-1', label: 'blank1', content_html: '', sort_order: 0 }],
    [question.options]
  );

  const inlineBlankResult = React.useMemo(() => {
    if (question.type !== 'fill_in_blank') return null;
    const parts = question.prompt_html.split(/(\[[^\]]+\])/g);
    const matchedLabels = new Set<string>();
    const hasInlineTokens = parts.some((p) => /^\[[^\]]+\]$/.test(p));
    if (!hasInlineTokens) return null;
    parts.forEach((p) => {
      const m = p.match(/^\[([^\]]+)\]$/);
      if (m) matchedLabels.add(m[1]);
    });
    const remainingOptions = blankOptions.filter((b) => !matchedLabels.has(b.label));
    return { parts, remainingOptions };
  }, [question.type, question.prompt_html, blankOptions]);

  const qrPdfConfig = React.useMemo(
    () => parseQrPdfPrompt(question.prompt_html),
    [question.prompt_html]
  );

  if (qrPdfConfig.isQrPdf) {
    const blanks = answer?.type === 'fill_in_blank' ? answer.blanks ?? {} : {};
    const currentCode =
      question.type === 'fill_in_blank'
        ? String(blanks[qrPdfConfig.blankLabel] ?? '')
        : answer?.type === 'short_answer'
        ? String(answer.text ?? '')
        : answer?.type === 'external_link'
        ? String(answer.note ?? answer.url ?? '')
        : '';

    return (
      <div className="space-y-4">
        <QrPdfSubmissionCard
          config={qrPdfConfig}
          value={currentCode}
          onChangeValue={(nextCode) => {
            if (question.type === 'fill_in_blank') {
              onChange({
                type: 'fill_in_blank',
                blanks: { ...blanks, [qrPdfConfig.blankLabel]: nextCode },
              });
            } else if (question.type === 'external_link') {
              onChange({
                type: 'external_link',
                url: nextCode,
                note: nextCode,
              });
            } else {
              onChange({ type: 'short_answer', text: nextCode });
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {question.type === 'fill_in_blank' && inlineBlankResult ? (
        <div className="text-base leading-loose">
          {inlineBlankResult.parts.map((part, idx) => {
            const match = part.match(/^\[([^\]]+)\]$/);
            if (match) {
              const label = match[1];
              const blanks = answer?.type === 'fill_in_blank' ? answer.blanks ?? {} : {};
              const val = String(blanks[label] ?? '');
              return (
                <input
                  key={`${label}-${idx}`}
                  type="text"
                  value={val}
                  placeholder={label}
                  onChange={(e) =>
                    onChange({
                      type: 'fill_in_blank',
                      blanks: { ...blanks, [label]: e.target.value },
                    })
                  }
                  className="inline-block w-36 mx-1.5 px-2.5 py-0.5 rounded-none border-2 border-primary/50 bg-background text-base font-medium focus:border-primary focus:outline-none align-baseline"
                />
              );
            }
            return <MathContent key={idx} html={part} inline />;
          })}
        </div>
      ) : (
        <MathContent html={question.prompt_html} />
      )}

      {question.media_urls && question.media_urls.length > 0 && (
        <div className="space-y-2">
          {question.media_urls.map((media, idx) => (
            <div key={idx} className="rounded-none border p-2 bg-muted/20">
              {media.type === 'image' && (
                <img src={media.url} alt={media.caption ?? 'Hình ảnh câu hỏi'} className="max-h-72 rounded" />
              )}
              {media.type === 'audio' && <audio controls src={media.url} className="w-full" />}
              {media.type === 'video' && <video controls src={media.url} className="max-h-72 w-full rounded" />}
            </div>
          ))}
        </div>
      )}

      {/* 0. Text-only block */}
      {question.type === 'text' && null}

      {/* 1. Single Choice */}
      {question.type === 'single_choice' && (
        <div className="space-y-2.5">
          {question.options.map((opt) => {
            const selected = answer?.type === 'single_choice' && answer.selectedOptionId === opt.id;
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-3 rounded-none border p-3.5 cursor-pointer transition-colors ${
                  selected ? 'border-primary bg-primary/5' : 'hover:bg-accent/50'
                }`}
              >
                <input
                  type="radio"
                  name={`q-${question.id}`}
                  checked={Boolean(selected)}
                  onChange={() => onChange({ type: 'single_choice', selectedOptionId: opt.id })}
                  className="mt-1"
                />
                <div className="text-base flex gap-2">
                  <span className="font-semibold">{opt.label}.</span>
                  <MathContent html={opt.content_html} />
                </div>
              </label>
            );
          })}
        </div>
      )}

      {/* 2. Multiple Choice */}
      {question.type === 'multiple_choice' && (
        <div className="space-y-2.5">
          {question.options.map((opt) => {
            const current = answer?.type === 'multiple_choice' ? answer.selectedOptionIds : [];
            const checked = current.includes(opt.id);
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-3 rounded-none border p-3.5 cursor-pointer transition-colors ${
                  checked ? 'border-primary bg-primary/5' : 'hover:bg-accent/50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(checked)}
                  onChange={() => {
                    const next = checked
                      ? current.filter((id) => id !== opt.id)
                      : [...current, opt.id];
                    onChange({ type: 'multiple_choice', selectedOptionIds: next });
                  }}
                  className="mt-1"
                />
                <div className="text-base flex gap-2">
                  <span className="font-semibold">{opt.label}.</span>
                  <MathContent html={opt.content_html} />
                </div>
              </label>
            );
          })}
        </div>
      )}

      {/* 3. Short Answer */}
      {question.type === 'short_answer' && (
        <Input
          placeholder="Nhập câu trả lời ngắn..."
          value={answer?.type === 'short_answer' ? String(answer.text ?? '') : ''}
          onChange={(e) => onChange({ type: 'short_answer', text: e.target.value })}
        />
      )}

      {/* 4. Numeric */}
      {question.type === 'numeric' && (
        <Input
          type="number"
          step="any"
          placeholder="Nhập giá trị số..."
          value={
            answer?.type === 'numeric' && answer.value !== null && answer.value !== undefined
              ? String(answer.value)
              : ''
          }
          onChange={(e) =>
            onChange({
              type: 'numeric',
              value: e.target.value === '' ? null : Number(e.target.value),
            })
          }
        />
      )}

      {/* 5. True / False (Hỗ trợ cả đơn và nhiều ý kiểu THPT Quốc gia a, b, c, d) */}
      {question.type === 'true_false' && (
        question.options.length > 0 ? (
          <div className="space-y-2.5">
            {question.options.map((opt) => {
              const stmts = answer?.type === 'true_false' ? answer.statements ?? {} : {};
              const curVal = stmts[opt.id];
              return (
                <div
                  key={opt.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-none border p-3.5"
                >
                  <div className="flex items-start gap-2 text-base flex-1 min-w-[200px]">
                    <span className="font-semibold">{opt.label})</span>
                    <MathContent html={opt.content_html} />
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {[
                      { label: 'Đúng', val: true },
                      { label: 'Sai', val: false },
                    ].map((btn) => (
                      <Button
                        key={btn.label}
                        type="button"
                        size="sm"
                        variant={curVal === btn.val ? 'default' : 'outline'}
                        onClick={() =>
                          onChange({
                            type: 'true_false',
                            statements: { ...stmts, [opt.id]: btn.val },
                          })
                        }
                      >
                        {btn.label}
                      </Button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex gap-3">
            {[
              { label: 'Đúng', val: true },
              { label: 'Sai', val: false },
            ].map((item) => {
              const active = answer?.type === 'true_false' && answer.value === item.val;
              return (
                <Button
                  key={item.label}
                  type="button"
                  variant={active ? 'default' : 'outline'}
                  onClick={() => onChange({ type: 'true_false', value: item.val })}
                >
                  {item.label}
                </Button>
              );
            })}
          </div>
        )
      )}

      {/* 6. Fill in the Blank (Fallback list only for blanks not inline in prompt_html) */}
      {question.type === 'fill_in_blank' &&
        (inlineBlankResult ? inlineBlankResult.remainingOptions : blankOptions).length > 0 && (
          <div className="space-y-3">
            {(inlineBlankResult ? inlineBlankResult.remainingOptions : blankOptions).map((blank, i) => {
              const blanks = answer?.type === 'fill_in_blank' ? answer.blanks ?? {} : {};
              const val = String(blanks[blank.label] ?? '');
              return (
                <div key={blank.id} className="flex items-center gap-3">
                  <span className="text-sm font-semibold w-28 shrink-0">
                    Ô trống {i + 1} ({blank.label}):
                  </span>
                  <Input
                    value={val}
                    onChange={(e) =>
                      onChange({
                        type: 'fill_in_blank',
                        blanks: { ...blanks, [blank.label]: e.target.value },
                      })
                    }
                    placeholder={`Nhập đáp án cho [${blank.label}]`}
                  />
                </div>
              );
            })}
          </div>
        )}

      {/* 7. Drag and Drop */}
      {question.type === 'drag_and_drop' && (
        <div className="space-y-2">
          {question.options.map((slot) => {
            const placements = answer?.type === 'drag_and_drop' ? answer.placements ?? {} : {};
            return (
              <div key={slot.id} className="flex items-center justify-between gap-3 rounded-none border p-3">
                <span className="text-sm font-medium">{slot.label}</span>
                <select
                  className="rounded-none border bg-background px-3 py-1.5 text-sm"
                  value={String(placements[slot.id] ?? '')}
                  onChange={(e) =>
                    onChange({
                      type: 'drag_and_drop',
                      placements: { ...placements, [slot.id]: e.target.value },
                    })
                  }
                >
                  <option value="">Chọn mục tương ứng...</option>
                  {shuffledOrderOptions.map((opt) => (
                    <option key={opt.id} value={String(opt.match_target ?? opt.label)}>
                      {opt.match_target ?? opt.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      )}

      {/* 8. Matching (Shuffled right-hand chips!) */}
      {question.type === 'matching' && (
        <DndContext collisionDetection={closestCenter} onDragEnd={handleMatchDragEnd}>
          <div className="space-y-4">
            <div className="rounded-none border bg-muted/20 p-3 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">
                Kéo các thẻ đáp án (đã xáo trộn) bên dưới thả vào vế tương ứng (thẻ đã kéo sẽ gỡ khỏi kho):
              </p>
              <div className="flex flex-wrap gap-2">
                {shuffledMatchChips
                  .filter((o) => !Object.values(assignedMatchChipIds).includes(o.id))
                  .map((o) => (
                    <DraggableMatchChip
                      key={o.id}
                      id={`chip::${o.id}::${o.match_target}`}
                      text={o.match_target ?? ''}
                    />
                  ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {question.options.map((item) => {
                const pairs = answer?.type === 'matching' ? answer.pairs ?? {} : {};
                return (
                  <DroppableMatchSlot
                    key={item.id}
                    id={`slot::${item.id}`}
                    leftHtml={item.content_html}
                    assignedValue={String(pairs[item.id] ?? '')}
                    onClear={() => {
                      const next = { ...pairs };
                      delete next[item.id];
                      setAssignedMatchChipIds((prev) => {
                        const copy = { ...prev };
                        delete copy[item.id];
                        return copy;
                      });
                      onChange({ type: 'matching', pairs: next });
                    }}
                  />
                );
              })}
            </div>
          </div>
        </DndContext>
      )}

      {/* 9. Ordering (Shuffled pool cards!) */}
      {question.type === 'ordering' && (
        <DndContext collisionDetection={closestCenter} onDragEnd={handleOrderDragEnd}>
          <div className="space-y-4">
            <div className="rounded-none border bg-muted/20 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">
                Thẻ có sẵn (đã xáo trộn — kéo hoặc bấm + để đưa vào thứ tự):
              </p>
              {availableOrderOptions.length === 0 ? (
                <p className="text-xs italic text-muted-foreground">Đã đưa toàn bộ thẻ vào danh sách sắp xếp.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {availableOrderOptions.map((opt) => (
                    <DraggablePoolCard
                      key={opt.id}
                      id={opt.id}
                      label={opt.content_html || opt.label || opt.id}
                      onPick={() =>
                        onChange({ type: 'ordering', orderedIds: [...placedOrderIds, opt.id] })
                      }
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">Thứ tự sắp xếp của bạn:</p>
              <DroppableOrderZone>
                {placedOrderIds.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Kéo thẻ vào đây theo đúng thứ tự từ trên xuống dưới...
                  </p>
                ) : (
                  <SortableContext items={placedOrderIds} strategy={verticalListSortingStrategy}>
                    <div className="space-y-2">
                      {placedOrderIds.map((id, idx) => {
                        const opt = question.options.find((o) => o.id === id);
                        return (
                          <SortableOrderItem
                            key={id}
                            id={id}
                            index={idx}
                            label={opt?.content_html || opt?.label || id}
                            onRemove={() =>
                              onChange({
                                type: 'ordering',
                                orderedIds: placedOrderIds.filter((item) => item !== id),
                              })
                            }
                          />
                        );
                      })}
                    </div>
                  </SortableContext>
                )}
              </DroppableOrderZone>
            </div>
          </div>
        </DndContext>
      )}

      {/* 10. Essay */}
      {question.type === 'essay' && (
        <textarea
          rows={8}
          className="w-full rounded-none border border-input bg-background p-3.5 text-base"
          placeholder="Nhập bài làm tự luận của bạn tại đây..."
          value={answer?.type === 'essay' ? String(answer.html ?? '') : ''}
          onChange={(e) => onChange({ type: 'essay', html: e.target.value })}
        />
      )}

      {/* 11. External Link */}
      {question.type === 'external_link' && (
        <div className="space-y-2">
          <Input
            type="url"
            placeholder="https://..."
            value={answer?.type === 'external_link' ? String(answer.url ?? '') : ''}
            onChange={(e) =>
              onChange({
                type: 'external_link',
                url: e.target.value,
                note: answer?.type === 'external_link' ? answer.note : '',
              })
            }
          />
          <Input
            placeholder="Ghi chú thêm (nếu có)..."
            value={answer?.type === 'external_link' ? String(answer.note ?? '') : ''}
            onChange={(e) =>
              onChange({
                type: 'external_link',
                url: answer?.type === 'external_link' ? answer.url : '',
                note: e.target.value,
              })
            }
          />
        </div>
      )}
    </div>
  );
});
