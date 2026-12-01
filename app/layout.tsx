import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import './styles.css';
import { Figtree } from "next/font/google";
import { cn } from "@/lib/utils";


const figtree = Figtree({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: 'Ward Rounds',
  description: 'Turn your class materials into patient-centered exam practice.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans", figtree.variable)}>
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        {children}
        <Toaster position="bottom-right" richColors />
      </body>
    </html>
  );
}
