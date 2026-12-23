'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { LayoutGrid, Lock, Loader2, ShieldCheck, UserCheck, X, Zap } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  getDaysRemaining,
  getSavedAccounts,
  removeLocalAccount,
  saveLocalAccount,
  type SavedLocalAccount,
} from '@/lib/local-saved-accounts';

const loginSchema = z.object({
  email: z.string().email('Vui lòng nhập email hợp lệ'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [rememberOnDevice, setRememberOnDevice] = React.useState(true);
  const [savedAccounts, setSavedAccounts] = React.useState<SavedLocalAccount[]>([]);
  const [quickSigningEmail, setQuickSigningEmail] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  React.useEffect(() => {
    const id = window.setTimeout(() => {
      setSavedAccounts(getSavedAccounts());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  async function doSignIn(email: string, password: string, saveToLocal: boolean) {
    setAuthError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(error.message);
      return false;
    }
    if (saveToLocal) {
      saveLocalAccount({ email, password });
    }
    router.push('/');
    router.refresh();
    return true;
  }

  async function onSubmit(values: LoginValues) {
    await doSignIn(values.email, values.password, rememberOnDevice);
  }

  async function handleQuickLogin(acc: SavedLocalAccount) {
    setQuickSigningEmail(acc.email);
    const ok = await doSignIn(acc.email, acc.password, true);
    if (!ok) {
      setQuickSigningEmail(null);
    }
  }

  function handleRemoveAccount(e: React.MouseEvent, email: string) {
    e.stopPropagation();
    setSavedAccounts(removeLocalAccount(email));
  }

  return (
    <div className="min-h-screen grid md:grid-cols-12 bg-[#1D1D1D]">
      {/* Left Metro Hero Panel */}
      <div className="md:col-span-6 lg:col-span-7 bg-[#008299] text-white p-8 md:p-14 flex flex-col justify-between">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 bg-white text-[#008299] flex items-center justify-center font-bold text-lg">
            SE
          </div>
          <span className="text-xl font-light tracking-wide">ScholarExam LMS</span>
        </div>

        <div className="space-y-6 my-10">
          <h1 className="text-4xl md:text-5xl font-light leading-tight tracking-tight">
            Học tập & Thi trực tuyến
            <br />
            <strong className="font-semibold">Rõ ràng & Dễ sử dụng</strong>
          </h1>

          <div className="grid grid-cols-3 gap-2 max-w-lg">
            <div className="bg-[#0050EF] p-3.5 space-y-2">
              <LayoutGrid className="h-6 w-6" />
              <p className="text-xs font-semibold">Bảng điều khiển trực quan</p>
            </div>
            <div className="bg-[#008A00] p-3.5 space-y-2">
              <Zap className="h-6 w-6" />
              <p className="text-xs font-semibold">Lưu bài tự động</p>
            </div>
            <div className="bg-[#5133AB] p-3.5 space-y-2">
              <ShieldCheck className="h-6 w-6" />
              <p className="text-xs font-semibold">Bảo mật phân quyền</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-white/75">
          Lưu nháp bài thi cục bộ bằng IndexedDB · Bảo vệ phân quyền 3 vai trò Học sinh / Giáo viên / Quản trị
        </p>
      </div>

      {/* Right Sign-in Form + Click-to-Login Saved Accounts */}
      <div className="md:col-span-6 lg:col-span-5 bg-card flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm space-y-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#008299]">
              <Lock className="h-3.5 w-3.5" /> Đăng nhập hệ thống
            </div>
            <h2 className="text-2xl font-light tracking-tight">Chào mừng trở lại</h2>
            <p className="text-sm text-muted-foreground">
              Truy cập khóa học, kế hoạch học tập và các kỳ thi trực tuyến.
            </p>
          </div>

          {authError && (
            <div className="bg-[#AC193D] text-white px-3.5 py-2.5 text-sm font-medium">
              {authError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Email
              </label>
              <Input type="email" placeholder="hocsinh@truong.edu.vn" {...register('email')} />
              {errors.email && <p className="text-xs text-[#AC193D] mt-1">{errors.email.message}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Mật khẩu
              </label>
              <Input type="password" placeholder="••••••••" {...register('password')} />
              {errors.password && (
                <p className="text-xs text-[#AC193D] mt-1">{errors.password.message}</p>
              )}
            </div>

            <label
              htmlFor="remember-local-account"
              className="flex items-center gap-2.5 text-xs text-muted-foreground cursor-pointer select-none py-1"
            >
              <input
                id="remember-local-account"
                type="checkbox"
                checked={rememberOnDevice}
                onChange={(e) => setRememberOnDevice(e.target.checked)}
                className="h-4 w-4 cursor-pointer"
              />
              <span>Lưu đăng nhập nhanh trên máy này (tự xóa sau 7 ngày)</span>
            </label>

            <Button type="submit" className="w-full h-11 text-sm" disabled={isSubmitting || Boolean(quickSigningEmail)}>
              {isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </Button>
          </form>

          {/* Facebook-style Click-to-Login Saved Local Accounts */}
          {savedAccounts.length > 0 && (
            <div className="space-y-2.5 pt-4 border-t-2 border-border">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-[#008299]" />
                Đăng nhập nhanh (lưu trên máy · 7 ngày)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {savedAccounts.map((acc) => {
                  const daysLeft = getDaysRemaining(acc.lastUsedAt);
                  const isBusy = quickSigningEmail === acc.email;
                  return (
                    <div
                      key={acc.email}
                      onClick={() => !quickSigningEmail && handleQuickLogin(acc)}
                      className="metro-tile relative bg-[#1D1D1D] text-white p-2.5 cursor-pointer flex flex-col justify-between min-h-[72px] border border-white/15 hover:border-[#00ABA9]"
                      title={`Đăng nhập nhanh: ${acc.email}`}
                    >
                      <button
                        type="button"
                        onClick={(e) => handleRemoveAccount(e, acc.email)}
                        className="absolute top-1 right-1 h-5 w-5 bg-white/15 hover:bg-[#AC193D] text-white flex items-center justify-center"
                        title="Xóa tài khoản đã lưu này"
                        aria-label={`Xóa ${acc.email}`}
                      >
                        <X className="h-3 w-3" />
                      </button>

                      <div className="flex items-center gap-2 pr-5 min-w-0">
                        <span className="h-7 w-7 bg-[#008299] text-white flex items-center justify-center text-xs font-bold shrink-0">
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            (acc.label || acc.email).slice(0, 1).toUpperCase()
                          )}
                        </span>
                        <span className="text-xs font-semibold truncate">
                          {acc.label || acc.email.split('@')[0]}
                        </span>
                      </div>
                      <p className="text-[10px] text-white/65 truncate mt-1">
                        {isBusy ? 'Đang vào...' : `Còn ${daysLeft} ngày · ${acc.email}`}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border">
            <Link href="/register" className="hover:underline font-semibold text-[#008299]">
              Tạo tài khoản mới
            </Link>
            <span>Quên mật khẩu? Liên hệ quản trị viên.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
