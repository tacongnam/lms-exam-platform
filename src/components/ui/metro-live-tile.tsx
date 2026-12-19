'use client';

import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/components/ui/button';
import { METRO_TILE_BG, type MetroTileColor } from '@/components/ui/metro-tile';

type FlipDir = 'up' | 'down' | 'left' | 'right';
const DIRECTIONS: FlipDir[] = ['up', 'down', 'left', 'right'];

export interface MetroLiveTileProps {
  title: string;
  subtitle?: string;
  metric?: string | number;
  icon?: React.ReactNode;
  color?: MetroTileColor;
  size?: 'sm' | 'md' | 'wide';
  href?: string;
  /** Back face headline when the tile flips */
  backTitle?: string;
  /** Up to 3 crisp short lines shown on the flipped face */
  backLines?: string[];
  /** Base interval in ms (defaults to calm 9000ms–16000ms with random jitter so it's never distracting) */
  intervalMs?: number;
  className?: string;
}

/**
 * Windows 8 Metro Live Tile:
 * - Uses pure CSS @keyframes keyed by flip counter so every flip visibly slides
 *   in/out in a random direction (up / down / left / right).
 * - Calm cadence (9s–18s with staggered initial delay).
 * - Pauses on hover & when tab is hidden for 4GB RAM Chrome friendliness.
 */
export const MetroLiveTile = React.memo(function MetroLiveTile({
  title,
  subtitle,
  metric,
  icon,
  color = 'cyan',
  size = 'md',
  href,
  backTitle,
  backLines = [],
  intervalMs = 11000,
  className,
}: MetroLiveTileProps) {
  const hasBack = Boolean(backTitle || backLines.length > 0);
  const [flipState, setFlipState] = React.useState<{
    flipped: boolean;
    dir: FlipDir;
    tick: number;
  }>({
    flipped: false,
    dir: 'up',
    tick: 0,
  });
  const pausedRef = React.useRef(false);

  React.useEffect(() => {
    if (!hasBack) return;
    const safeBase = Math.max(9000, Math.min(20000, intervalMs));
    let timeoutId: ReturnType<typeof setTimeout>;

    const scheduleNext = (isFirst: boolean) => {
      const delay = isFirst
        ? 3500 + Math.floor(Math.random() * 5000)
        : safeBase + Math.floor(Math.random() * 4000);
      timeoutId = setTimeout(() => {
        if (!pausedRef.current && !document.hidden) {
          setFlipState((prev) => ({
            flipped: !prev.flipped,
            dir: DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)],
            tick: prev.tick + 1,
          }));
        }
        scheduleNext(false);
      }, delay);
    };

    scheduleNext(true);
    return () => clearTimeout(timeoutId);
  }, [hasBack, intervalMs]);

  const sizeClass =
    size === 'wide'
      ? 'col-span-2 h-[136px]'
      : size === 'sm'
      ? 'col-span-1 h-[112px]'
      : 'col-span-1 h-[136px]';

  const { flipped, dir, tick } = flipState;

  const frontClass =
    tick === 0
      ? 'translate-x-0 translate-y-0'
      : flipped
      ? `metro-tile-out-${dir}`
      : `metro-tile-in-${dir}`;

  const backClass =
    tick === 0
      ? 'translate-y-full pointer-events-none'
      : flipped
      ? `metro-tile-in-${dir}`
      : `metro-tile-out-${dir} pointer-events-none`;

  const inner = (
    <div
      className={cn(
        'metro-live-tile select-none relative overflow-hidden',
        METRO_TILE_BG[color],
        sizeClass,
        className
      )}
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
    >
      {/* Front Face */}
      <div
        key={`f-${tick}`}
        className={cn(
          'absolute inset-0 flex flex-col justify-between p-4 will-change-transform',
          frontClass
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="opacity-95">{icon}</div>
          {metric !== undefined && (
            <span className="text-3xl md:text-4xl font-light leading-none tracking-tight">
              {metric}
            </span>
          )}
        </div>
        <div className="pt-1">
          <p className="text-sm font-semibold leading-tight tracking-tight truncate">{title}</p>
          {subtitle && (
            <p className="text-xs opacity-85 leading-snug mt-0.5 truncate">{subtitle}</p>
          )}
        </div>
      </div>

      {/* Back Live Face */}
      {hasBack && (
        <div
          key={`b-${tick}`}
          className={cn(
            'absolute inset-0 flex flex-col justify-between p-4 bg-black/25 will-change-transform',
            backClass
          )}
        >
          <div className="space-y-1 min-w-0">
            {backTitle && (
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-90 truncate">
                {backTitle}
              </p>
            )}
            {backLines.slice(0, 3).map((line, i) => (
              <p key={i} className="text-xs leading-snug truncate opacity-95">
                • {line}
              </p>
            ))}
          </div>
          <p className="text-[11px] font-semibold opacity-85 truncate">{title} →</p>
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={cn('block', size === 'wide' ? 'col-span-2' : 'col-span-1')}
      >
        {inner}
      </Link>
    );
  }

  return inner;
});
