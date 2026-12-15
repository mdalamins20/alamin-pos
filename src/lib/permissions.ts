export type PermissionAction = 'view' | 'add' | 'edit' | 'delete';

export const isOwnerOrAdmin = (profile: any): boolean => {
  if (!profile) return false;
  if (profile.status === 'disabled') return false;
  if (profile.isOwner === true) return true;
  const roleName = typeof profile.role === 'object' ? profile.role?.name : profile.role;
  return Number(profile.roleId) === 1 || String(roleName || '').toLowerCase() === 'admin';
};

// M1: Role-based default permission matrix (default-deny for unlisted pages/actions)
const ROLE_DEFAULTS: Record<string, Record<string, Partial<Record<PermissionAction, boolean>>>> = {
  manager: {
    Dashboard: { view: true },
    POS: { view: true, add: true, edit: true },
    'Sales Orders': { view: true, add: true, edit: true },
    'Customer Dues': { view: true, add: true, edit: true },
    Invoices: { view: true, edit: true },
    Inventory: { view: true, add: true, edit: true },
    Purchases: { view: true, add: true, edit: true },
    Customers: { view: true, add: true, edit: true },
    Expenses: { view: true, add: true, edit: true },
    Reports: { view: true },
  },
  cashier: {
    POS: { view: true, add: true },
    'Sales Orders': { view: true, add: true },
    'Customer Dues': { view: true, add: true },
    Invoices: { view: true },
    Customers: { view: true, add: true },
  },
};

export const canPerform = (
  profile: any,
  page: string,
  action: PermissionAction
): boolean => {
  if (!profile || profile.status === 'disabled') return false;
  if (isOwnerOrAdmin(profile)) return true;

  // Check explicit per-page permissions assigned by the Company Owner first
  if (profile.permissions) {
    try {
      const perms =
        typeof profile.permissions === 'string'
          ? JSON.parse(profile.permissions)
          : profile.permissions;
      if (perms && typeof perms === 'object' && Object.keys(perms).length > 0) {
        const pagePerms = perms[page];
        // M1: Default deny if page is not explicitly granted
        return pagePerms?.[action] === true;
      }
    } catch {
      return false;
    }
  }

  // Fallback to strict role template (default-deny for anything not in the role template)
  const roleName = String(
    typeof profile.role === 'object' ? profile.role?.name : profile.role || ''
  )
    .trim()
    .toLowerCase();
  const roleKey =
    Number(profile.roleId) === 2 || roleName === 'manager' ? 'manager' : 'cashier';
  return ROLE_DEFAULTS[roleKey]?.[page]?.[action] === true;
};
