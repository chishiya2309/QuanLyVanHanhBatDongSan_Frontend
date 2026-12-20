import React from 'react';
import { caretOffsetForDigitCount, formatVndInput, parseVndInput } from '../../utils/vndInput';

interface VndMoneyInputProps {
  id: string;
  value: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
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
      placeholder={placeholder}
      value={formatVndInput(value)}
      required={required}
      disabled={disabled}
      aria-invalid={!!error}
      aria-describedby={error ? (errorId ?? `${id}-error`) : undefined}
      onBlur={onBlur}
      onChange={(e) => {
        const input = e.currentTarget;
        const raw = input.value;
        const sign = /[-−–—]/.test(raw) ? '-' : '';
        const digits = sign + parseVndInput(raw);
        onChange(digits);

        const before = parseVndInput(raw.slice(0, input.selectionStart ?? raw.length));
        const formatted = formatVndInput(digits);
        const caret = sign.length + caretOffsetForDigitCount(formatted, before.length);
        requestAnimationFrame(() => {
          if (document.activeElement === input && input.value === formatted) {
            input.setSelectionRange(caret, caret);
          }
        });
      }}
    />
  );
};
