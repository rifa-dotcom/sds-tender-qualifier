'use client';

import clsx from 'clsx';
import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';

// ---------------------------------------------------------------------------
// Local primitives with a shadcn-shaped API. Kept in-repo rather than pulled
// from the shadcn CLI so the project installs and builds with no network step
// and no Radix peer-dependency churn. Swap them for shadcn components later
// without touching call sites — the props line up.
// ---------------------------------------------------------------------------

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

const BUTTON_VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-ink-soft disabled:bg-slate-300 disabled:text-slate-500',
  secondary: 'bg-white text-ink border border-surface-edge hover:border-ink/40 hover:bg-surface-sunk disabled:opacity-50',
  ghost: 'bg-transparent text-ink/70 hover:text-ink hover:bg-surface-sunk',
  danger: 'bg-verdict-nonfit text-white hover:brightness-110',
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }
>(function Button({ className, variant = 'primary', size = 'md', ...props }, ref) {
  return (
    <button
      ref={ref}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors',
        'disabled:cursor-not-allowed',
        size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-sm',
        BUTTON_VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
});

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx('rounded-lg border border-surface-edge bg-white shadow-panel', className)} {...props} />;
}

export function CardHeader({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-surface-edge px-5 py-3.5">
      <div>
        <h2 className="display text-[15px]">{title}</h2>
        {hint && <p className="mt-0.5 text-[12.5px] text-ink/55">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

const BADGE_TONES = {
  neutral: 'bg-surface-sunk text-ink/70 border-surface-edge',
  fit: 'bg-verdict-fitbg text-verdict-fit border-verdict-fit/25',
  review: 'bg-verdict-reviewbg text-verdict-review border-verdict-review/25',
  nonfit: 'bg-verdict-nonfitbg text-verdict-nonfit border-verdict-nonfit/25',
  low: 'bg-verdict-lowbg text-verdict-low border-verdict-low/25',
  ink: 'bg-ink text-white border-ink',
} as const;

export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({ tone = 'neutral', children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium leading-tight', BADGE_TONES[tone], className)}>
      {children}
    </span>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="eyebrow text-ink/50">{label}</span>
      {hint && <span className="mt-0.5 block text-[12px] text-ink/50">{hint}</span>}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

export const inputClass =
  'w-full rounded-md border border-surface-edge bg-white px-3 py-2 text-sm text-ink placeholder:text-ink/35 focus:border-ink focus:outline-none';

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="hazard-mark mb-5 flex h-9 w-9 items-center justify-center border-2 border-dashed border-surface-edge" />
      <h3 className="display text-[15px]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-ink/55">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, body, onRetry }: { title: string; body?: string; onRetry?: () => void }) {
  return (
    <div className="rounded-lg border border-verdict-nonfit/30 bg-verdict-nonfitbg px-5 py-4">
      <p className="display text-[14px] text-verdict-nonfit">{title}</p>
      {body && <p className="mt-1 text-[13px] leading-relaxed text-ink/70">{body}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={clsx('inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent', className)}
      role="status"
      aria-label="Working"
    />
  );
}
