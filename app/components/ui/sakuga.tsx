import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

/**
 * React wrappers for the Sakuga VFX controls (MIT, from github.com/finktheartist/sakuga-vfx), copied unchanged into
 * public/sakuga-vfx/. Each control is a custom element that a plain script defines; the first one loaded sets up one
 * effects canvas shared by all. They are drawn only in the browser, so until a script has loaded they are empty tags.
 */

const loading = new Map<string, Promise<void>>();

function loadControl(name: string): Promise<void> {
  const known = loading.get(name);
  if (known) return known;
  const promise = new Promise<void>((resolve) => {
    if (typeof document === "undefined" || customElements.get(`sakuga-${name}`)) return resolve();
    const script = document.createElement("script");
    script.src = `/sakuga-vfx/${name}.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });
  loading.set(name, promise);
  return promise;
}

function useControl(name: string) {
  useEffect(() => {
    void loadControl(name);
  }, [name]);
}

/** Listens to a custom element's event for as long as the component lives. */
function useElementEvent(ref: React.RefObject<HTMLElement | null>, type: string, handler: (event: Event) => void) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const listener = (event: Event) => latest.current(event);
    element.addEventListener(type, listener);
    return () => element.removeEventListener(type, listener);
  }, [ref, type]);
}

type Checked = HTMLElement & { checked: boolean };
type Valued = HTMLElement & { value: string };

// ---- toggle ----------------------------------------------------------------------------------

/** The on/off switch whose flip is drawn: the knob smears across and throws up a splash. */
export function SToggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  useControl("toggle");
  const ref = useRef<Checked>(null);
  useElementEvent(ref, "change", () => ref.current && onChange(ref.current.checked));
  // A change that came from the page (not a flip) moves the switch without the drawing.
  useEffect(() => {
    if (ref.current && "checked" in ref.current && ref.current.checked !== checked) ref.current.checked = checked;
  }, [checked]);
  return <sakuga-toggle ref={ref} label={label} {...(checked ? { checked: "" } : {})} {...(disabled ? { disabled: "" } : {})} style={{ margin: 0 }} />;
}

// ---- checkbox --------------------------------------------------------------------------------

export function SCheckbox({ checked, onChange, children, disabled }: { checked: boolean; onChange: (next: boolean) => void; children: ReactNode; disabled?: boolean }) {
  useControl("checkbox");
  const ref = useRef<Checked>(null);
  useElementEvent(ref, "change", () => ref.current && onChange(ref.current.checked));
  useEffect(() => {
    if (ref.current && "checked" in ref.current && ref.current.checked !== checked) ref.current.checked = checked;
  }, [checked]);
  return (
    <sakuga-checkbox ref={ref} {...(checked ? { checked: "" } : {})} {...(disabled ? { disabled: "" } : {})}>
      {children}
    </sakuga-checkbox>
  );
}

// ---- tabs ------------------------------------------------------------------------------------

/** Tabs whose raised tab slides to the one you pick. They only draw the tabs: the page shows the content. */
export function STabs<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  useControl("tabs");
  const ref = useRef<HTMLElement & { selected: number }>(null);
  useElementEvent(ref, "change", (event) => {
    const detail = (event as CustomEvent<{ value: string }>).detail;
    if (detail && detail.value !== value) onChange(detail.value as T);
  });
  useEffect(() => {
    const index = options.findIndex((option) => option.value === value);
    if (ref.current && index >= 0 && "selected" in ref.current && ref.current.selected !== index) ref.current.selected = index;
  }, [value, options]);
  const selected = Math.max(0, options.findIndex((option) => option.value === value));
  return (
    <sakuga-tabs ref={ref} label={label} selected={String(selected)}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </sakuga-tabs>
  );
}

// ---- input -----------------------------------------------------------------------------------

export function SInput({ value, onChange, label, placeholder }: { value: string; onChange: (next: string) => void; label: string; placeholder?: string }) {
  useControl("input");
  const ref = useRef<Valued>(null);
  useElementEvent(ref, "input", () => ref.current && onChange(ref.current.value));
  useEffect(() => {
    if (ref.current && "value" in ref.current && ref.current.value !== value) ref.current.value = value;
  }, [value]);
  return <sakuga-input ref={ref} label={label} placeholder={placeholder} />;
}

// ---- slider ----------------------------------------------------------------------------------

export function SSlider({ value, onChange, label, min = 0, max = 100, step = 1, unit = "" }: { value: number; onChange: (next: number) => void; label: string; min?: number; max?: number; step?: number; unit?: string }) {
  useControl("slider");
  const ref = useRef<Valued>(null);
  useElementEvent(ref, "change", () => ref.current && onChange(Number(ref.current.value)));
  useEffect(() => {
    if (ref.current && "value" in ref.current && Number(ref.current.value) !== value) ref.current.value = String(value);
  }, [value]);
  return <sakuga-slider ref={ref} label={label} min={String(min)} max={String(max)} step={String(step)} value={String(value)} unit={unit} />;
}

// ---- progress --------------------------------------------------------------------------------

/** A loading bar with a storm cloud on its leading edge. `value` is from 0 to 1. */
export function SProgress({ value, label, doneLabel }: { value: number; label: string; doneLabel?: string }) {
  useControl("progress");
  const ref = useRef<HTMLElement & { set: (n: number, instant?: boolean) => void }>(null);
  useEffect(() => {
    let cancelled = false;
    void loadControl("progress").then(() => {
      if (!cancelled && ref.current && typeof ref.current.set === "function") ref.current.set(Math.max(0, Math.min(1, value)));
    });
    return () => {
      cancelled = true;
    };
  }, [value]);
  return <sakuga-progress ref={ref} label={label} {...(doneLabel ? { "done-label": doneLabel } : {})} />;
}

// ---- tooltip ---------------------------------------------------------------------------------

/** A small "?" whose hint springs out like a speech bubble. */
export function STooltip({ text }: { text: string }) {
  useControl("tooltip");
  return <sakuga-tooltip text={text} />;
}

// ---- toast: one host for the whole app ---------------------------------------------------------

interface ToastApi {
  show: (message: string) => void;
}

const ToastContext = createContext<ToastApi>({ show: () => undefined });

export const useToast = () => useContext(ToastContext);

/** Put once near the top of the app: anything inside can call useToast().show("Saved"). */
export function ToastProvider({ children }: { children: ReactNode }) {
  useControl("toast");
  const ref = useRef<HTMLElement & { show: (message: string) => void }>(null);
  const [pending, setPending] = useState<string | null>(null);
  const show = useCallback((message: string) => {
    void loadControl("toast").then(() => {
      if (ref.current && typeof ref.current.show === "function") ref.current.show(message);
      else setPending(message);
    });
  }, []);
  useEffect(() => {
    if (pending && ref.current && typeof ref.current.show === "function") {
      ref.current.show(pending);
      setPending(null);
    }
  }, [pending]);
  const api = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <sakuga-toast ref={ref} style={{ position: "fixed", left: 24, bottom: 24, zIndex: 50 }} />
    </ToastContext.Provider>
  );
}
