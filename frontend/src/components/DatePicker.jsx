import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';

const cx = (...c) => c.filter(Boolean).join(' ');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']; // Monday-first (India)

/* value format is always 'yyyy-mm-dd' (local), same as <input type="date"> */
const pad = (n) => String(n).padStart(2, '0');
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};
const display = (s) => {
  const d = parse(s);
  return d ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
};

function buildMonth(year, month) {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // Monday = 0
  const start = new Date(year, month, 1 - offset);
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

const POP_W = 296;
const POP_H = 360;

/**
 * Calendar date picker.
 * <DatePicker value="2026-12-08" onChange={(v) => ...} label="Invoice date" required min="2026-01-01" />
 */
export default function DatePicker({
  value,
  onChange,
  label,
  hint,
  required,
  placeholder = 'Select date',
  min,
  max,
  clearable = true,
  className,
  inputClassName,
  title,
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('days'); // days | months | years
  const selected = parse(value);
  const [cursor, setCursor] = useState(() => selected || new Date()); // month being shown + keyboard focus
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const popRef = useRef(null);
  const minD = parse(min);
  const maxD = parse(max);
  const todayKey = toKey(new Date());

  const disabled = useCallback((d) => (minD && d < minD) || (maxD && d > maxD), [minD, maxD]);

  const place = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const below = vh - r.bottom;
    const top = below < POP_H + 12 && r.top > below ? Math.max(8, r.top - POP_H - 6) : r.bottom + 6;
    const left = Math.min(Math.max(8, r.left), vw - POP_W - 8);
    setPos({ top, left });
  }, []);

  const openPicker = () => {
    setCursor(selected || new Date());
    setView('days');
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (popRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onMove = () => place();
    document.addEventListener('mousedown', onDown);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, place]);

  const pick = (d) => {
    if (disabled(d)) return;
    onChange(toKey(d));
    setOpen(false);
    btnRef.current?.focus();
  };

  const shiftMonth = (n) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, Math.min(c.getDate(), 28)));

  const onKeyDown = (e) => {
    if (!open) {
      if (['ArrowDown', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openPicker();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // don't also close a surrounding modal
      setOpen(false);
      return;
    }
    if (view !== 'days') return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (step) {
      e.preventDefault();
      setCursor((c) => new Date(c.getFullYear(), c.getMonth(), c.getDate() + step));
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      shiftMonth(e.key === 'PageUp' ? -1 : 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick(cursor);
    }
  };

  const days = useMemo(() => buildMonth(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const yearStart = cursor.getFullYear() - 5;

  const popover =
    open &&
    pos &&
    createPortal(
      <div
        ref={popRef}
        role="dialog"
        aria-label="Choose date"
        style={{ top: pos.top, left: pos.left, width: POP_W }}
        className="animate-pop-in fixed z-[70] rounded-xl border border-slate-200 bg-white p-3 shadow-pop [transform-origin:top_left]"
        onKeyDown={onKeyDown}
      >
        {/* header */}
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setView(view === 'days' ? 'months' : 'days')}
            className="rounded-lg px-2 py-1 text-sm font-semibold text-ink transition-colors hover:bg-slate-100"
          >
            {view === 'years' ? `${yearStart} – ${yearStart + 11}` : `${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`}
          </button>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Previous"
              onClick={() => (view === 'days' ? shiftMonth(-1) : setCursor((c) => new Date(c.getFullYear() - (view === 'years' ? 12 : 1), c.getMonth(), 1)))}
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next"
              onClick={() => (view === 'days' ? shiftMonth(1) : setCursor((c) => new Date(c.getFullYear() + (view === 'years' ? 12 : 1), c.getMonth(), 1)))}
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {view === 'days' && (
          <>
            <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400">
              {WEEKDAYS.map((w) => <div key={w} className="py-1.5">{w}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5">
              {days.map((d) => {
                const key = toKey(d);
                const inMonth = d.getMonth() === cursor.getMonth();
                const isSel = key === value;
                const isToday = key === todayKey;
                const isCursor = key === toKey(cursor);
                const off = disabled(d);
                return (
                  <button
                    type="button"
                    key={key}
                    disabled={off}
                    onClick={() => pick(d)}
                    className={cx(
                      'relative mx-auto flex h-9 w-9 items-center justify-center rounded-lg text-[13px] transition-colors',
                      isSel
                        ? 'bg-brand-700 font-semibold text-white shadow-sm'
                        : off
                          ? 'cursor-not-allowed text-slate-300'
                          : inMonth
                            ? 'text-slate-700 hover:bg-brand-50 hover:text-brand-800'
                            : 'text-slate-300 hover:bg-slate-50',
                      isCursor && !isSel && 'ring-2 ring-brand-500/30',
                      isToday && !isSel && 'font-semibold text-brand-700'
                    )}
                  >
                    {d.getDate()}
                    {isToday && <span className={cx('absolute bottom-1 h-1 w-1 rounded-full', isSel ? 'bg-white' : 'bg-brand-500')} />}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {view === 'months' && (
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {MONTHS.map((m, i) => {
              const active = selected && selected.getFullYear() === cursor.getFullYear() && selected.getMonth() === i;
              return (
                <button
                  type="button"
                  key={m}
                  onClick={() => { setCursor(new Date(cursor.getFullYear(), i, 1)); setView('days'); }}
                  className={cx('rounded-lg py-3 text-sm transition-colors', active ? 'bg-brand-700 font-semibold text-white' : 'text-slate-700 hover:bg-brand-50')}
                >
                  {m.slice(0, 3)}
                </button>
              );
            })}
            <button type="button" onClick={() => setView('years')} className="col-span-3 mt-1 rounded-lg py-1.5 text-xs font-medium text-brand-700 hover:bg-brand-50">
              Choose year
            </button>
          </div>
        )}

        {view === 'years' && (
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {Array.from({ length: 12 }, (_, i) => yearStart + i).map((y) => (
              <button
                type="button"
                key={y}
                onClick={() => { setCursor(new Date(y, cursor.getMonth(), 1)); setView('months'); }}
                className={cx('rounded-lg py-3 text-sm transition-colors', selected?.getFullYear() === y ? 'bg-brand-700 font-semibold text-white' : 'text-slate-700 hover:bg-brand-50')}
              >
                {y}
              </button>
            ))}
          </div>
        )}

        {/* footer */}
        <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
          {clearable && !required ? (
            <button type="button" onClick={() => { onChange(''); setOpen(false); }} className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-ink">
              Clear
            </button>
          ) : <span />}
          <button
            type="button"
            disabled={disabled(new Date(new Date().setHours(0, 0, 0, 0)))}
            onClick={() => pick(new Date(new Date().setHours(0, 0, 0, 0)))}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-40"
          >
            Today
          </button>
        </div>
      </div>,
      document.body
    );

  return (
    <div className={className}>
      {label && (
        <label className="label">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="relative">
        <button
          ref={btnRef}
          type="button"
          title={title}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => (open ? setOpen(false) : openPicker())}
          onKeyDown={onKeyDown}
          className={cx('input flex items-center gap-2 text-left', open && 'border-brand-500 ring-4 ring-brand-500/15', inputClassName)}
        >
          <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
          <span className={cx('flex-1 truncate', !value && 'text-slate-400')}>{display(value) || placeholder}</span>
        </button>
        {clearable && !required && value && (
          <button
            type="button"
            aria-label="Clear date"
            onClick={() => onChange('')}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        {/* keeps native "required" form validation working */}
        {required && (
          <input tabIndex={-1} aria-hidden="true" required value={value || ''} onChange={() => {}} className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0" />
        )}
      </div>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
      {popover}
    </div>
  );
}
