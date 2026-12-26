export const CORE_ROLES = ["professor", "trainer", "admin", "super_admin"] as const;
/** Core pages fail closed even when a route omits its explicit role list. */
export function requiredRouteRoles(pathname: string, explicit?: readonly string[]): readonly string[] | undefined {
  return explicit ?? (pathname === "/app" || pathname.startsWith("/app/") ? CORE_ROLES : undefined);
}
