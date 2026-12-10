import { useEffect, useRef, useState } from "react";
import { monthGrid, PRESETS, resolveRange, startOfDay } from "../../lib/analytics";
import type { DateRange, RangePreset } from "../../lib/analytics";
import { formatDay, monthName } from "../../lib/analytics-format";

export interface RangeChoice {
  preset: RangePreset;
  /** The first and last day (both included) of a custom range. */
  custom: { start: Date; end: Date } | null;
}

interface Props {
  value: RangeChoice;
  /** Today, from the server, so the picker and the numbers agree on what "today" is. */
  now: Date;
  onApply: (choice: RangeChoice) => void;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY = 86_400_000;

const sameDay = (a: Date | null, b: Date | null) => a !== null && b !== null && a.getTime() === b.getTime();
const lastDay = (range: DateRange) => new Date(range.end.getTime() - DAY);

/** The text on the button: the preset's name, or the two dates of a custom range. */
export function rangeLabel(choice: RangeChoice, now: Date): string {
  if (choice.preset !== "custom") return PRESETS.find((preset) => preset.id === choice.preset)?.label ?? "";
  const range = resolveRange("custom", now, choice.custom ?? undefined);
  return `${formatDay(range.start)} – ${formatDay(lastDay(range))}`;
}

export function DateRangePicker({ value, now, onApply }: Props) {
  const today = startOfDay(now);
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<RangePreset>(value.preset);
  const [start, setStart] = useState<Date | null>(null);
  const [end, setEnd] = useState<Date | null>(null);
  const [view, setView] = useState({ year: today.getUTCFullYear(), month: today.getUTCMonth() });
  const root = useRef<HTMLDivElement>(null);

  const load = (choice: RangeChoice) => {
    const range = resolveRange(choice.preset, now, choice.custom ?? undefined);
    const last = lastDay(range);
    setPreset(choice.preset);
    setStart(range.start);
    setEnd(last);
    // The calendar shows the range's last month on the right, so the range is in view.
    const before = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() - 1, 1));
    setView({ year: before.getUTCFullYear(), month: before.getUTCMonth() });
  };

  const openPicker = () => {
    load(value);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pickDay = (day: Date) => {
    setPreset("custom");
    if (start === null || end !== null) {
      setStart(day);
      setEnd(null);
    } else if (day < start) {
      setEnd(start);
      setStart(day);
    } else {
      setEnd(day);
    }
  };

  const step = (months: number) => {
    const next = new Date(Date.UTC(view.year, view.month + months, 1));
    setView({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  };

  const apply = () => {
    if (preset !== "custom") onApply({ preset, custom: null });
    else if (start) onApply({ preset, custom: { start, end: end ?? start } });
    setOpen(false);
  };

  const months = [0, 1].map((offset) => {
    const date = new Date(Date.UTC(view.year, view.month + offset, 1));
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
  });
  const canApply = preset !== "custom" || start !== null;

  return (
    <div className="bx-dr" ref={root}>
      <button type="button" className="bx-dr-btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? setOpen(false) : openPicker())}>
        <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="3" width="12" height="11" rx="2" />
          <path d="M2 6.5h12M5.5 1.8v2.4M10.5 1.8v2.4" />
        </svg>
        <span>{rangeLabel(value, now)}</span>
        <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 4.5l3 3 3-3" />
        </svg>
      </button>
      {open && (
        <div className="bx-dr-pop" role="dialog" aria-label="Choose a date range">
          <ul className="bx-dr-presets">
            {PRESETS.map((item) => (
              <li key={item.id}>
                <button type="button" aria-pressed={preset === item.id} className={preset === item.id ? "is-on" : undefined} onClick={() => load({ preset: item.id, custom: null })}>
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
          <div className="bx-dr-cal">
            <div className="bx-dr-months">
              {months.map(({ year, month }, index) => (
                <div key={`${year}-${month}`} className="bx-dr-month">
                  <div className="bx-dr-title">
                    {index === 0 ? (
                      <button type="button" className="bx-dr-nav" aria-label="Earlier months" onClick={() => step(-1)}>
                        ‹
                      </button>
                    ) : (
                      <span />
                    )}
                    <strong>
                      {monthName(month)} {year}
                    </strong>
                    {index === 1 ? (
                      <button type="button" className="bx-dr-nav" aria-label="Later months" onClick={() => step(1)}>
                        ›
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                  <div className="bx-dr-grid" role="grid">
                    {WEEKDAYS.map((name) => (
                      <span key={name} className="bx-dr-wd">
                        {name}
                      </span>
                    ))}
                    {monthGrid(year, month)
                      .flat()
                      .map((day, cell) => {
                        if (!day) return <span key={`blank-${cell}`} />;
                        const future = day > today;
                        const edge = sameDay(day, start) || sameDay(day, end);
                        const between = start !== null && end !== null && day > start && day < end;
                        return (
                          <button
                            key={day.getTime()}
                            type="button"
                            disabled={future}
                            className={`bx-dr-day${edge ? " is-edge" : ""}${between ? " is-between" : ""}${sameDay(day, today) ? " is-today" : ""}`}
                            aria-pressed={edge}
                            aria-label={formatDay(day)}
                            onClick={() => pickDay(day)}
                          >
                            {day.getUTCDate()}
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
            <div className="bx-dr-foot">
              <button type="button" className="bx-dr-cancel" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="button" className="bx-dr-apply" disabled={!canApply} onClick={apply}>
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
