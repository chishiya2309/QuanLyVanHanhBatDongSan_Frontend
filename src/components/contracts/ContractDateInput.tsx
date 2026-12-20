import React from 'react';
import { formatDateDisplay } from '../../utils/customerValidation';
import { dateInputError, toIsoDate } from '../../utils/contractDate';

interface ContractDateInputProps {
  id: string;
  label: string;
  value: string;
  required?: boolean;
  requiredMark?: string;
  min?: string;
  disabled?: boolean;
  error?: string;
  onChange: (value: string) => void;
  onBlur?: (error?: string) => void;
}

export const ContractDateInput: React.FC<ContractDateInputProps> = ({
  id,
  label,
  value,
  required = true,
  requiredMark = ' (*)',
  min,
  disabled = false,
  error,
  onChange,
  onBlur,
}) => {
  const handleTextChange = (rawInput: string) => {
    const raw = rawInput.replace(/\/{2,}/g, '/');
    if (/^\d{8}$/.test(raw)) {
      onChange(`${raw.slice(0, 2)}/${raw.slice(2, 4)}/${raw.slice(4)}`);
    } else if (raw.length > value.length && /^\d{2}(\/\d{2})?$/.test(raw)) {
      onChange(`${raw}/`);
    } else {
      onChange(raw);
    }
  };

  return (
    <div className="form-group">
      <label htmlFor={id}>
        {label}
        {required ? requiredMark : ''}
      </label>
      <div className="deposit-date">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          placeholder="dd/mm/yyyy"
          required={required}
          disabled={disabled}
          value={value}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={(e) => onBlur?.(dateInputError(e.target.value, label))}
        />
        <span className="deposit-calendar">
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M7 3v5M17 3v5M3 10h18M7 14h2m3 0h2m3 0h1M7 17h2m3 0h2" />
          </svg>
          <input
            type="date"
            aria-label={`Mở lịch chọn ${label.toLowerCase()}`}
            value={toIsoDate(value)}
            min={min}
            disabled={disabled}
            onClick={(e) => e.currentTarget.showPicker?.()}
            onChange={(e) => onChange(e.target.value ? formatDateDisplay(e.target.value) : '')}
          />
        </span>
      </div>
      {error && (
        <small id={`${id}-error`} role="alert" style={{ color: 'var(--color-error, #dc2626)' }}>
          {error}
        </small>
      )}
    </div>
  );
};
