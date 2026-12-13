import React from 'react';

export interface IosSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  accent?: 'green' | 'blue';
  title?: string;
  ariaLabel?: string;
}

export const IosSwitch: React.FC<IosSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  size = 'md',
  accent = 'green',
  title,
  ariaLabel,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || title}
      title={title}
      disabled={disabled}
      data-checked={checked ? 'true' : 'false'}
      data-size={size}
      data-accent={accent}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) {
          onChange(!checked);
        }
      }}
      className="ios-switch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
    >
      <span className="ios-switch-thumb" />
    </button>
  );
};

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

export interface IosSegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  className?: string;
}

export function IosSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  className = '',
}: IosSegmentedControlProps<T>) {
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const itemPad = size === 'sm' ? 'px-2.5 py-1 text-[11.5px]' : 'px-3.5 py-1.5 text-xs';

  return (
    <div
      role="tablist"
      className={`relative rounded-2xl bg-black/28 border border-white/12 p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.32)] select-none ${className}`}
    >
      <div
        className="relative grid items-center"
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))`,
        }}
      >
        {/* 液态玻璃滑动指示胶囊 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 rounded-[11px] bg-white/[0.16] border border-white/25 shadow-[0_3px_10px_rgba(0,0,0,0.28),inset_0_1px_0.5px_rgba(255,255,255,0.42)]"
          style={{
            width: `${100 / Math.max(1, options.length)}%`,
            transform: `translate3d(${activeIdx * 100}%, 0, 0)`,
            transition: 'transform 340ms cubic-bezier(0.32, 0.72, 0, 1)',
          }}
        />

        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(opt.value)}
              className={`relative z-10 truncate text-center font-medium rounded-[11px] transition-colors duration-200 cursor-pointer ${itemPad} ${
                active ? 'text-white font-semibold' : 'text-slate-300/85 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
