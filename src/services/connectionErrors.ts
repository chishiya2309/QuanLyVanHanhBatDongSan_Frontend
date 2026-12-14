export const connectionMessages = {
  offline: 'Bạn đang mất kết nối Internet. Hãy kiểm tra kết nối mạng và thử lại.',
  unreachable: 'Không thể kết nối đến hệ thống. Vui lòng thử lại sau.',
  unavailable: 'Hệ thống đang tạm thời gián đoạn. Vui lòng thử lại sau ít phút.',
  verification: 'Không thể xác nhận thao tác. Vui lòng thử lại.',
  unconfirmed: 'Chưa thể xác nhận kết quả lưu. Hãy kiểm tra lại trước khi gửi thêm yêu cầu.',
};

export function isOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function connectionMessage() {
  return isOffline() ? connectionMessages.offline : connectionMessages.unreachable;
}

export function isRequestTimeout(error: unknown) {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'TimeoutError';
}
