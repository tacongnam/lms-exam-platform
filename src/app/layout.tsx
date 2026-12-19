import type { Metadata } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { Providers } from '@/components/layout/ThemeProvider';
import './globals.css';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ScholarExam LMS — Hệ thống Học tập & Thi Trực tuyến',
  description: 'Nền tảng Quản lý Học tập (LMS) và Thi Trực tuyến xây dựng trên Next.js và Supabase Free.',
};

const INIT_THEME_SCRIPT = `
(function(){
  try {
    var mode = localStorage.getItem('lms_theme_mode') || 'dark';
    var isDark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
  } catch(e) {
    document.documentElement.classList.add('dark');
  }
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INIT_THEME_SCRIPT }} />
      </head>
      <body className={beVietnamPro.className}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
