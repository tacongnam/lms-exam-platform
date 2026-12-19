/**
 * Chuyển đổi các thông báo lỗi kỹ thuật (tiếng Anh từ mạng, trình duyệt, Supabase, API)
 * sang tiếng Việt rõ ràng để người dùng dễ hiểu nguyên nhân và cách xử lý.
 */
const ERROR_PATTERNS: Array<{ test: RegExp; message: string }> = [
  {
    test: /failed to fetch|networkerror|network request failed|load failed/i,
    message: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng (Wi-Fi / 4G) rồi thử lại.',
  },
  {
    test: /timeout|timed out|abort/i,
    message: 'Yêu cầu phản hồi quá lâu (hết thời gian chờ). Vui lòng thử lại sau vài giây.',
  },
  {
    test: /invalid login credentials/i,
    message: 'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.',
  },
  {
    test: /email not confirmed/i,
    message: 'Tài khoản email chưa được xác nhận. Vui lòng kiểm tra hộp thư hoặc liên hệ quản trị viên.',
  },
  {
    test: /user already registered|already exists/i,
    message: 'Tài khoản hoặc dữ liệu này đã tồn tại trên hệ thống.',
  },
  {
    test: /jwt expired|token has expired|session.*expired/i,
    message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.',
  },
  {
    test: /unauthorized|401/i,
    message: 'Bạn chưa đăng nhập hoặc không có quyền thực hiện thao tác này.',
  },
  {
    test: /forbidden|permission denied|row-level security|rls|403/i,
    message: 'Tài khoản của bạn không đủ quyền truy cập hoặc chỉnh sửa dữ liệu này.',
  },
  {
    test: /not found|no rows|404/i,
    message: 'Không tìm thấy dữ liệu được yêu cầu (có thể đã bị xóa hoặc đường dẫn không đúng).',
  },
  {
    test: /duplicate key|unique constraint/i,
    message: 'Dữ liệu bị trùng lặp với bản ghi đã có trong hệ thống.',
  },
  {
    test: /foreign key constraint|violates foreign key/i,
    message: 'Không thể xóa hoặc thay đổi vì dữ liệu này đang được liên kết với mục khác.',
  },
  {
    test: /check constraint|violates check/i,
    message: 'Giá trị nhập vào không hợp lệ theo quy định của hệ thống. Vui lòng kiểm tra lại các ô đã nhập.',
  },
  {
    test: /unexpected token|json|syntaxerror/i,
    message: 'Dữ liệu máy chủ trả về không đúng định dạng. Vui lòng tải lại trang và thử lại.',
  },
  {
    test: /internal server error|500|502|503|bad gateway|service unavailable/i,
    message: 'Máy chủ đang gặp sự cố tạm thời. Vui lòng chờ một lát rồi thao tác lại.',
  },
  {
    test: /quota|storage.*full/i,
    message: 'Bộ nhớ trình duyệt đã đầy nên không thể lưu thêm dữ liệu cục bộ.',
  },
  {
    test: /rate limit|too many requests|429/i,
    message: 'Bạn đã gửi quá nhiều yêu cầu liên tiếp. Vui lòng chờ vài giây rồi thử lại.',
  },
];

export function translateErrorToVietnamese(raw: string | undefined | null): string {
  if (!raw) return '';
  const text = String(raw).trim();
  if (!text) return '';

  for (const rule of ERROR_PATTERNS) {
    if (rule.test.test(text)) {
      return rule.message;
    }
  }

  // Fallback for unexpected pure-ASCII English strings (e.g. "TypeError: Cannot read properties of undefined")
  const hasVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text);
  if (!hasVietnamese && /^(error|typeerror|referenceerror|syntaxerror|rangeerror):/i.test(text)) {
    return `Đã xảy ra lỗi trong quá trình xử lý dữ liệu trên trình duyệt (${text.split(':')[0]}). Vui lòng tải lại trang và thử lại.`;
  }

  return text;
}
