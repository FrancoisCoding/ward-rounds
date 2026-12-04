export interface IAccountSession {
  email: string | null;
  isConfigured: boolean;
  displayName: string | null;
  avatarUrl: string | null;
}

export function getAccountInitials(displayName: string | null, email: string | null) {
  const words = displayName?.trim().split(/\s+/u).filter(Boolean) ?? [];
  if (words.length > 0) {
    const first = Array.from(words[0])[0];
    const last = words.length > 1 ? Array.from(words[words.length - 1])[0] : '';
    return (first + last).toUpperCase();
  }
  const username = email?.split('@')[0] ?? '';
  return (username.match(/\p{L}/gu)?.slice(0, 2).join('') || 'WR').toUpperCase();
}
