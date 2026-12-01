import { StaffPermissionKey, StaffPermissions, StaffRole } from '../types/cafe';

export const ALL_PERMISSION_KEYS: StaffPermissionKey[] = [
  'pos',
  'orders',
  'expenses',
  'custody',
  'menu',
  'inventory',
  'analytics',
  'shifts',
  'deals',
  'backups',
  'settings',
  'staff',
];

export function getDefaultPermissionsForRole(role: StaffRole): StaffPermissions {
  if (role === 'owner' || role === 'manager') {
    return {
      pos: true,
      orders: true,
      expenses: true,
      custody: true,
      menu: true,
      inventory: true,
      analytics: true,
      shifts: true,
      deals: true,
      backups: true,
      settings: true,
      staff: true,
    };
  }
  if (role === 'cashier') {
    return {
      pos: true,
      orders: true,
      expenses: true,
      custody: true,
      menu: false,
      inventory: false,
      analytics: true,
      shifts: true,
      deals: false,
      backups: false,
      settings: false,
      staff: false,
    };
  }
  return {
    pos: false,
    orders: true,
    expenses: false,
    custody: false,
    menu: false,
    inventory: true,
    analytics: false,
    shifts: false,
    deals: false,
    backups: false,
    settings: false,
    staff: false,
  };
}

export function resolveEffectivePermissions(
  role: StaffRole,
  custom?: Partial<StaffPermissions> | null
): StaffPermissions {
  const defaults = getDefaultPermissionsForRole(role);
  if (!custom) return defaults;
  const merged = { ...defaults };
  for (const key of ALL_PERMISSION_KEYS) {
    if (typeof custom[key] === 'boolean') {
      merged[key] = custom[key] as boolean;
    }
  }
  return merged;
}
