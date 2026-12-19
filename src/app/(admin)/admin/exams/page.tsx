import Link from 'next/link';
import { ClipboardList, Eye, FileCheck2, Lock } from 'lucide-react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { Badge } from '@/components/ui/badge';
import { AdminAppsScriptConfig } from '@/components/admin/AdminAppsScriptConfig';

const STATUS_BADGE: Record<string, { label: string; variant: 'default' | 'secondary' | 'success' | 'warning' }> = {
  published: { label: 'Đã xuất bản', variant: 'success' },
  draft: { label: 'Bản nháp', variant: 'warning' },
  archived: { label: 'Lưu trữ', variant: 'secondary' },
};

export default async function AdminExamsReadOnlyPage() {
  const supabase = await createServerSupabaseClient();

  const { data: exams, error } = await supabase
    .from('exams')
    .select('id, title, status, open_at, close_at, duration_minutes, max_attempts, password_protected, subjects(name)')
    .order('open_at', { ascending: false })
    .limit(100);

  const list = exams ?? [];

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-foreground/15 pb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#5133AB]">
            Chế độ chỉ xem · Bảo vệ CSDL
          </p>
          <h1 className="text-2xl md:text-3xl font-light tracking-tight">
            Toàn bộ Đề thi hệ thống ({list.length})
          </h1>
        </div>
        <Link
          href="/admin/submissions"
          className="metro-tile h-9 px-4 bg-[#0050EF] text-white inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide"
        >
          <FileCheck2 className="h-4 w-4" />
          Xem bài nộp
        </Link>
      </div>

      <AdminAppsScriptConfig />

      {error && (
        <div className="bg-[#AC193D] text-white p-3 text-sm font-medium">
          Lỗi tải danh sách đề thi: {error.message}
        </div>
      )}

      {list.length === 0 ? (
        <div className="border-2 border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Chưa có đề thi nào trong hệ thống.
        </div>
      ) : (
        <div className="border-2 border-border bg-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#1D1D1D] text-white text-left text-xs uppercase tracking-wider">
                <th className="p-3 font-bold">Tên đề thi</th>
                <th className="p-3 font-bold">Môn học</th>
                <th className="p-3 font-bold">Trạng thái</th>
                <th className="p-3 font-bold">Thời lượng</th>
                <th className="p-3 font-bold">Lượt tối đa</th>
                <th className="p-3 font-bold">Mở / Đóng</th>
                <th className="p-3 font-bold text-right">Tra cứu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.map((ex) => {
                const st = STATUS_BADGE[ex.status] ?? { label: ex.status, variant: 'secondary' as const };
                const subjectName = (ex.subjects as unknown as { name?: string } | null)?.name ?? 'Chung';
                return (
                  <tr key={ex.id} className="hover:bg-muted/50">
                    <td className="p-3 font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <ClipboardList className="h-4 w-4 text-[#5133AB] shrink-0" />
                        <span>{ex.title}</span>
                        {ex.password_protected && (
                          <span title="Có mật khẩu bảo vệ">
                            <Lock className="h-3.5 w-3.5 text-[#D24726]" />
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">{subjectName}</td>
                    <td className="p-3">
                      <Badge variant={st.variant}>{st.label}</Badge>
                    </td>
                    <td className="p-3 text-xs">
                      {ex.duration_minutes === 0 ? 'Vô hạn' : `${ex.duration_minutes} phút`}
                    </td>
                    <td className="p-3 text-xs">
                      {ex.max_attempts === 0 ? 'Vô hạn' : ex.max_attempts}
                    </td>
                    <td className="p-3 text-[11px] text-muted-foreground">
                      <div>Mở: {new Date(ex.open_at).toLocaleString('vi-VN')}</div>
                      <div>Đóng: {new Date(ex.close_at).toLocaleString('vi-VN')}</div>
                    </td>
                    <td className="p-3 text-right">
                      <Link
                        href="/admin/submissions"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#0050EF] hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" /> Bài nộp
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
