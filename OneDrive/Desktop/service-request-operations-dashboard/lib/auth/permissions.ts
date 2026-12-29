import type { UserRole } from "../domain";

export type Permission =
  | "dashboard:view"
  | "requests:read"
  | "requests:cancel"
  | "providers:read"
  | "operations:stream";

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  "Operations Admin": new Set<Permission>([
    "dashboard:view",
    "requests:read",
    "requests:cancel",
    "providers:read",
    "operations:stream",
  ]),
  "Read-only Viewer": new Set<Permission>([
    "dashboard:view",
    "requests:read",
    "providers:read",
    "operations:stream",
  ]),
};

/** Checks whether a user role grants the requested capability. */
export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}
