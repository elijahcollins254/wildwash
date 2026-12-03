export type StaffType = "washer" | "folder" | "fumigator";

function isStaffType(value: unknown): value is StaffType {
  return value === "washer" || value === "folder" || value === "fumigator";
}

export function getStaffType(role: unknown, staffType: unknown): StaffType | null {
  return getStaffTypeForRoles([role], staffType);
}

export function getStaffTypeForRoles(roles: unknown[], staffType: unknown): StaffType | null {
  const staffRole = roles.find(isStaffType);
  if (staffRole) return staffRole;
  if (roles.includes("staff") && isStaffType(staffType)) return staffType;
  return null;
}

export function getStaffDashboardPath(role: unknown, staffType: unknown, roles: unknown[] = []): string | null {
  const resolvedStaffType = getStaffTypeForRoles([role, ...roles], staffType);
  return resolvedStaffType ? `/staff/${resolvedStaffType}` : null;
}
