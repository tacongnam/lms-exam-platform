'use client';

import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/components/ui/button';
import { METRO_TILE_BG, type MetroTileColor } from '@/components/ui/metro-tile';

type FlipAxis = 'x' | 'y';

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
  /** Base interval in ms (defaults to calm 9000ms–16000ms with random jitter) */
  intervalMs?: number;
  className?: string;
}

/**
 * Windows 8 Metro Live Tile:
 * - Performs a real 3D flip (rotateX or rotateY 180deg) with backface-visibility hidden.
 * - Text on the revealed face floats upward into place with staggered delays.
 * - Calm cadence (9s–18s with staggered initial delay) and pauses on hover / hidden tab.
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
  const [state, setState] = React.useState<{
    flipped: boolean;
    axis: FlipAxis;
    tick: number;
  }>({
    flipped: false,
    axis: 'x',
    tick: 0,
  });
  const pausedRef = React.useRef(false);

  React.useEffect(() => {
    if (!hasBack) return;
    const safeBase = Math.max(9000, Math.min(20000, intervalMs));
    let timeoutId: ReturnType<typeof setTimeout>;

    const scheduleNext = (isFirst: boolean) => {
      const delay = isFirst
        ? 3000 + Math.floor(Math.random() * 5000)
        : safeBase + Math.floor(Math.random() * 4500);
      timeoutId = setTimeout(() => {
        if (!pausedRef.current && !document.hidden) {
          setState((prev) => ({
            flipped: !prev.flipped,
            axis: prev.flipped ? prev.axis : Math.random() > 0.5 ? 'x' : 'y',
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

  const rotateTransform = state.flipped
    ? state.axis === 'x'
      ? 'rotateX(180deg)'
      : 'rotateY(180deg)'
    : 'rotateX(0deg) rotateY(0deg)';

  const inner = (
    <div
      className={cn('metro-live-tile-scene select-none', sizeClass, className)}
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
    >
      <div
        className="metro-live-tile-card"
        style={{ transform: rotateTransform }}
      >
        {/* Front Face */}
        <div
          key={`front-${!state.flipped ? state.tick : 'idle'}`}
          className={cn('metro-live-tile-face', METRO_TILE_BG[color])}
        >
          <div className="flex items-start justify-between gap-2">
            <div className={cn('opacity-95', state.tick > 0 && !state.flipped && 'metro-text-float')}>
              {icon}
            </div>
            {metric !== undefined && (
              <span
                className={cn(
                  'text-3xl md:text-4xl font-light leading-none tracking-tight',
                  state.tick > 0 && !state.flipped && 'metro-text-float'
                )}
                style={{ animationDelay: '90ms' }}
              >
                {metric}
              </span>
            )}
          </div>
          <div
            className={cn('pt-1', state.tick > 0 && !state.flipped && 'metro-text-float')}
            style={{ animationDelay: '160ms' }}
          >
            <p className="text-sm font-semibold leading-tight tracking-tight truncate">{title}</p>
            {subtitle && (
              <p className="text-xs opacity-85 leading-snug mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
        </div>

        {/* Back 3D Face with Floating Text */}
        {hasBack && (
          <div
            key={`back-${state.flipped ? state.tick : 'idle'}`}
            className={cn(
              'metro-live-tile-face',
              state.axis === 'x' ? 'metro-live-tile-back-x' : 'metro-live-tile-back-y',
              METRO_TILE_BG[color]
            )}
          >
            <div className="absolute inset-0 bg-black/25 pointer-events-none" />
            <div className="relative z-10 space-y-1 min-w-0">
              {backTitle && (
                <p
                  className={cn(
                    'text-[11px] font-bold uppercase tracking-wider opacity-90 truncate',
                    state.flipped && 'metro-text-float'
                  )}
                  style={{ animationDelay: '180ms' }}
                >
                  {backTitle}
                </p>
              )}
              {backLines.slice(0, 3).map((line, i) => (
                <p
                  key={i}
                  className={cn(
                    'text-xs leading-snug truncate opacity-95',
                    state.flipped && 'metro-text-float'
                  )}
                  style={{ animationDelay: `${260 + i * 70}ms` }}
                >
                  • {line}
                </p>
              ))}
            </div>
            <p
              className={cn(
                'relative z-10 text-[11px] font-semibold opacity-85 truncate',
                state.flipped && 'metro-text-float'
              )}
              style={{ animationDelay: '420ms' }}
            >
              {title} →
            </p>
          </div>
        )}
      </div>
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
