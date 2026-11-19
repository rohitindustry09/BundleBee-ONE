import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { Icon, IconTile } from "./icons";

/** The building blocks of the app's own look (see app/styles/ui.css). Everything is plain React and CSS. */

const cx = (...names: (string | false | undefined | null)[]) => names.filter(Boolean).join(" ");
const stagger = (index: number): CSSProperties => ({ ["--i" as string]: index });

// ---- page ------------------------------------------------------------------------------------

interface PageProps {
  title: string;
  subtitle?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
  children: ReactNode;
}

/** The BundleBee mark: a honey hexagon with a bee's stripes and wings. */
export function BeeMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <ellipse cx="11" cy="7" rx="4" ry="2.4" transform="rotate(-28 11 7)" fill="#fff" stroke="#1c1608" strokeWidth="1.3" />
      <ellipse cx="21" cy="7" rx="4" ry="2.4" transform="rotate(28 21 7)" fill="#fff" stroke="#1c1608" strokeWidth="1.3" />
      <path d="M16 4l11 6.4v12.8L16 30 5 23.2V10.4z" fill="#f4b400" stroke="#1c1608" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8 14.2h16M7.4 18.6h17.2M9 23h14" stroke="#1c1608" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Page({ title, subtitle, back, actions, children }: PageProps) {
  return (
    <main className="bx-page">
      <div className="bx-brandbar">
        <BeeMark />
        <strong>BundleBee</strong>
        <span>Bundles and upsells</span>
      </div>
      <header className="bx-head">
        <div>
          {back && (
            <nav className="bx-crumbs" aria-label="Breadcrumb">
              <Link className="bx-back" to={back.to}>
                <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7.5 2.5L4 6l3.5 3.5" />
                </svg>
                {back.label}
              </Link>
              <span className="bx-crumb-sep" aria-hidden="true">
                /
              </span>
              <span className="bx-crumb-here" aria-current="page">
                {title}
              </span>
            </nav>
          )}
          <h1 className="bx-title">{title}</h1>
          {subtitle && <p className="bx-sub">{subtitle}</p>}
        </div>
        {actions && <div className="bx-actions">{actions}</div>}
      </header>
      {children}
    </main>
  );
}

export function Card({ children, index = 0, lift, className, id }: { children: ReactNode; index?: number; lift?: boolean; className?: string; id?: string }) {
  return (
    <section id={id} className={cx("bx-card", lift && "bx-card--lift", className)} style={stagger(index)}>
      {children}
    </section>
  );
}

// ---- buttons and links -----------------------------------------------------------------------

type Variant = "primary" | "amber" | "secondary" | "ghost" | "danger" | "light";

interface ButtonProps {
  children: ReactNode;
  variant?: Variant;
  /** Kept so callers can say a button is secondary in size; Shopify buttons have one size. */
  small?: boolean;
  /** An in-app route. */
  to?: string;
  /** An outside address, opened in a new tab. */
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  label?: string;
  /** Fill the width of the space it is in. */
  full?: boolean;
}

/** Shopify's own button, so every button in the app looks and behaves like the rest of the Shopify admin. */
export function Button({ children, variant = "secondary", to, href, onClick, disabled, loading, label, full }: ButtonProps) {
  const polaris: "primary" | "secondary" | "tertiary" = variant === "primary" || variant === "amber" ? "primary" : variant === "ghost" || variant === "danger" ? "tertiary" : "secondary";
  const common = {
    variant: polaris,
    tone: variant === "danger" ? ("critical" as const) : undefined,
    disabled: disabled || undefined,
    loading: loading || undefined,
    accessibilityLabel: label,
    inlineSize: full ? ("fill" as const) : undefined,
  };
  if (to) {
    return (
      <s-button {...common} href={to}>
        {children}
      </s-button>
    );
  }
  if (href) {
    return (
      <s-button {...common} href={href} target="_blank">
        {children}
      </s-button>
    );
  }
  return (
    <s-button {...common} onClick={onClick}>
      {children}
    </s-button>
  );
}

// ---- small things ----------------------------------------------------------------------------

export type Tone = "ok" | "warn" | "bad" | "info" | "plain";

export function Badge({ tone = "plain", children, dot = true }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return <span className={cx("bx-badge", tone !== "plain" && `bx-badge--${tone}`, !dot && "bx-badge--plain")}>{children}</span>;
}

export function Notice({ tone, title, children, action }: { tone: "warn" | "bad" | "info"; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={`bx-notice bx-notice--${tone}`} role={tone === "bad" ? "alert" : "status"}>
      <span className="bx-notice-icon" aria-hidden="true">
        {tone === "info" ? "i" : "!"}
      </span>
      <div className="bx-notice-body">
        <div>
          <strong>{title}</strong>
          {children}
        </div>
        {action && <div className="bx-row">{action}</div>}
      </div>
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="bx-switch" disabled={disabled} onClick={() => onChange(!checked)}><span className="bx-switch-knob" /></button>;
}

export function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  return (
    <div className="bx-tabs" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" className="bx-tab" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon: string; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="bx-empty">
      <IconTile name={icon} large />
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}

// ---- numbers that count up -------------------------------------------------------------------

/** A number that eases up from 0 the first time it appears (and follows the value after that). */
export function useCountUp(target: number, ms = 900): number {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !Number.isFinite(target)) {
      setShown(target);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = origin + (target - origin) * eased;
      setShown(value);
      from.current = value;
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return shown;
}

interface StatProps {
  label: string;
  /** The number, animated. */
  value: number;
  /** How the number is written, such as money or a count. */
  format?: (value: number) => string;
  note?: ReactNode;
  index?: number;
  /** An icon name from the icon set. */
  icon?: string;
}

export function Stat({ label, value, format = (n) => String(Math.round(n)), note, index = 0, icon }: StatProps) {
  const shown = useCountUp(value);
  return (
    <Card index={index} lift>
      <div className="bx-stat">
        <div className="bx-stat-head">
          {icon && (
            <span className="bx-stat-icon">
              <Icon name={icon} size={16} />
            </span>
          )}
          <span className="bx-stat-label">{label}</span>
        </div>
        <span className="bx-stat-value">{format(shown)}</span>
        {note && <span className="bx-stat-note">{note}</span>}
      </div>
    </Card>
  );
}

/** A heading for a block of the page, with a line of help and something on the right. */
export function Section({ title, note, action }: { title: string; note?: ReactNode; action?: ReactNode }) {
  return (
    <div className="bx-section">
      <div>
        <h2 className="bx-h2">{title}</h2>
        {note && <p className="bx-section-note">{note}</p>}
      </div>
      {action}
    </div>
  );
}

/** A slim bar that fills to a share of the total. */
export function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const share = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className="bx-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={label}>
      <span style={{ width: `${share}%` }} />
    </div>
  );
}

// ---- a confirmation dialog -------------------------------------------------------------------

export function ConfirmDialog({ open, title, children, confirm, onConfirm, onCancel }: { open: boolean; title: string; children: ReactNode; confirm: string; onConfirm: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className="bx-dialog" onClose={onCancel} aria-labelledby="bx-dialog-title">
      <h2 id="bx-dialog-title">{title}</h2>
      <p>{children}</p>
      <div className="bx-actions" style={{ justifyContent: "flex-end" }}>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" onClick={onConfirm}>
          {confirm}
        </Button>
      </div>
    </dialog>
  );
}

export { cx, stagger };
