const limits = {
  'room-code': ['Mã phòng', 50],
  'room-name': ['Tên phòng', 150],
  'floor-name': ['Tên tầng', 100],
} as const;

export function textLimit(id: keyof typeof limits, value: string, serverError?: string) {
  const [label, max] = limits[id];
  // Count the same trimmed value sent to the API.
  const length = value.trim().length;
  const error = length > max
    ? label + ' chỉ được tối đa ' + max + ' ký tự. Vui lòng bớt ' + (length - max) + ' ký tự.'
    : serverError;
  return {
    error,
    hint: error || length + '/' + max + ' ký tự',
    input: { 'aria-invalid': Boolean(error), 'aria-describedby': id + '-hint' },
    description: {
      id: id + '-hint',
      className: error ? 'prop-field-error' : 'prop-length-hint',
      role: error ? 'alert' : undefined,
    },
  };
}
