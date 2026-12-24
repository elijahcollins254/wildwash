export function hasUserRole(
  role: unknown,
  roles: unknown,
  expectedRole: string,
): boolean {
  return role === expectedRole || (Array.isArray(roles) && roles.includes(expectedRole));
}

export function isLaundryPartnerRole(
  role: unknown,
  roles: unknown,
  staffType: unknown,
): boolean {
  return hasUserRole(role, roles, "washer") || staffType === "washer";
}
