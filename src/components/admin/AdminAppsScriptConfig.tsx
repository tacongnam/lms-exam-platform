'use client';

import * as React from 'react';
import { RotateCcw, Save, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import {
  EPDF_SCRIPT_URL,
  getActiveEpdfScriptUrl,
  getEpdfQrImageUrl,
  resetActiveEpdfScriptUrl,
  saveActiveEpdfScriptUrl,
} from '@/lib/qr-pdf-template';

/**
 * Chỉ Quản trị viên (Super Admin) mới có quyền thay đổi đường dẫn Google Apps Script
 * cho dạng bài nộp PDF qua mã QR. Dữ liệu cấu hình lưu cục bộ để không làm ảnh hưởng CSDL.
 */
export function AdminAppsScriptConfig() {
  const { toast } = useToast();
  const [url, setUrl] = React.useState(EPDF_SCRIPT_URL);
  const [savedUrl, setSavedUrl] = React.useState(EPDF_SCRIPT_URL);

  React.useEffect(() => {
    const id = window.setTimeout(() => {
      const active = getActiveEpdfScriptUrl();
      setUrl(active);
      setSavedUrl(active);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  function handleSave() {
    const trimmed = url.trim();
    if (!/^https:\/\/script\.google\.com\//i.test(trimmed)) {
      toast({
        title: 'Đường dẫn không hợp lệ',
        description: 'Đường dẫn Google Apps Script phải bắt đầu bằng https://script.google.com/.',
        variant: 'destructive',
      });
      return;
    }
    saveActiveEpdfScriptUrl(trimmed);
    setSavedUrl(trimmed);
    toast({
      title: 'Đã cập nhật đường dẫn Apps Script',
      description: 'Giáo viên khi tạo câu hỏi nộp QR sẽ tự động dùng đường dẫn mới này.',
      variant: 'success',
    });
  }

  function handleReset() {
    resetActiveEpdfScriptUrl();
    setUrl(EPDF_SCRIPT_URL);
    setSavedUrl(EPDF_SCRIPT_URL);
    toast({
      title: 'Đã khôi phục đường dẫn mặc định',
      description: 'Đã quay về đường dẫn Google Apps Script gốc của hệ thống.',
      variant: 'default',
    });
  }

  return (
    <div className="border-2 border-[#5133AB] bg-card p-4 space-y-3 rounded-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5133AB]">
          <ShieldAlert className="h-4 w-4" />
          Cấu hình link Google Apps Script (Chỉ Admin)
        </div>
        <span className="text-[11px] font-semibold bg-[#5133AB] text-white px-2 py-0.5">
          Giáo viên chỉ nhập mô tả câu hỏi
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <img
          src={getEpdfQrImageUrl(savedUrl)}
          alt="Xem trước mã QR hiện tại"
          className="w-20 h-20 border border-border bg-white shrink-0"
        />
        <div className="flex-1 min-w-[240px] space-y-2">
          <label htmlFor="admin-epdf-url" className="text-xs font-semibold block">
            Đường dẫn Web App Google Apps Script:
          </label>
          <div className="flex flex-wrap gap-2">
            <Input
              id="admin-epdf-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="flex-1 min-w-[220px] font-mono text-xs h-10 rounded-none border-2"
            />
            <Button
              type="button"
              onClick={handleSave}
              className="h-10 gap-1.5 bg-[#5133AB] hover:bg-[#42288E] text-white rounded-none"
            >
              <Save className="h-4 w-4" /> Lưu link
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleReset}
              className="h-10 gap-1.5 rounded-none"
              title="Khôi phục đường dẫn mặc định"
            >
              <RotateCcw className="h-4 w-4" /> Mặc định
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Lưu ý: Giáo viên và học sinh không có quyền chỉnh sửa đường dẫn này. Thay đổi được lưu trên thiết bị quản trị để bảo vệ cấu trúc CSDL.
          </p>
        </div>
      </div>
    </div>
  );
}
