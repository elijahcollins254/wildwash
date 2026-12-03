export function hasUserRole(
  role: unknown,
  roles: unknown,
  expectedRole: string,
): boolean {
  return role === expectedRole || (Array.isArray(roles) && roles.includes(expectedRole));
}
