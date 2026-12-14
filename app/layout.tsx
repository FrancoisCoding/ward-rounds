import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import { SiteFooter } from './components/site-footer';
import { siteUrl } from './site-metadata';
import '@fontsource-variable/manrope';
import '@fontsource/bungee';
import '@fontsource/press-start-2p';
import './styles.css';
import './product.css';
import './application.css';
import { MotionProvider } from './components/motion-provider';

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: 'Ward Rounds', template: '%s | Ward Rounds' },
  description: 'Turn your class materials into patient-centered exam practice.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <MotionProvider>
          <a className="skip-link" href="#main">
            Skip to content
          </a>
          {children}
          <SiteFooter />
          <Toaster theme="dark" className="ward-toaster" position="bottom-right" richColors />
        </MotionProvider>
      </body>
    </html>
  );
}
