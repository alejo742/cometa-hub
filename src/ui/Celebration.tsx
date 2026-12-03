import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../app/AppContext';

/**
 * Submission confirmation. Static content is always present and announced;
 * the celebration (comet or stamp) is decoration only and never delays anything.
 */
export function SubmissionConfirmation({ title, reference, children, play = true }: { title: string; reference: string; children?: ReactNode; play?: boolean }) {
  const { variant } = useApp();
  const v = play ? variant('submissionSuccess') : 'off';
  const card = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const [path, setPath] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (v !== 'a' || !card.current || !marker.current) return;
    const c = card.current.getBoundingClientRect();
    const m = marker.current.getBoundingClientRect();
    const tx = m.left - c.left + m.width / 2 - 23;
    const ty = m.top - c.top + m.height / 2 - 9;
    const sy = c.height - 20;
    setPath(`M 10 ${sy} C ${tx * 0.35} ${sy - 80}, ${tx * 0.7} ${ty - 40}, ${tx} ${ty}`);
  }, [v, reference]);

  return (
    <div className="card green shadow confirm-card" ref={card} tabIndex={-1} data-confirmation>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'start' }}>
        <div className="stack" style={{ gap: 'var(--s-2)' }}>
          <p className="eyebrow">{title}</p>
          <p className="confirm-ref">
            <span className="sr-only">Referencia </span>
            {reference}
          </p>
        </div>
        {v === 'b' || v === 'off' ? (
          <span className="stamp" data-animate={v === 'b' || undefined} aria-hidden="true">
            Recibido
            <br />✓
          </span>
        ) : (
          <span ref={marker} className="pill" aria-hidden="true">
            ● Historial
          </span>
        )}
      </div>
      {children}
      {v === 'a' && path && (
        <svg className="comet" style={{ offsetPath: `path('${path}')` }} viewBox="0 0 46 18" aria-hidden="true">
          <defs>
            <linearGradient id="tail" x1="0" x2="1">
              <stop offset="0" stopColor="#ff68ff" stopOpacity="0" />
              <stop offset="1" stopColor="#ff68ff" />
            </linearGradient>
          </defs>
          <path d="M0 9 L34 4 L34 14 Z" fill="url(#tail)" />
          <circle cx="37" cy="9" r="7" fill="#ffec00" stroke="#000" strokeWidth="2" />
        </svg>
      )}
    </div>
  );
}
