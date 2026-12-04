'use client';

import { useId } from 'react';
import { ChevronsUpDown, LogOut } from 'lucide-react';
import { getAccountInitials, type IAccountSession } from '@/lib/account-profile';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { SidebarMenuButton, useSidebar } from './ui/sidebar';

interface IPfpDropdownProps {
  account: IAccountSession;
  isSigningOut: boolean;
  onSignOut: () => void;
}

/** Keep validated account identity and working sign-out together at the sidebar bottom. */
export function PfpDropdown({ account, isSigningOut, onSignOut }: IPfpDropdownProps) {
  const { isMobile } = useSidebar();
  const menuLabelId = useId();
  const initialsId = useId();
  const accountLabelId = useId();
  if (!account.email) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            size="lg"
            aria-busy={isSigningOut}
            aria-labelledby={[menuLabelId, initialsId, accountLabelId].join(' ')}
            className="min-h-11 group-data-[collapsible=icon]:justify-center"
          />
        }
      >
        <span id={menuLabelId} className="sr-only">
          Account menu for
        </span>
        <Avatar key={account.avatarUrl ?? 'initials'} aria-hidden="true">
          <AvatarImage src={account.avatarUrl ?? undefined} alt="" referrerPolicy="no-referrer" />
          <AvatarFallback id={initialsId}>
            {getAccountInitials(account.displayName, account.email)}
          </AvatarFallback>
        </Avatar>
        {' '}
        <span id={accountLabelId} className="application-context min-w-0 flex-1 truncate text-left">
          {isSigningOut ? 'Signing out…' : (account.displayName ?? account.email)}
        </span>
        <ChevronsUpDown aria-hidden="true" className="application-context ml-auto" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={isMobile ? 'top' : 'right'}
        align="end"
        aria-label="Account options"
        className="max-w-72"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block wrap-anywhere font-semibold text-foreground">
              {account.displayName ?? 'Account'}
            </span>
            <span className="block wrap-anywhere">{account.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={isSigningOut} onClick={onSignOut}>
          <LogOut aria-hidden="true" /> {isSigningOut ? 'Signing out…' : 'Sign out'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
