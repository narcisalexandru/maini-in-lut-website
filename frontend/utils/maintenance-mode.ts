export function isMaintenanceModeEnabled(value: unknown): boolean {
  return String(value ?? "").trim().toLowerCase() === "true";
}

export function isLoginPath(path: string): boolean {
  const bare = path.replace(/\/+$/, "") || "/";
  return bare === "/login" || bare === "/en/login";
}

export function isPubliclyAvailableDuringMaintenance(path: string): boolean {
  const bare = path.replace(/\/+$/, "") || "/";
  if (isLoginPath(bare)) {
    return true;
  }
  if (bare === "/auth/google-callback" || bare === "/en/auth/google-callback") {
    return true;
  }
  if (bare === "/admin" || bare.startsWith("/admin/")) {
    return true;
  }
  if (bare === "/en/admin" || bare.startsWith("/en/admin/")) {
    return true;
  }
  return false;
}

export function maintenanceHome(path: string): string {
  return path === "/en" || path.startsWith("/en/") ? "/en" : "/";
}

export function adminDestination(redirect: unknown, localePrefix: string): string {
  const fallback = `${localePrefix}/admin`;
  if (typeof redirect !== "string") {
    return fallback;
  }
  if (
    !redirect.startsWith("/") ||
    redirect.startsWith("//") ||
    redirect.startsWith("/\\")
  ) {
    return fallback;
  }
  const allowed = ["/admin", "/en/admin"].some(
    (root) => redirect === root || redirect.startsWith(`${root}/`),
  );
  return allowed ? redirect : fallback;
}
