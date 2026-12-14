export type PermissionAction = 'view' | 'add' | 'edit' | 'delete';

export const isOwnerOrAdmin = (profile: any): boolean => {
  if (!profile) return false;
  if (profile.isOwner === true) return true;
  const roleName = typeof profile.role === 'object' ? profile.role?.name : profile.role;
  return Number(profile.roleId) === 1 || String(roleName || '').toLowerCase() === 'admin';
};

export const canPerform = (
  profile: any,
  page: string,
  action: PermissionAction
): boolean => {
  if (!profile) return false;
  if (isOwnerOrAdmin(profile)) return true;

  if (!profile.permissions) {
    // Default safe fallback for non-admin staff without explicit permissions:
    // allow view, deny destructive actions
    return action === 'view';
  }

  try {
    const perms =
      typeof profile.permissions === 'string'
        ? JSON.parse(profile.permissions)
        : profile.permissions;
    const pagePerms = perms?.[page];
    if (!pagePerms) return action === 'view';
    return pagePerms[action] === true;
  } catch {
    return action === 'view';
  }
};
