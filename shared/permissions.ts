// Permission keys are code capabilities, so they live in code. Roles (which keys a user gets) are data.
export const PERMISSIONS = {
  'stock.view': 'View stock',
  'stock.edit': 'Add, edit, adjust and transfer stock',
  'stock.import': 'Bulk import from Excel',
  'stock.export': 'Export to Excel',
  'staff.viewPrivate': 'See sensitive fields (e.g. who an asset is issued to)',
  'people.manage': 'Manage the staff directory',
  'locations.manage': 'Manage locations',
  'categories.manage': 'Manage categories',
  'fields.manage': 'Manage fields and labels',
  'users.manage': 'Manage users',
  'roles.manage': 'Manage roles',
  'share.manage': 'Create and revoke share links',
  'settings.manage': 'Manage settings and full backup',
  'audit.view': 'View stock history and the activity log',
} as const

export type Permission = keyof typeof PERMISSIONS
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[]
export const isPermission = (p: string): p is Permission => p in PERMISSIONS
