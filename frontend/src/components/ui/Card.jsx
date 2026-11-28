export function Card({
  title,
  subtitle,
  actions = null,
  children,
  noPadding = false,
  className = '',
}) {
  return (
    <section
      className={[
        'bg-surface border border-borderDefault rounded-lg',
        className,
      ].join(' ')}
    >
      {title || actions ? (
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-borderDefault">
          <div>
            {title ? <h2 className="text-[15px] font-semibold text-textPrimary">{title}</h2> : null}
            {subtitle ? <p className="text-xs text-textMuted mt-0.5">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}

      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </section>
  );
}
