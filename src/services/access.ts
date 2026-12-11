/** Presentation only. Every protected operation still needs authorization from Laravel. */
export function canEditStaffAccount(
  actorId: number | undefined,
  target: { id: number; role_ids: number[] },
  canUpdate: boolean,
  assignableRoleIds: ReadonlySet<number> | undefined,
): boolean {
  return actorId !== undefined && canUpdate && actorId !== target.id && !!assignableRoleIds
    && target.role_ids.every(roleId => assignableRoleIds.has(roleId))
}

export function canManageRolePermissions(
  assignedPermissionIds: number[],
  actorPermissionIds: ReadonlySet<number>,
  isSchoolAdmin: boolean,
): boolean {
  return isSchoolAdmin || assignedPermissionIds.every(id => actorPermissionIds.has(id))
}
