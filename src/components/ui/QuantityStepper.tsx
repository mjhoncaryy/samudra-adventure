'use client';

interface QuantityStepperProps {
  id?: string;
  value: number;
  min?: number;
  max: number;
  disabled?: boolean;
  itemName: string;
  onChange: (next: number) => void;
  compact?: boolean;
}

export function QuantityStepper({
  id,
  value,
  min = 1,
  max,
  disabled = false,
  itemName,
  onChange,
  compact = false,
}: QuantityStepperProps) {
  const safeMax = Math.max(min, max);
  const canDec = !disabled && value > min;
  const canInc = !disabled && value < max;

  function handleInputChange(raw: string) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.max(min, Math.min(safeMax, parsed));
    onChange(clamped);
  }

  return (
    <div className="inline-flex items-stretch rounded-lg border-[1.5px] border-line-strong bg-surface overflow-hidden">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={!canDec}
        aria-label={`Kurangi jumlah ${itemName}`}
        className={`grid place-items-center min-h-[44px] ${compact ? 'w-9' : 'w-11'} font-bold text-ink hover:bg-surface-2 disabled:opacity-40`}
      >
        -
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={safeMax}
        value={value}
        disabled={disabled}
        onChange={(e) => handleInputChange(e.target.value)}
        aria-label={`Jumlah ${itemName}`}
        className={`${compact ? 'w-10' : 'w-12'} min-h-[44px] border-x border-line bg-surface text-center text-sm font-semibold text-ink num [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
      />
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={!canInc}
        aria-label={`Tambah jumlah ${itemName}`}
        className={`grid place-items-center min-h-[44px] ${compact ? 'w-9' : 'w-11'} font-bold text-ink hover:bg-surface-2 disabled:opacity-40`}
      >
        +
      </button>
    </div>
  );
}
