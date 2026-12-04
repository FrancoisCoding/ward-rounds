'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './button';

interface IActionDialogProps {
  title: string;
  description: string;
  trigger: string;
  children: ReactNode;
  isOpen: boolean;
  closeLabel?: string;
  onOpenChange: (isOpen: boolean) => void;
}

/** Present secondary tools in a focus-managed dialog with a responsive surface. */
export function ActionDialog({
  title,
  description,
  trigger,
  children,
  isOpen,
  closeLabel = 'Close deck options',
  onOpenChange,
}: IActionDialogProps) {
  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={onOpenChange}>
      <DialogPrimitive.Trigger render={<Button variant="outline" className="min-h-11" />}>
        {trigger}
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal keepMounted>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-foreground/40" />
        <DialogPrimitive.Popup
          className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)]
          max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-border
          bg-card p-4 shadow-lg outline-none sm:p-6"
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <DialogPrimitive.Title className="m-0 text-2xl">{title}</DialogPrimitive.Title>
              <DialogPrimitive.Description className="mb-0 text-sm text-muted-foreground">
                {description}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              render={<Button variant="ghost" size="icon" className="size-11 shrink-0" />}
              aria-label={closeLabel}
            >
              <X aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
