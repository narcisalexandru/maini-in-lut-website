import { ConfigService } from '@nestjs/config';

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function isMaintenanceMode(config: ConfigService): boolean {
  return config.get<string>('MAINTENANCE_MODE')?.trim().toLowerCase() === 'true';
}

export function adminAllowlist(config: ConfigService): ReadonlySet<string> {
  const raw = config.get<string>('ADMIN_ALLOWLIST') ?? '';
  return new Set(
    raw
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.length > 0),
  );
}

export function isAllowlistedAdmin(
  config: ConfigService,
  email: string | null | undefined,
): boolean {
  const normalized = normalizeEmail(email);
  return normalized.length > 0 && adminAllowlist(config).has(normalized);
}

/** `email=password` pairs, separated by `||`. The password may contain `=`. */
export function parseBootstrapPasswords(
  raw: string | undefined,
): Map<string, string> {
  const passwords = new Map<string, string>();
  if (!raw) {
    return passwords;
  }

  for (const entry of raw.split('||')) {
    const trimmed = entry.trim();
    if (!trimmed) {
      continue;
    }
    const separator = trimmed.indexOf('=');
    if (separator <= 0) {
      continue;
    }
    const email = trimmed.slice(0, separator).trim().toLowerCase();
    const password = trimmed.slice(separator + 1);
    if (!email || !password) {
      continue;
    }
    passwords.set(email, password);
  }

  return passwords;
}
