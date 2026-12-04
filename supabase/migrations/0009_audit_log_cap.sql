-- 0009_audit_log_cap.sql
-- Giới hạn lưu tối đa 100 bản ghi nhật ký hệ thống (audit_logs) mới nhất

CREATE OR REPLACE FUNCTION public.trim_audit_logs_to_100()
RETURNS TRIGGER AS $$
BEGIN
  DELETE FROM public.audit_logs
  WHERE id NOT IN (
    SELECT id FROM public.audit_logs
    ORDER BY created_at DESC
    LIMIT 100
  );
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_trim_audit_logs ON public.audit_logs;
CREATE TRIGGER trg_trim_audit_logs
  AFTER INSERT ON public.audit_logs
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.trim_audit_logs_to_100();

-- Dọn dẹp ngay nếu hiện tại có nhiều hơn 100 log
DELETE FROM public.audit_logs
WHERE id NOT IN (
  SELECT id FROM public.audit_logs
  ORDER BY created_at DESC
  LIMIT 100
);

NOTIFY pgrst, 'reload schema';
