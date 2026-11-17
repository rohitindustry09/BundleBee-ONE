import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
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
        <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 6.5l2.2 2.2 4.8-5" />
        </svg>
      </span>
      <span>{children}</span>
    </label>
  );
}

export function STabs<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="bx-seg">
      {options.map((option) => (
        <button key={option.value} type="button" role="tab" aria-selected={option.value === value} className="bx-seg-item" onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SInput({ value, onChange, label, placeholder }: { value: string; onChange: (next: string) => void; label: string; placeholder?: string }) {
  return <input type="search" className="bx-input" aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(event.currentTarget.value)} />;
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
