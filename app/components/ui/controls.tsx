import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  ReactNode,
} from "react";
import { useAppBridge } from "@shopify/app-bridge-react";

/** Plain form controls in the app's own look: calm, no effects, only short colour and position transitions. */

export function SToggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="bx-switch"
      onClick={() => onChange(!checked)}
    >
      <span className="bx-switch-knob" />
    </button>
  );
}

export function SCheckbox({
  checked,
  onChange,
  children,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className="bx-check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span className="bx-check-box" aria-hidden="true">
        <svg
          viewBox="0 0 12 12"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2.5 6.5l2.2 2.2 4.8-5" />
        </svg>
      </span>
      <span>{children}</span>
    </label>
  );
}

const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Tabs whose chosen pill slides to the one you pick. */
export function STabs<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);

  useIsoLayoutEffect(() => {
    const measure = () => {
      const chosen = root.current?.querySelector<HTMLElement>(
        '[aria-selected="true"]',
      );
      if (chosen)
        setThumb((now) =>
          now && now.x === chosen.offsetLeft && now.w === chosen.offsetWidth
            ? now
            : { x: chosen.offsetLeft, w: chosen.offsetWidth },
        );
    };
    measure();
    // Fonts arriving or the window changing move the tabs: the pill follows.
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    if (root.current) observer?.observe(root.current);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [value, options]);

  const move = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const at = options.findIndex((option) => option.value === value);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? options.length - 1
          : (at + (event.key === "ArrowRight" ? 1 : -1) + options.length) %
            options.length;
    onChange(options[next]!.value);
    root.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  return (
    // The tablist hands focus between its tabs with the arrow keys; the tabs themselves are the buttons.
    // eslint-disable-next-line jsx-a11y/interactive-supports-focus
    <div
      role="tablist"
      aria-label={label}
      className="bx-seg"
      ref={root}
      data-ready={thumb ? "" : undefined}
      onKeyDown={move}
    >
      {thumb && (
        <span
          className="bx-seg-thumb"
          aria-hidden="true"
          style={{
            transform: `translate3d(${thumb.x}px, 0, 0)`,
            width: thumb.w,
          }}
        />
      )}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === value}
          tabIndex={option.value === value ? 0 : -1}
          className="bx-seg-item"
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SInput({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  label: string;
  placeholder?: string;
}) {
  return (
    <span className="bx-search">
      <svg
        viewBox="0 0 20 20"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="9" cy="9" r="5.5" />
        <path d="M13.2 13.2L17 17" />
      </svg>
      <input
        type="text"
        className="bx-input"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </span>
  );
}

/** `value` is from 0 to 1. */
export function SProgress({
  value,
  label,
  doneLabel,
}: {
  value: number;
  label: string;
  doneLabel?: string;
}) {
  const clamped = Math.max(0, Math.min(1, value));
  const done = clamped >= 1;
  return (
    <div className="bx-meter">
      <div className="bx-meter-head">
        <span>{done && doneLabel ? doneLabel : label}</span>
        <strong>{Math.round(clamped * 100)}%</strong>
      </div>
      <div
        className="bx-meter-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped * 100)}
      >
        <div className="bx-meter-fill" style={{ width: `${clamped * 100}%` }} />
      </div>
    </div>
  );
}

interface ToastApi {
  show: (message: string) => void;
}

const ToastContext = createContext<ToastApi>({ show: () => undefined });

export const useToast = () => useContext(ToastContext);

/** Put once near the top of the app: anything inside can call useToast().show("Saved"). The message is Shopify's own toast. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const shopify = useAppBridge();
  const show = useCallback(
    (message: string) => {
      shopify.toast.show(message);
    },
    [shopify],
  );
  const api = useMemo(() => ({ show }), [show]);
  return <ToastContext.Provider value={api}>{children}</ToastContext.Provider>;
}

/** A dropdown whose list is drawn by the app, so it matches the rest of the interface. With `title` it is a form field:
 *  the title above, the details below, and the list's options walkable with the arrow keys. */
export function SSelect<T extends string>({
  value,
  options,
  onChange,
  label,
  title,
  details,
  block,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  title?: string;
  details?: string;
  block?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const focusOnOpen = useRef<"chosen" | null>(null);
  const current =
    options.find((option) => option.value === value) ?? options[0];
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      const target = event.target as Node;
      if (
        root.current &&
        !root.current.contains(target) &&
        !list.current?.contains(target)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  useEffect(() => {
    if (!open || !focusOnOpen.current) return;
    focusOnOpen.current = null;
    const chosen = list.current?.querySelector<HTMLElement>(
      '[aria-selected="true"]',
    );
    (
      chosen ?? list.current?.querySelector<HTMLElement>("[role=option]")
    )?.focus();
  }, [open]);
  // As a form field the list is placed on the screen from the button's position, so no card edge can cut it off.
  const [spot, setSpot] = useState<CSSProperties | null>(null);
  const place = useCallback(() => {
    const box = button.current?.getBoundingClientRect();
    if (!box) return;
    const below = window.innerHeight - box.bottom - 12;
    const above = box.top - 12;
    const flip = below < 160 && above > below;
    setSpot({
      position: "fixed",
      left: box.left,
      width: box.width,
      minWidth: 0,
      top: flip ? "auto" : box.bottom + 6,
      bottom: flip ? window.innerHeight - box.top + 6 : "auto",
      maxHeight: Math.max(120, Math.min(264, flip ? above : below)),
    });
  }, []);
  useIsoLayoutEffect(() => {
    if (!open || !block) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, block, place]);
  const pick = (next: T) => {
    onChange(next);
    setOpen(false);
    button.current?.focus();
  };
  const walk = (event: ReactKeyboardEvent<HTMLElement>) => {
    const items = Array.from(
      list.current?.querySelectorAll<HTMLElement>("[role=option]") ?? [],
    );
    const at = items.indexOf(event.target as HTMLElement);
    const go = (index: number) => {
      event.preventDefault();
      items[Math.max(0, Math.min(items.length - 1, index))]?.focus();
    };
    if (event.key === "ArrowDown") go(at + 1);
    else if (event.key === "ArrowUp") go(at - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(items.length - 1);
    else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (event.key === "Tab") setOpen(false);
  };
  const arrow = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape" && open) {
      setOpen(false);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    focusOnOpen.current = "chosen";
    setOpen(true);
  };
  // As a form field the list is drawn at the app's root, outside every card: a card's blur makes a fixed list measure from the
  // card's corner instead of the screen, which moved it away from its field.
  const host =
    block && open ? (root.current?.closest(".bx") ?? document.body) : null;
  const menu = (
    <ul
      ref={list}
      className={
        block ? "bx-select-list bx-select-list--float" : "bx-select-list"
      }
      role="listbox"
      aria-label={label}
      style={block ? (spot ?? undefined) : undefined}
      onKeyDown={walk}
    >
      {options.map((option) => (
        <li key={option.value} role="presentation">
          <button
            type="button"
            role="option"
            aria-selected={option.value === value}
            className="bx-select-opt"
            data-selected={option.value === value}
            onClick={() => pick(option.value)}
          >
            <span>{option.label}</span>
            {option.value === value && (
              <svg
                viewBox="0 0 12 12"
                width="12"
                height="12"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2.5 6.5l2.2 2.2 4.8-5" />
              </svg>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <div
      className={block ? "bx-select bx-select--field" : "bx-select"}
      ref={root}
    >
      {title && <span className="bx-select-title">{title}</span>}
      <div className="bx-select-box">
        <button
          ref={button}
          type="button"
          className="bx-select-btn"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={label}
          onClick={() => setOpen(!open)}
          onKeyDown={arrow}
        >
          <span>{current?.label}</span>
          <svg
            viewBox="0 0 12 12"
            width="12"
            height="12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 4.5l3 3 3-3" />
          </svg>
        </button>
        {open && (host ? createPortal(menu, host) : menu)}
      </div>
      {details && <span className="bx-select-details">{details}</span>}
    </div>
  );
}
