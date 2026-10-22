export function isMaintenanceOn(value: string | undefined): boolean {
  return (value ?? "").trim().toLowerCase() === "true";
}

export function shouldBypassMaintenance(pathname: string): boolean {
  return (
    pathname === "/maintenance" ||
    pathname.startsWith("/maintenance/") ||
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/images/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/favicon.ico"
  );
}
