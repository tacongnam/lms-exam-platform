'use client';

import * as React from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  QrCode,
  Search,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getActiveEpdfScriptUrl, getEpdfQrImageUrl } from '@/lib/qr-pdf-template';

export interface ParsedQrPdfConfig {
  isQrPdf: boolean;
  apiUrl: string;
  qrImageUrl: string;
  instructionText: string;
  blankLabel: string;
}

const DEFAULT_QR_PLACEHOLDER = 'https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=';

/**
 * Safely parses a question prompt_html to detect a QR+PDF submission block
 * (e.g., #epdf-exam-box or data-api Google Apps Script endpoint) without executing inline JS.
 */
export function parseQrPdfPrompt(html: string): ParsedQrPdfConfig {
  if (!html) {
    return { isQrPdf: false, apiUrl: '', qrImageUrl: '', instructionText: '', blankLabel: 'MA_NOP_BAI' };
  }

  const hasMarker =
    html.includes('epdf-exam-box') ||
    html.includes('epdf-code-input') ||
    html.includes('data-api=');

  if (!hasMarker) {
    return { isQrPdf: false, apiUrl: '', qrImageUrl: '', instructionText: '', blankLabel: 'MA_NOP_BAI' };
  }

  const blankMatch = html.match(/\[([A-Z0-9_]+)\]/i);
  const blankLabel = blankMatch ? blankMatch[1] : 'MA_NOP_BAI';

  const apiMatch = html.match(/data-api=["']([^"']+)["']/i);
  let apiUrl = apiMatch ? apiMatch[1] : '';

  const imgMatch = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  let qrImageUrl = imgMatch ? imgMatch[1] : '';

  if (!apiUrl && qrImageUrl.includes('data=')) {
    try {
      const parsed = new URL(qrImageUrl);
      apiUrl = parsed.searchParams.get('data') ?? '';
    } catch {
      // ignore
    }
  }
  if (!apiUrl) {
    apiUrl = getActiveEpdfScriptUrl();
  }
  if (!qrImageUrl) {
    qrImageUrl =
      apiUrl === getActiveEpdfScriptUrl()
        ? getEpdfQrImageUrl(apiUrl)
        : `${DEFAULT_QR_PLACEHOLDER}${encodeURIComponent(apiUrl)}`;
  }

  const explicitDescMatch = html.match(/<div[^>]*data-epdf-desc=["']1["'][^>]*>([\s\S]*?)<\/div>/i);
  const stepDescMatch = html.match(
    /Bước 1:[^<]*<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/i
  );
  const beforeBox = html.split(/<div[^>]*id=["']epdf-exam-box["']/i)[0] ?? '';
  const cleanedIntro = beforeBox
    .replace(/\[[^\]]+\]/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const rawDesc = explicitDescMatch?.[1] || stepDescMatch?.[1] || '';
  const stepDesc = rawDesc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  const instructionText =
    stepDesc ||
    cleanedIntro ||
    'Quét mã QR bằng điện thoại để chụp & nộp bài PDF, sau đó nhập mã nộp bài (VD: NP-482910) vào ô bên dưới.';

  return {
    isQrPdf: true,
    apiUrl,
    qrImageUrl,
    instructionText,
    blankLabel,
  };
}

/**
 * Extracts the student's submitted NP-xxxxxx code from answer_payload.
 */
export function extractQrPdfCode(
  payload: Record<string, unknown> | null | undefined,
  blankLabel = 'MA_NOP_BAI'
): string {
  if (!payload) return '';
  const blanks = payload.blanks as Record<string, string> | undefined;
  if (blanks) {
    if (blanks[blankLabel]) return String(blanks[blankLabel]).trim().toUpperCase();
    const first = Object.values(blanks).find((v) => String(v || '').trim().length > 0);
    if (first) return String(first).trim().toUpperCase();
  }
  if (typeof payload.text === 'string' && payload.text.trim()) {
    return payload.text.trim().toUpperCase();
  }
  return '';
}

interface VerifyResult {
  status: 'found' | 'not_found' | 'error';
  message?: string;
  studentName?: string;
  studentClass?: string;
  timestamp?: string;
  savedFileName?: string;
  previewUrl?: string;
}

/**
 * QR + PDF submission card (supports both Exam mode and Read-only Review / Grading mode).
 * Does not mount an <iframe> until the user clicks "Mở xem trước PDF".
 */
export const QrPdfSubmissionCard = React.memo(function QrPdfSubmissionCard({
  config,
  value,
  onChangeValue,
  readOnly = false,
}: {
  config: ParsedQrPdfConfig;
  value: string;
  onChangeValue?: (nextCode: string) => void;
  readOnly?: boolean;
}) {
  const [checking, setChecking] = React.useState(false);
  const [result, setResult] = React.useState<VerifyResult | null>(null);
  const [showPdfIframe, setShowPdfIframe] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const effectiveApiUrl = config.apiUrl || getActiveEpdfScriptUrl();
  const effectiveQrUrl = config.qrImageUrl || getEpdfQrImageUrl(effectiveApiUrl);

  async function handleCopyCode() {
    const code = (value || '').trim().toUpperCase();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleVerify() {
    const code = (value || '').trim().toUpperCase();
    if (!code) {
      setResult({
        status: 'error',
        message: 'Vui lòng nhập mã nộp bài nhận được trên điện thoại (VD: NP-482910).',
      });
      setShowPdfIframe(false);
      return;
    }

    setChecking(true);
    setResult(null);
    setShowPdfIframe(false);

    try {
      const sep = effectiveApiUrl.includes('?') ? '&' : '?';
      const resp = await fetch(`${effectiveApiUrl}${sep}code=${encodeURIComponent(code)}`);
      const data = await resp.json();
      if (data.status === 'found') {
        setResult({
          status: 'found',
          studentName: data.studentName,
          studentClass: data.studentClass,
          timestamp: data.timestamp,
          savedFileName: data.savedFileName,
          previewUrl: data.previewUrl,
        });
      } else {
        setResult({
          status: 'not_found',
          message: data.message || 'Không tìm thấy bài nộp tương ứng với mã này.',
        });
      }
    } catch (err) {
      setResult({
        status: 'error',
        message: `Không thể kết nối kiểm tra mã nộp bài: ${err instanceof Error ? err.message : 'Lỗi không xác định'}`,
      });
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="border-2 border-[#008299] bg-card p-4 space-y-4 rounded-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
        <div className="inline-flex items-center gap-2 text-sm font-bold text-[#008299] uppercase tracking-wide">
          <QrCode className="h-4 w-4" />
          Nộp bài tự luận PDF qua QR
        </div>
        <span className="text-[11px] font-semibold bg-[#008299] text-white px-2 py-0.5 rounded-none">
          {readOnly ? 'Xem lại / Chấm bài' : 'Nộp qua điện thoại'}
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-12 items-start">
        {/* Step 1: QR Code */}
        <div className="md:col-span-4 bg-muted/40 border border-border p-3 text-center space-y-2 rounded-none">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Bước 1: Quét mã QR
          </p>
          <img
            src={effectiveQrUrl}
            alt="Mã QR nộp bài tự luận PDF"
            loading="lazy"
            className="w-40 h-40 mx-auto border border-border bg-white object-contain rounded-none"
          />
          <p className="text-[11px] text-muted-foreground">
            Mở Camera điện thoại hoặc Zalo để quét &amp; chụp bài
          </p>
          <a
            href={effectiveApiUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0050EF] hover:underline"
          >
            Mở trang nộp trên tab mới <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {/* Step 2: NP-xxxxxx Input & Verify */}
        <div className="md:col-span-8 space-y-3">
          <p className="text-sm leading-relaxed text-foreground/90">{config.instructionText}</p>

          <div className="border-t border-border pt-3 space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-foreground block">
              {readOnly
                ? 'Mã nộp bài học sinh đã gửi:'
                : 'Bước 2: Nhập mã nộp bài (bắt buộc để giáo viên đối chiếu)'}
            </label>
            <div className="flex flex-wrap gap-2">
              <Input
                type="text"
                readOnly={readOnly}
                value={value}
                onChange={
                  readOnly || !onChangeValue
                    ? undefined
                    : (e) => onChangeValue(e.target.value.toUpperCase())
                }
                placeholder={readOnly ? 'Học sinh chưa nhập mã' : 'Nhập mã nộp bài (VD: NP-482910)'}
                className="flex-1 min-w-[180px] font-mono font-bold uppercase text-base h-11 rounded-none border-2"
              />
              {readOnly && value && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCopyCode}
                  className="h-11 px-3 gap-1.5 rounded-none"
                  title="Sao chép mã nộp bài"
                >
                  {copied ? <Check className="h-4 w-4 text-[#008A00]" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Đã chép' : 'Sao chép'}
                </Button>
              )}
              <Button
                type="button"
                onClick={handleVerify}
                disabled={checking || (readOnly && !value.trim())}
                className="bg-[#0050EF] hover:bg-[#0041C4] text-white h-11 px-5 gap-1.5 rounded-none"
              >
                {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                Kiểm tra &amp; Xem bài
              </Button>
            </div>
          </div>

          {result && result.status === 'found' && (
            <div className="border-l-4 border-[#008A00] bg-[#008A00]/10 p-3 space-y-2 text-sm rounded-none">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#008A00] mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <p className="font-bold text-[#008A00]">Đã xác nhận nộp bài thành công!</p>
                  <p className="text-xs">
                    Học sinh: <strong>{result.studentName}</strong> — Lớp: <strong>{result.studentClass}</strong>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Lưu lúc: {result.timestamp} · Tệp: <code>{result.savedFileName}</code>
                  </p>
                </div>
              </div>

              {result.previewUrl && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowPdfIframe((v) => !v)}
                    className="gap-1.5 rounded-none"
                  >
                    {showPdfIframe ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showPdfIframe ? 'Ẩn xem trước PDF' : 'Mở xem trước PDF'}
                  </Button>
                  <a
                    href={result.previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 h-8 border-2 border-foreground/25 text-xs font-semibold hover:bg-accent rounded-none"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Mở PDF tab mới
                  </a>
                </div>
              )}
            </div>
          )}

          {result && result.status !== 'found' && (
            <div className="border-l-4 border-[#AC193D] bg-[#AC193D]/10 p-3 flex items-start gap-2 text-xs text-[#AC193D] font-medium rounded-none">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{result.message}</span>
            </div>
          )}
        </div>
      </div>

      {/* Only mount heavy PDF iframe on explicit user click */}
      {showPdfIframe && result?.previewUrl && (
        <div className="border-2 border-border bg-muted/20 rounded-none">
          <div className="flex items-center justify-between px-3 py-2 bg-[#1D1D1D] text-white text-xs font-semibold">
            <span>Bản xem trước PDF: {result.savedFileName}</span>
            <button
              type="button"
              onClick={() => setShowPdfIframe(false)}
              className="bg-[#AC193D] px-2 py-0.5 text-[11px] font-bold hover:bg-[#8E1432] rounded-none"
            >
              Đóng
            </button>
          </div>
          <iframe
            src={result.previewUrl}
            title="Xem trước bài làm PDF"
            className="w-full h-[420px] border-0 block bg-white"
          />
        </div>
      )}
    </div>
  );
});
