export const STUDENT_HOME = '/9fit/os';
export const AUTH_CALLBACK = '/auth/callback';
export function rolesFromIdentity(value: unknown): string[] {
  return Array.isArray(value)
    ? value.flatMap(row => row && typeof row === 'object' && 'role' in row && typeof row.role === 'string' ? [row.role] : [])
    : [];
}
export function loginDestination(profileRole: string | null | undefined, roles: string[] = []): string {
  // Canonical profile wins over legacy role rows; no email or user-editable metadata.
  const effective = profileRole ? [profileRole] : roles;
  return effective.some(role => ['super_admin', 'admin', 'trainer', 'professor'].includes(role)) ? '/app' : STUDENT_HOME;
}
