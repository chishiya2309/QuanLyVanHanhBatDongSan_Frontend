const PHONE_CHARS = /^[+0-9\s().-]+$/;
const VN_MOBILE = /^0[35789]\d{8}$/;
const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const READABLE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * Chuẩn hóa số điện thoại Việt Nam về dạng 10 chữ số bắt đầu bằng 0 (VD: 0901234567).
 * Trả về null nếu chuỗi không phải số điện thoại Việt Nam hợp lệ.
 */
export function tryNormalizeVietnamesePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || !PHONE_CHARS.test(trimmed)) return null;

  let compact = trimmed.replace(/[\s().-]/g, '');
  if (compact.startsWith('+84')) {
    compact = `0${compact.slice(3)}`;
  } else if (compact.startsWith('0084')) {
    compact = `0${compact.slice(4)}`;
  } else if (compact.startsWith('84') && compact.length === 11) {
    compact = `0${compact.slice(2)}`;
  }

  return VN_MOBILE.test(compact) ? compact : null;
}

export function isValidVietnamesePhone(raw: string | null | undefined): boolean {
  return tryNormalizeVietnamesePhone(raw) !== null;
}

export function isValidEmail(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  return trimmed.length > 0 && trimmed.length <= 255 && EMAIL_PATTERN.test(trimmed);
}

/**
 * Chuẩn hóa thông tin đăng nhập (SĐT VN hoặc Email) trước khi gửi lên server.
 */
export function normalizeLoginIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const phone = tryNormalizeVietnamesePhone(trimmed);
  if (phone) return phone;
  return trimmed;
}

/**
 * Chuyển ngày sinh ISO (YYYY-MM-DD) sang mật khẩu mặc định dạng ddmmyyyy (VD: 08051999).
 */
export function formatBirthDatePassword(birthDate: string | null | undefined): string {
  if (!birthDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDate.trim());
  if (!match) return '';
  const [, year, month, day] = match;
  return `${day}${month}${year}`;
}

/**
 * Tạo mật khẩu ngẫu nhiên dễ đọc (tránh các ký tự dễ nhầm như 0/O, 1/l/I) khi khách thuê chưa có ngày sinh.
 */
export function generateReadablePassword(length = 8): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (value) => READABLE_ALPHABET[value % READABLE_ALPHABET.length]).join('');
}

/**
 * Tạo nội dung tin nhắn gọn gàng để Host sao chép gửi Zalo/SMS cho khách thuê.
 */
export function buildHandoverText(customerName: string, loginName: string, password: string): string {
  const identifier = normalizeLoginIdentifier(loginName);
  return [
    `Thông tin đăng nhập tài khoản khách thuê (${customerName}):`,
    `- Tài khoản: ${identifier}`,
    `- Mật khẩu: ${password}`,
  ].join('\n');
}
