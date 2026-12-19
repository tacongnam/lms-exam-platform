import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/components/ui/button';

export type MetroTileColor =
  | 'cyan'
  | 'teal'
  | 'cobalt'
  | 'blue'
  | 'emerald'
  | 'green'
  | 'purple'
  | 'magenta'
  | 'orange'
  | 'crimson'
  | 'slate'
  | 'steel';

export const METRO_TILE_BG: Record<MetroTileColor, string> = {
  cyan: 'bg-[#008299] text-white',
  teal: 'bg-[#00ABA9] text-white',
  cobalt: 'bg-[#0050EF] text-white',
  blue: 'bg-[#2672EC] text-white',
  emerald: 'bg-[#008A00] text-white',
  green: 'bg-[#00A600] text-white',
  purple: 'bg-[#5133AB] text-white',
  magenta: 'bg-[#D80073] text-white',
  orange: 'bg-[#D24726] text-white',
  crimson: 'bg-[#AC193D] text-white',
  slate: 'bg-[#1D1D1D] text-white',
  steel: 'bg-[#464E59] text-white',
};

export interface MetroTileProps {
  title: string;
  subtitle?: string;
  metric?: string | number;
  icon?: React.ReactNode;
  color?: MetroTileColor;
  size?: 'sm' | 'md' | 'wide' | 'lg';
  href?: string;
  className?: string;
  children?: React.ReactNode;
}

export function MetroTile({
  title,
  subtitle,
  metric,
  icon,
  color = 'cyan',
  size = 'md',
  href,
  className,
  children,
}: MetroTileProps) {
  const sizeClass =
    size === 'wide'
      ? 'col-span-2 min-h-[132px]'
      : size === 'lg'
      ? 'col-span-2 row-span-2 min-h-[200px]'
      : size === 'sm'
      ? 'col-span-1 min-h-[108px]'
      : 'col-span-1 min-h-[132px]';

  const content = (
    <div
      className={cn(
        'metro-tile relative flex flex-col justify-between p-4 select-none overflow-hidden',
        METRO_TILE_BG[color],
        sizeClass,
        className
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

      {children ? <div className="my-2">{children}</div> : null}

      <div className="pt-2">
        <p className="text-sm font-semibold leading-tight tracking-tight">{title}</p>
        {subtitle && (
          <p className="text-xs opacity-85 leading-snug mt-0.5 truncate">{subtitle}</p>
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className={cn('block', size === 'wide' || size === 'lg' ? 'col-span-2' : 'col-span-1')}>
        {content}
      </Link>
    );
  }

  return content;
}

export function MetroSectionHeader({
  title,
  actionLabel,
  actionHref,
}: {
  title: string;
  actionLabel?: string;
  actionHref?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b-2 border-foreground/15 pb-2">
      <h2 className="text-lg font-light tracking-tight text-foreground">{title}</h2>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="text-xs font-semibold uppercase tracking-wider text-[var(--role-primary)] hover:underline"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
