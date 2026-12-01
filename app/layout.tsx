import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import './styles.css';

export const metadata: Metadata = {
  title: 'Ward Rounds',
  description: 'Turn your class materials into patient-centered exam practice.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        {children}
        <Toaster className="ward-toaster" position="bottom-right" richColors />
      </body>
    </html>
  );
}
