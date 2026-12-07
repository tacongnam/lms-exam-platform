'use client';

import * as React from 'react';
import { createClient } from '@/lib/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ObjectDetailPanel } from '@/components/ui/object-system';
import { useToast } from '@/components/ui/toast';

interface AuditRow {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  description: string | null;
  status: 'success' | 'failed';
  details: Record<string, unknown>;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  error_message: string | null;
  created_at: string;
  profiles?: { full_name?: string; email?: string } | null;
}

const PAGE_SIZE = 25;

export default function AdminAuditLogsPage() {
  const { toast } = useToast();
  const [logs, setLogs] = React.useState<AuditRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(0);
  const [totalCount, setTotalCount] = React.useState(0);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'success' | 'failed'>('all');
  const [selectedLog, setSelectedLog] = React.useState<AuditRow | null>(null);

  const ignoreLoadRef = React.useRef(false);

  React.useEffect(() => {
    ignoreLoadRef.current = false;
    (async () => {
      if (!ignoreLoadRef.current) {
        setLoading(true);
        setErrorMsg(null);
      }
      const supabase = createClient();
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, count, error } = await supabase
        .from('audit_logs')
        .select('*, profiles(full_name, email)', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to);
      if (!ignoreLoadRef.current) {
        setLoading(false);
        if (error) {
          setErrorMsg(error.message);
          toast({ title: 'Lỗi tải nhật ký hệ thống', description: error.message, variant: 'destructive' });
          return;
        }
        setLogs((data as unknown as AuditRow[]) ?? []);
        setTotalCount(count ?? 0);
      }
    })();
    return () => { ignoreLoadRef.current = true; };
  }, [page]);

  const filtered = logs.filter((log) => {
    const q = search.toLowerCase();
    const matchSearch =
      log.action.toLowerCase().includes(q) ||
      log.resource_type.toLowerCase().includes(q) ||
      (log.description ?? '').toLowerCase().includes(q) ||
      (log.profiles?.full_name ?? '').toLowerCase().includes(q);
    const matchStatus = statusFilter === 'all' || log.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Nhật ký hệ thống (Audit Logs)</h1>
        <p className="text-sm text-muted-foreground">
          Nhấn vào từng dòng nhật ký để xem đầy đủ người thực hiện, đối tượng, metadata và thay đổi trước/sau.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-destructive/15 p-3 text-sm text-destructive">
          Không thể tải nhật ký từ Supabase: {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2">
          <Input
            className="w-64"
            placeholder="Tìm theo người dùng, action, đối tượng..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="rounded-md border bg-background px-3 py-2 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'success' | 'failed')}
          >
            <option value="all">Mọi kết quả</option>
            <option value="success">Thành công</option>
            <option value="failed">Thất bại</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Trước
          </Button>
          <span>
            Trang {page + 1} / {totalPages}
          </span>
          <Button size="sm" variant="outline" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Sau
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Danh sách sự kiện ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {loading ? (
            <p className="text-sm text-muted-foreground py-4 text-center">Đang tải nhật ký...</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">Không có nhật ký nào.</p>
          ) : (
            filtered.map((log) => (
              <button
                key={log.id}
                onClick={() => setSelectedLog(log)}
                className="w-full text-left flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3.5 text-sm hover:border-[var(--role-primary)] transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{log.profiles?.full_name ?? 'Hệ thống'}</span>
                    <span className="font-mono text-xs bg-muted px-2 py-0.5 rounded">{log.action}</span>
                    <Badge variant={log.status === 'failed' ? 'destructive' : 'success'}>
                      {log.status === 'failed' ? 'Thất bại' : 'Thành công'}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {log.description ?? `${log.resource_type} (${log.resource_id ?? '—'})`}
                  </p>
                </div>
                <span className="text-xs font-mono text-muted-foreground">
                  {new Date(log.created_at).toLocaleString('vi-VN')}
                </span>
              </button>
            ))
          )}
        </CardContent>
      </Card>

      <ObjectDetailPanel
        open={selectedLog !== null}
        onClose={() => setSelectedLog(null)}
        subtitle={`LOG ID · ${selectedLog?.id.slice(0, 8)}`}
        title={selectedLog?.action ?? 'Chi tiết nhật ký'}
      >
        {selectedLog && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl border p-3.5 space-y-1.5 text-xs">
              <p>
                <strong>Thời gian:</strong> {new Date(selectedLog.created_at).toLocaleString('vi-VN')}
              </p>
              <p>
                <strong>Người thực hiện:</strong> {selectedLog.profiles?.full_name ?? 'Hệ thống'} (
                {selectedLog.profiles?.email ?? '—'})
              </p>
              <p>
                <strong>Vai trò:</strong> {selectedLog.actor_role ?? '—'}
              </p>
              <p>
                <strong>Đối tượng:</strong> {selectedLog.resource_type} ({selectedLog.resource_id ?? '—'})
              </p>
              <p>
                <strong>Kết quả:</strong> {selectedLog.status}
              </p>
              {selectedLog.description && (
                <p>
                  <strong>Mô tả:</strong> {selectedLog.description}
                </p>
              )}
              {selectedLog.error_message && (
                <p className="text-destructive">
                  <strong>Lỗi:</strong> {selectedLog.error_message}
                </p>
              )}
            </div>

            {selectedLog.before_data && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Trước thay đổi (Before)</p>
                <pre className="rounded-xl border bg-muted/40 p-3 text-xs overflow-x-auto">
                  {JSON.stringify(selectedLog.before_data, null, 2)}
                </pre>
              </div>
            )}

            {selectedLog.after_data && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Sau thay đổi (After)</p>
                <pre className="rounded-xl border bg-muted/40 p-3 text-xs overflow-x-auto">
                  {JSON.stringify(selectedLog.after_data, null, 2)}
                </pre>
              </div>
            )}

            {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Metadata</p>
                <pre className="rounded-xl border bg-muted/40 p-3 text-xs overflow-x-auto">
                  {JSON.stringify(selectedLog.details, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </ObjectDetailPanel>
    </div>
  );
}
