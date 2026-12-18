import { useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, CircleDot, CircleMinus, Hourglass } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { STATE_LABEL, STATE_TONE } from '../domain/requests';
import type { AssignmentState, Person } from '../domain/types';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'small' | 'normal';
  loading?: boolean;
};

/** Button with motion variant from the central manifest. Loading keeps size stable and blocks double activation. */
export function Button({ kind = 'secondary', size = 'normal', loading, children, className = '', disabled, ...rest }: BtnProps) {
  const { variant } = useApp();
  const v = kind === 'primary' ? variant('primaryButton') : undefined;
  return (
    <button
      type="button"
      {...rest}
      className={`btn btn-${kind} ${size === 'small' ? 'btn-small' : ''} ${className}`}
      data-variant={v}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function ButtonLink({ to, kind = 'secondary', children, size }: { to: string; kind?: BtnProps['kind']; size?: 'small'; children: ReactNode }) {
  const { variant } = useApp();
  return (
    <Link to={to} className={`btn btn-${kind} ${size === 'small' ? 'btn-small' : ''}`} data-variant={kind === 'primary' ? variant('primaryButton') : undefined}>
      {children}
    </Link>
  );
}

const STATE_ICON = { done: CircleCheck, action: CircleDot, waiting: Hourglass, neutral: CircleMinus } as const;

export function StatePill({ state }: { state: AssignmentState }) {
  const Icon = STATE_ICON[STATE_TONE[state]];
  return (
    <span className="pill" data-tone={STATE_TONE[state]}>
      <Icon size={14} strokeWidth={2.4} aria-hidden="true" />
      {STATE_LABEL[state]}
    </span>
  );
}

export function Pill({ tone, children }: { tone?: 'action' | 'waiting' | 'done' | 'neutral' | 'warn' | 'error' | 'sim'; children: ReactNode }) {
  return (
    <span className="pill" data-tone={tone}>
      {children}
    </span>
  );
}

export function SimBadge({ children = 'Simulación' }: { children?: ReactNode }) {
  return <Pill tone="sim">◇ {children}</Pill>;
}

export function Avatar({ person, orbit = false }: { person?: Person; orbit?: boolean }) {
  return (
    <span className="avatar" data-color={person?.avatarColor ?? 'snow'} data-orbit={orbit || undefined} aria-hidden="true">
      {person?.preferredName.slice(0, 1) ?? '?'}
    </span>
  );
}

/** The one title of a screen. `meta` sits under it (status, due date); `children` sit on the right (actions). */
export function PageHead({ title, meta, children }: { title: string; meta?: ReactNode; children?: ReactNode; eyebrow?: string; lede?: ReactNode }) {
  return (
    <header className="screen-head">
      <div>
        <h1 className="screen-title" tabIndex={-1} data-page-title>
          {title}
        </h1>
        {meta && <div className="screen-meta">{meta}</div>}
      </div>
      {children}
    </header>
  );
}

export function Callout({ tone, title, children }: { tone?: 'error' | 'warn' | 'ok' | 'sim'; title?: string; children?: ReactNode }) {
  return (
    <div className="callout" data-tone={tone} role={tone === 'error' ? 'alert' : undefined}>
      {title && <p style={{ fontWeight: 700 }}>{title}</p>}
      {children}
    </div>
  );
}

export function EmptyState({ title, children, level = 'p' }: { title: string; children?: ReactNode; level?: 'p' | 'h1' | 'h2' }) {
  const Title = level;
  return (
    <div className="card-flat stack" style={{ textAlign: 'center', padding: 'var(--s-6)' }}>
      <Title className="display" style={{ fontSize: '1.6rem' }}>
        {title}
      </Title>
      {children && <div className="muted">{children}</div>}
    </div>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="stack" aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}

/** Single-select segmented filter with motion variant (sliding token or fill). */
export function FilterTokens<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { variant } = useApp();
  const v = variant('filters');
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number } | null>(null);
  useLayoutEffect(() => {
    if (v !== 'a') return;
    const el = wrap.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (el) setBox({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth });
  }, [value, v, options.length]);
  return (
    <div className="tokens" role="group" aria-label={label} data-variant={v} ref={wrap}>
      {v === 'a' && box && <span className="tokens-indicator" style={{ width: box.w, transform: `translate(${box.x}px, ${box.y}px)` }} aria-hidden="true" />}
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && (
        <span className="hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
      {error && (
        <span className="field-error" id={`${id}-error`}>
          {error}
        </span>
      )}
    </div>
  );
}

export function CheckIcon({ animate }: { animate?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" className={animate ? 'check-draw' : undefined} aria-hidden="true">
      <path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
