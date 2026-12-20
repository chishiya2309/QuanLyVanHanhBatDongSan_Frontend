export type CustomerAccountStatus = 'ACTIVE' | 'LOCKED';
export type CustomerAccountAction = 'provision' | 'lock' | 'unlock' | 'resetPassword' | null;

export interface CustomerAccountResponse {
  customerId: string;
  hasAccount: boolean;
  accountId: string | null;
  loginName: string | null;
  role: 'CUSTOMER' | null;
  status: CustomerAccountStatus | null;
  createdAt: string | null;
  customerVersion: string;
}

export interface ProvisionCustomerAccountFields {
  email: string;
  password: string;
  confirmPassword: string;
}

export interface ResetCustomerAccountPasswordFields {
  password: string;
  confirmPassword: string;
}

export interface ProvisionCustomerAccountInput extends ProvisionCustomerAccountFields {
  customerVersion: string;
}

export type CustomerAccountFieldErrors = Partial<Record<keyof ProvisionCustomerAccountInput, string>>;

export const customerAccountMessages = {
  sessionInvalid: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại',
  forbidden: 'Bạn không có quyền thực hiện chức năng này',
  notFound: 'Không tìm thấy khách thuê phù hợp hoặc bạn không có quyền quản lý',
  invalidData: 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại các trường bên dưới',
  emailRequired: 'Vui lòng nhập số điện thoại hoặc email đăng nhập',
  passwordRequired: 'Vui lòng nhập mật khẩu ban đầu',
  confirmationRequired: 'Vui lòng nhập xác nhận mật khẩu',
  emailInvalid: 'Vui lòng nhập số điện thoại Việt Nam hợp lệ (10 số) hoặc email đúng định dạng',
  passwordShort: 'Mật khẩu phải có tối thiểu 8 ký tự',
  passwordLong: 'Mật khẩu không được vượt quá 72 byte UTF-8',
  confirmationMismatch: 'Xác nhận mật khẩu không trùng khớp',
  alreadyHasAccount: 'Khách thuê này đã được cấp tài khoản',
  emailDuplicate: 'Email đăng nhập này đã được sử dụng trong hệ thống. Vui lòng chọn email khác',
  phoneDuplicate: 'Số điện thoại này đã được dùng cho một tài khoản khác trong hệ thống. Vui lòng dùng Email hoặc số điện thoại khác',
  stale: 'Hồ sơ khách thuê vừa được cập nhật, vui lòng tải lại',
  noAccount: 'Khách thuê chưa được cấp tài khoản',
  alreadyLocked: 'Tài khoản khách thuê đã bị khóa',
  alreadyActive: 'Tài khoản khách thuê đang hoạt động',
  wrongRole: 'Tài khoản không thuộc đối tượng quản lý của chức năng này',
  detailSuccess: 'Lấy thông tin tài khoản khách thuê thành công',
  provisionSuccess: 'Cấp tài khoản cho khách thuê thành công',
  lockSuccess: 'Khóa tài khoản khách thuê thành công',
  unlockSuccess: 'Mở khóa tài khoản khách thuê thành công',
  resetPasswordSuccess: 'Đặt lại mật khẩu tài khoản khách thuê thành công',
  detailFailure: 'Không thể tải thông tin tài khoản. Vui lòng thử lại sau',
  provisionFailure: 'Cấp tài khoản không thành công. Vui lòng thử lại sau',
  lockFailure: 'Khóa tài khoản không thành công. Vui lòng thử lại sau',
  unlockFailure: 'Mở khóa tài khoản không thành công. Vui lòng thử lại sau',
  resetPasswordFailure: 'Đặt lại mật khẩu không thành công. Vui lòng thử lại sau',
  csrfInvalid: 'Phiên làm việc của trang đã hết hạn. Vui lòng thử lại',
  uncertain: 'Chưa xác định được kết quả thao tác. Vui lòng tải lại trạng thái tài khoản để kiểm tra',
  invalidRoute: 'Thao tác tài khoản không hợp lệ. Vui lòng chọn lại thao tác.',
} as const;
