import React from 'react';
import { BILLING_CYCLE_PRESETS, parseBillingCycle } from '../../utils/billingCycle';

interface BillingCycleInputProps {
  id: string;
  label?: string;
  value: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  onChange: (value: string) => void;
  onBlur?: (error?: string) => void;
}

export const BillingCycleInput: React.FC<BillingCycleInputProps> = ({
  id,
  label = 'Chu kỳ thanh toán (tháng)',
  value,
  required = true,
  disabled = false,
  error,
  onChange,
  onBlur,
}) => {
  const parsed = parseBillingCycle(value);

  return (
    <div className="form-group">
      <label htmlFor={id} className={required ? 'form-label required' : 'form-label'}>
        {label}
        {required ? ' (*)' : ''}
      </label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        className="form-control"
        placeholder="VD: 1, 3, 6, 12"
        value={value}
        disabled={disabled}
        required={required}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => onBlur?.(parseBillingCycle(e.target.value).error)}
      />
      <div className="cycle-presets" role="group" aria-label="Chọn nhanh chu kỳ thanh toán">
        {BILLING_CYCLE_PRESETS.map((months) => {
          const isActive = parsed.value === months;
          return (
            <button
              key={months}
              type="button"
              className={`cycle-preset-btn${isActive ? ' is-active' : ''}`}
              disabled={disabled}
              aria-pressed={isActive}
              onClick={() => onChange(String(months))}
            >
              {months} tháng
            </button>
          );
        })}
      </div>
      {error && (
        <small id={`${id}-error`} className="field-error-text" role="alert">
          {error}
        </small>
      )}
    </div>
  );
};
