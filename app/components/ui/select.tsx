'use client';

import { Select as SelectPrimitive } from '@base-ui/react/select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const Select = SelectPrimitive.Root;
export const SelectTrigger = SelectPrimitive.Trigger;
export const SelectValue = SelectPrimitive.Value;
export const SelectIcon = SelectPrimitive.Icon;

/** Render a menu that fits beside its trigger and scrolls within the available viewport. */
export function SelectContent({ children, label }: { children: ReactNode; label: string }) {
  return (
    <SelectPrimitive.Positioner alignItemWithTrigger={false} align="start" positionMethod="fixed"
      sideOffset={6} collisionPadding={12}
      className="z-50 max-md:relative! max-md:inset-auto! max-md:transform-none!
        max-md:translate-none! max-md:mt-1">
      <SelectPrimitive.Popup
        className="relative min-w-[min(var(--anchor-width),var(--available-width))]
          max-w-[min(24rem,var(--available-width))] rounded-lg border border-input
          bg-card text-foreground shadow-lg max-md:w-full max-md:min-w-0 max-md:max-w-full">
        <SelectPrimitive.ScrollUpArrow
          className="grid h-6 place-items-center bg-card text-primary">
          <ChevronUp aria-hidden="true" className="size-4" />
        </SelectPrimitive.ScrollUpArrow>
        <SelectPrimitive.List aria-label={label}
          className="max-h-[min(20rem,calc(var(--available-height)-2px))] overflow-y-auto
            p-1.5 max-md:max-h-56">
          {children}
        </SelectPrimitive.List>
        <SelectPrimitive.ScrollDownArrow
          className="grid h-6 place-items-center bg-card text-primary">
          <ChevronDown aria-hidden="true" className="size-4" />
        </SelectPrimitive.ScrollDownArrow>
      </SelectPrimitive.Popup>
    </SelectPrimitive.Positioner>
  );
}

/** Render an answer with separate current-selection and keyboard-highlight indicators. */
export function SelectItem({ children, className, value }: {
  children: string;
  className?: string;
  value: string;
}) {
  return (
    <SelectPrimitive.Item value={value} className={cn(
      'relative flex min-h-11 cursor-pointer items-center rounded-md border border-transparent',
      'py-2.5 pl-9 pr-3 text-base leading-snug outline-none',
      'data-selected:bg-ward-mint data-selected:font-semibold',
      'data-highlighted:border-primary data-highlighted:bg-ward-mint',
      className,
    )}>
      <SelectPrimitive.ItemIndicator className="absolute left-2.5 text-primary">
        <Check aria-hidden="true" className="size-4" />
      </SelectPrimitive.ItemIndicator>
      <SelectPrimitive.ItemText className="min-w-0 [overflow-wrap:anywhere]">
        {children}
      </SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}
