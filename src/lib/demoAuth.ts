import { User, UserRole } from '../types';

export interface DemoLoginAccount {
  user: User;
  aliases: string[];
  passwords: string[];
}

export function authenticateDemoAccount(
  input: string,
  password: string,
  roleHint: UserRole | undefined,
  accounts: DemoLoginAccount[],
): User | null {
  const username = input.trim().toLowerCase();
  if (!username || !password) return null;

  const account = accounts.find(
    ({ aliases }) => aliases.some((alias) => alias.trim().toLowerCase() === username),
  );
  if (
    !account ||
    !account.user.isActive ||
    (roleHint && roleHint !== account.user.role) ||
    !account.passwords.includes(password)
  ) {
    return null;
  }

  return account.user;
}
