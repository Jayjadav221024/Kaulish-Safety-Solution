import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LoaderCircle, X, Inbox, TriangleAlert } from 'lucide-react';
import { isOverdue } from '../utils/helpers';

const cx = (...c) => c.filter(Boolean).join(' ');

/* ---------------- Button ---------------- */
const VARIANTS = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 shadow-sm',
  secondary: 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300 shadow-sm',
  ghost: 'text-slate-600 hover:bg-slate-100',
  danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
  'danger-ghost': 'text-red-600 hover:bg-red-50',
  soft: 'bg-brand-50 text-brand-800 hover:bg-brand-100',
};
const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-sm gap-2 rounded-lg',
  icon: 'h-9 w-9 justify-center rounded-lg',
};

export function Button({ variant = 'primary', size = 'md', loading, icon: Icon, children, className, ...props }) {
  return (
    <button
      className={cx(
        'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition active:scale-[0.98]',
        'focus-visible:ring-4 focus-visible:ring-brand-500/20 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : Icon && <Icon className="h-4 w-4" />}
      {children}
    </button>
  );
}

/* ---------------- Form fields ---------------- */
export function Field({ label, hint, error, required, className, children }) {
  return (
    <div className={className}>
      {label && (
        <label className="label">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1 text-xs text-red-600">{error}</p>
      ) : (
        hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>
      )}
    </div>
  );
}

export function Input({ label, hint, error, required, className, inputClassName, ...props }) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      <input className={cx('input', error && 'border-red-400', inputClassName)} required={required} {...props} />
    </Field>
  );
}

export function Select({ label, hint, required, className, children, ...props }) {
  return (
    <Field label={label} hint={hint} required={required} className={className}>
      <select className="input pr-8" required={required} {...props}>
        {children}
      </select>
    </Field>
  );
}

export function Textarea({ label, hint, className, rows = 3, ...props }) {
  return (
    <Field label={label} hint={hint} className={className}>
      <textarea className="input resize-y" rows={rows} {...props} />
    </Field>
  );
}

export function Toggle({ checked, onChange, label, description }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 inline-flex h-5 w-9 shrink-0 rounded-full transition',
          checked ? 'bg-brand-600' : 'bg-slate-200'
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition',
            checked && 'translate-x-4'
          )}
        />
      </button>
      <span>
        <span className="block text-sm font-semibold text-slate-700">{label}</span>
        {description && <span className="block text-xs text-slate-500">{description}</span>}
      </span>
    </label>
  );
}

/* ---------------- Layout bits ---------------- */
export function PageHeader({ title, subtitle, actions, back }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 sm:mb-6">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {back}
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight text-ink sm:text-[28px]">{title}</h1>
          {subtitle && <p className="mt-0.5 text-[13px] text-slate-500 sm:mt-1 sm:text-sm">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className, bodyClassName }) {
  return (
    <div className={cx('card', className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
          {actions}
        </div>
      )}
      <div className={cx('p-5', bodyClassName)}>{children}</div>
    </div>
  );
}

export function Spinner({ className = 'h-6 w-6' }) {
  return <LoaderCircle className={cx('animate-spin text-brand-600', className)} />;
}

export function PageLoader() {
  return (
    <div className="animate-fade-in flex h-64 items-center justify-center [animation-delay:120ms]">
      <Spinner className="h-8 w-8" />
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 ring-8 ring-brand-50/40">
        <Icon className="h-7 w-7" />
      </div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ---------------- Badges ---------------- */
/** Small pill with a number, perfectly centred (fixed height + min width = a circle for 1 digit). */
export function CountBadge({ count, active, className }) {
  return (
    <span
      className={cx(
        'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-semibold tabular-nums transition-colors',
        active ? 'bg-brand-100 text-brand-700' : 'bg-slate-200/80 text-slate-500',
        className
      )}
    >
      {count ?? 0}
    </span>
  );
}

const BADGE = {
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  partial: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  unpaid: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  overdue: 'bg-red-50 text-red-700 ring-red-600/20',
  open: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  converted: 'bg-violet-50 text-violet-700 ring-violet-600/20',
};
const BADGE_LABEL = { paid: 'Paid', partial: 'Partially Paid', unpaid: 'Unpaid', overdue: 'Overdue', open: 'Open', converted: 'Invoiced' };

export function StatusBadge({ doc }) {
  const status = isOverdue(doc) ? 'overdue' : doc.status;
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset', BADGE[status])}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {BADGE_LABEL[status] || status}
    </span>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' };
  // Rendered into <body> so no transformed/overflow-hidden parent can clip or misplace it.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="animate-fade-in absolute inset-0 bg-ink/50" onClick={onClose} />
      <div className={cx('animate-sheet-up relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-xl', widths[size])}>
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-6 py-5">{children}</div>
        {footer && <div className="flex shrink-0 justify-end gap-2 rounded-b-none border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:rounded-b-xl">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Delete', loading, danger = true }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </>
      }
    >
      <div className="flex gap-4">
        <div className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', danger ? 'bg-red-50 text-red-600' : 'bg-brand-50 text-brand-600')}>
          <TriangleAlert className="h-5 w-5" />
        </div>
        <p className="pt-2 text-sm text-slate-600">{message}</p>
      </div>
    </Modal>
  );
}

/* ---------------- Combobox (searchable picker that also accepts free text) ---------------- */
export function Combobox({
  value,
  onChange,
  onSelect,
  options,
  getLabel = (o) => o.name,
  filterKeys = ['name'],
  renderOption,
  placeholder,
  footer,
  className,
  inputClassName,
  autoFocus,
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef(null);

  const filtered = useMemo(() => {
    const q = (value || '').toLowerCase().trim();
    if (!q) return options.slice(0, 50);
    return options
      .filter((o) => filterKeys.some((k) => String(k.split('.').reduce((v, p) => v?.[p], o) || '').toLowerCase().includes(q)))
      .slice(0, 50);
  }, [value, options, filterKeys]);

  useEffect(() => {
    const onDoc = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const choose = (o) => {
    onSelect(o);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) return setOpen(true);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && filtered[active]) {
      e.preventDefault();
      choose(filtered[active]);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={ref} className={cx('relative', className)}>
      <input
        className={cx('input', inputClassName)}
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (filtered.length > 0 || footer) && (
        <div className="animate-fade-in absolute z-30 mt-1.5 max-h-72 w-full min-w-[min(280px,90vw)] overflow-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1 shadow-pop">
          {filtered.map((o, i) => (
            <button
              type="button"
              key={o._id || i}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(o)}
              className={cx('block w-full rounded-lg px-3 py-2 text-left text-sm', i === active ? 'bg-brand-50' : 'hover:bg-slate-50')}
            >
              {renderOption ? renderOption(o) : getLabel(o)}
            </button>
          ))}
          {footer && <div className="border-t border-slate-100 p-1">{footer(() => setOpen(false))}</div>}
        </div>
      )}
    </div>
  );
}
