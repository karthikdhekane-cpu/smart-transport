import type { Metadata } from 'next';
import './globals.css';
import ScrollAnimator from '@/components/motion/ScrollAnimator';
import { AuthProvider } from '@/lib/auth-context';

export const metadata: Metadata = {
  title: 'CampBus – A Smart App',
  description: 'Smart college transport management — real-time tracking, ETA monitoring, and safety analytics for educational institutions.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#f8fafc] text-[#0f172a] antialiased">
        <AuthProvider>
          <ScrollAnimator />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
