export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  type = 'button',
  disabled = false,
  onClick,
  className = ''
}) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-[4px] border font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50';
  const sizes = { sm: 'px-2 py-1 text-[12px]', md: 'px-3 py-1.5 text-[13px]', lg: 'px-4 py-2 text-[14px]' };
  const variants = {
    primary: 'border-accent bg-accent text-white hover:bg-[#094d55]',
    secondary: 'border-line bg-surface text-text hover:bg-page',
    danger: 'border-removed bg-surface text-removed hover:bg-removed-soft',
    ghost: 'border-transparent bg-transparent text-muted hover:bg-page'
  };
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = 'neutral' }) {
  const tones = {
    neutral: 'bg-page text-muted',
    accent: 'bg-accent-soft text-accent',
    added: 'bg-added-soft text-added',
    removed: 'bg-removed-soft text-removed',
    modified: 'bg-modified-soft text-modified'
  };
  return (
    <span className={`inline-flex items-center rounded-[3px] px-1.5 py-0.5 text-[11px] font-medium ${tones[tone] ?? tones.neutral}`}>
      {children}
    </span>
  );
}

export function PageHeader({ title, description, actions }) {
  return (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1>{title}</h1>
        {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="surface px-6 py-10 text-center">
      <p className="text-[14px] font-medium">{title}</p>
      <p className="mt-1 text-[13px] text-muted">{description}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function LoadingRow({ label = 'Loading' }) {
  return (
    <div className="surface px-4 py-6 text-[13px] text-muted" role="status">
      {label}…
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="surface border-removed/40 px-4 py-4" role="alert">
      <p className="text-[13px] text-removed">{message}</p>
      {onRetry ? (
        <Button size="sm" className="mt-2" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function ConfirmDialog({ open, title, description, confirmLabel, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-text/30 p-4" role="dialog" aria-modal="true">
      <div className="surface w-full max-w-md p-4">
        <h3>{title}</h3>
        <p className="mt-2 text-[13px] text-muted">{description}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="danger" onClick={onConfirm}>
            {confirmLabel ?? 'Confirm'}
          </Button>
        </div>
      </div>
    </div>
  );
}
