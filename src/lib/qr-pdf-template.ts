export const EPDF_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycby1rgvJ_S0trAOBmpz8GAA7GwM6P5IeJAaR2_fL4PVL_vOwKdmA1HPUoT7U4wkWXcuKIQ/exec';

export const EPDF_SCRIPT_OVERRIDE_KEY = 'scholarexam:admin-epdf-script-url';

export function getEpdfQrImageUrl(scriptUrl: string = EPDF_SCRIPT_URL): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=${scriptUrl}`;
}

export const EPDF_QR_IMAGE_URL = getEpdfQrImageUrl(EPDF_SCRIPT_URL);

/**
 * Returns the active Google Apps Script URL (Admin can override locally without modifying DB schema).
 */
export function getActiveEpdfScriptUrl(): string {
  if (typeof window === 'undefined') return EPDF_SCRIPT_URL;
  try {
    const saved = window.localStorage.getItem(EPDF_SCRIPT_OVERRIDE_KEY)?.trim();
    if (saved && /^https:\/\/script\.google\.com\//i.test(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return EPDF_SCRIPT_URL;
}

export function saveActiveEpdfScriptUrl(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = url.trim();
    if (!trimmed || trimmed === EPDF_SCRIPT_URL) {
      window.localStorage.removeItem(EPDF_SCRIPT_OVERRIDE_KEY);
    } else {
      window.localStorage.setItem(EPDF_SCRIPT_OVERRIDE_KEY, trimmed);
    }
  } catch {
    // Ignore
  }
}

export function resetActiveEpdfScriptUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(EPDF_SCRIPT_OVERRIDE_KEY);
  } catch {
    // Ignore
  }
}

export function isQrPdfQuestionPrompt(promptHtml: string): boolean {
  return Boolean(promptHtml && (promptHtml.includes('epdf-exam-box') || promptHtml.includes('epdf-code-input')));
}

export function extractQrPdfDescription(promptHtml: string): string {
  if (!promptHtml) return '';
  const match = promptHtml.match(/<div[^>]*data-epdf-desc=["']1["'][^>]*>([\s\S]*?)<\/div>/i);
  if (match) return match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const stepDescMatch = promptHtml.match(/Bước 1:[^<]*<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/i);
  if (stepDescMatch) return stepDescMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return '';
}

export function buildQrPdfPromptHtml(description: string, scriptUrl?: string): string {
  const activeUrl = (scriptUrl || getActiveEpdfScriptUrl()).trim() || EPDF_SCRIPT_URL;
  const qrUrl = getEpdfQrImageUrl(activeUrl);
  const safeDesc =
    description.trim() ||
    'Học sinh chụp rõ nét lời giải tự luận bằng điện thoại. Giữ nguyên màn hình làm bài này (không mở cửa sổ chọn tệp trên máy tính), dùng điện thoại quét mã QR dưới đây để nhận <b>Mã nộp bài</b>:';

  return `Nhập mã nộp bài của bạn (có dạng NP-xxxxxx): [MA_NOP_BAI]

<div id="epdf-exam-box" style="border:1px solid #cbd5e1;border-radius:0px;padding:18px;background:#ffffff;max-width:640px;margin:14px auto;font-family:system-ui,-apple-system,sans-serif;color:#0f172a;text-align:left;box-sizing:border-box;">
  <div style="font-size:16px;font-weight:700;margin-bottom:6px;color:#0f172a;">
    Bước 1: Quét mã QR bằng điện thoại để chụp &amp; nộp bài PDF
  </div>
  <div data-epdf-desc="1" style="font-size:13.5px;color:#475569;margin:0 0 12px;line-height:1.5;">
    ${safeDesc}
  </div>

  <div style="text-align:center;background:#f8fafc;padding:14px;border:1px solid #e2e8f0;margin-bottom:18px;">
    <img
      src="${qrUrl}"
      alt="Mã QR nộp bài tự luận"
      style="width:180px;height:180px;display:inline-block;border:1px solid #cbd5e1;background:#ffffff;"
    />
    <div style="font-size:12px;color:#475569;margin-top:6px;">Mở Camera điện thoại hoặc Zalo để quét mã</div>
  </div>

  <div style="border-top:1px solid #e2e8f0;padding-top:16px;">
    <div style="font-size:16px;font-weight:700;margin-bottom:6px;color:#0f172a;">
      Bước 2: Nhập mã nộp bài để xác nhận &amp; xem file PDF
    </div>
    <div style="font-size:13.5px;color:#475569;margin:0 0 10px;line-height:1.45;">
      Sau khi điện thoại báo nộp thành công, nhập mã nộp bài (ví dụ: <b>NP-482910</b>) vào ô bên dưới để hệ thống kiểm tra và hiển thị bài làm của bạn:
    </div>

    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <input
        type="text"
        id="epdf-code-input"
        placeholder="Nhập mã nộp bài (VD: NP-482910)"
        style="flex:1;min-width:180px;padding:10px 12px;border:1px solid #cbd5e1;font-size:14px;text-transform:uppercase;color:#0f172a;background:#fff;"
      />
      <button
        type="button"
        id="epdf-check-btn"
        data-api="${activeUrl}"
        style="padding:10px 18px;background:#0050EF;color:#ffffff;border:none;font-size:14px;font-weight:600;cursor:pointer;"
      >Kiểm tra &amp; Xem bài</button>
    </div>

    <div id="epdf-verify-status" style="display:none;margin-top:12px;padding:10px 12px;font-size:13.5px;line-height:1.5;"></div>
    <div id="epdf-pdf-viewer"></div>
  </div>
</div>`;
}
