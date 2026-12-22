import React from 'react';
import {
  caretOffsetForDigitCount,
  clampVndDigits,
  formatVndInput,
  parseVndInput,
} from '../../utils/vndInput';

interface VndMoneyInputProps {
  id: string;
  value: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  allowNegative?: boolean;
  max?: number;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
  error?: string;
  errorId?: string;
  onChange: (digits: string) => void;
  onBlur?: () => void;
}

export const VndMoneyInput: React.FC<VndMoneyInputProps> = ({
  id,
  value,
  placeholder = 'Ví dụ: 4.500.000',
  required = false,
  disabled = false,
  allowNegative = true,
  max,
  className,
  style,
  ariaLabel,
  error,
  errorId,
  onChange,
  onBlur,
}) => {
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder={placeholder}
      value={formatVndInput(value)}
      required={required}
      disabled={disabled}
      className={className}
      style={style}
      aria-label={ariaLabel}
      aria-invalid={!!error}
      aria-describedby={error ? (errorId ?? `${id}-error`) : undefined}
      onBlur={onBlur}
      onChange={(e) => {
        const input = e.currentTarget;
        const raw = input.value;
        const sign = allowNegative && /[-−–—]/.test(raw) ? '-' : '';
        const parsed = parseVndInput(raw);
        const clamped = sign ? parsed : clampVndDigits(parsed, max);
        const digits = sign + clamped;
        onChange(digits);

        const before = parseVndInput(raw.slice(0, input.selectionStart ?? raw.length));
        const formatted = formatVndInput(digits);
        const caret =
          clamped !== parsed
            ? formatted.length
            : sign.length + caretOffsetForDigitCount(formatted, before.length);
        requestAnimationFrame(() => {
          if (document.activeElement === input && input.value === formatted) {
            input.setSelectionRange(caret, caret);
          }
        });
      }}
    />
  );
};
