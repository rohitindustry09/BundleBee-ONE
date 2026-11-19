import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

/** Plain form controls in the app's own look: calm, no effects, only short colour and position transitions. */

export function SToggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="bx-switch" onClick={() => onChange(!checked)}>
      <span className="bx-switch-knob" />
    </button>
  );
}

export function SCheckbox({ checked, onChange, children, disabled }: { checked: boolean; onChange: (next: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <label className="bx-check">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.currentTarget.checked)} />
      <span className="bx-check-box" aria-hidden="true">
        <svg viewBox="0 0 12 12" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 6.5l2.2 2.2 4.8-5" />
        </svg>
      </span>
      <span>{children}</span>
    </label>
  );
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Tabs whose chosen pill slides to the one you pick. */
export function STabs<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);

  useIsoLayoutEffect(() => {
    const measure = () => {
      const chosen = root.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (chosen) setThumb((now) => (now && now.x === chosen.offsetLeft && now.w === chosen.offsetWidth ? now : { x: chosen.offsetLeft, w: chosen.offsetWidth }));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [value, options]);

  return (
    <div role="tablist" aria-label={label} className="bx-seg" ref={root} data-ready={thumb ? "" : undefined}>
      {thumb && <span className="bx-seg-thumb" aria-hidden="true" style={{ transform: `translate3d(${thumb.x}px, 0, 0)`, width: thumb.w }} />}
      {options.map((option) => (
        <button key={option.value} type="button" role="tab" aria-selected={option.value === value} className="bx-seg-item" onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SInput({ value, onChange, label, placeholder }: { value: string; onChange: (next: string) => void; label: string; placeholder?: string }) {
  return (
    <span className="bx-search">
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <circle cx="9" cy="9" r="5.5" />
        <path d="M13.2 13.2L17 17" />
      </svg>
      <input type="text" className="bx-input" aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(event.currentTarget.value)} />
    </span>
  );
}

export function SSlider({ value, onChange, label, min = 0, max = 100, step = 1, unit = "" }: { value: number; onChange: (next: number) => void; label: string; min?: number; max?: number; step?: number; unit?: string }) {
  const percent = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <label className="bx-slider">
      <span className="bx-slider-head">
        <span>{label}</span>
        <strong>
          {value}
          {unit}
        </strong>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ ["--fill" as string]: `${percent}%` }} onChange={(event) => onChange(Number(event.currentTarget.value))} />
    </label>
  );
}

/** `value` is from 0 to 1. */
export function SProgress({ value, label, doneLabel }: { value: number; label: string; doneLabel?: string }) {
  const clamped = Math.max(0, Math.min(1, value));
  const done = clamped >= 1;
  return (
    <div className="bx-meter">
      <div className="bx-meter-head">
        <span>{done && doneLabel ? doneLabel : label}</span>
        <strong>{Math.round(clamped * 100)}%</strong>
      </div>
      <div className="bx-meter-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clamped * 100)}>
        <div className="bx-meter-fill" style={{ width: `${clamped * 100}%` }} />
      </div>
    </div>
  );
}

export function STooltip({ text }: { text: string }) {
  return (
    <span className="bx-tip" tabIndex={0} aria-label={text}>
      ?
      <span className="bx-tip-text" role="tooltip">
        {text}
      </span>
    </span>
  );
}

interface ToastApi {
  show: (message: string) => void;
}

const ToastContext = createContext<ToastApi>({ show: () => undefined });

export const useToast = () => useContext(ToastContext);

/** Put once near the top of the app: anything inside can call useToast().show("Saved"). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((next: string) => {
    setMessage(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 3000);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const api = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="bx-toast" role="status" aria-live="polite" data-open={message !== null}>
        {message}
      </div>
    </ToastContext.Provider>
  );
}

/** A dropdown whose list is drawn by the app, so it matches the rest of the interface. */
export function SSelect<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = options.find((option) => option.value === value) ?? options[0];
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const pick = (next: T) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <div className="bx-select" ref={root} onKeyDown={(event) => event.key === "Escape" && setOpen(false)}>
      <button type="button" className="bx-select-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>
        <span>{current?.label}</span>
        <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 4.5l3 3 3-3" />
        </svg>
      </button>
      {open && (
        <ul className="bx-select-list" role="listbox" aria-label={label}>
          {options.map((option) => (
            <li key={option.value} role="option" aria-selected={option.value === value}>
              <button type="button" className="bx-select-opt" data-selected={option.value === value} onClick={() => pick(option.value)}>
                <span>{option.label}</span>
                {option.value === value && (
                  <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2.5 6.5l2.2 2.2 4.8-5" />
                  </svg>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
