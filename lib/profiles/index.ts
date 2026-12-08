export {
  colorFromUserId,
  getProfileInitials,
  formatMemberSince,
  locationIcon,
  SERBIAN_CITIES,
  isCompletenessCardDismissed,
  dismissCompletenessCard,
  phoneLocalPart,
  splitPhone,
  normalizePhone,
  isValidSerbianPhone,
  isValidBosnianPhone,
  isValidPhone,
  DEFAULT_PHONE_COUNTRY_CODE,
  PHONE_COUNTRY_CODES,
} from './profile.helpers'
export { calculateProfileCompleteness } from './profile.completeness'
// `profile.avatar.ts` stays off this barrel - it pulls Sharp, which cannot ship to the client.
export {
  MANAGER_ROOT,
  MANAGER_LISTINGS,
  MANAGER_REQUESTS,
  MANAGER_FAVORITES,
  MANAGER_RENTALS,
  MANAGER_BILLING,
  MANAGER_SETTINGS,
  SETTINGS_PROFILE,
  SETTINGS_EDIT,
  SETTINGS_VERIFICATION,
  SETTINGS_LOCATIONS,
  SETTINGS_DELETE_ACCOUNT,
  MANAGER_NAV,
  SETTINGS_NAV,
  LEGACY_SETTINGS_REDIRECTS,
  managerNavItemIsActive,
  isRequestThreadPath,
  isManagerPath,
  managerSubpageTitle,
  managerBackHref,
} from './profile.nav'
export type { ManagerNavItem, ManagerNavKey, SettingsNavItem } from './profile.nav'
export {
  DELETE_CONFIRM_WORD,
  blockedReason,
  deletionErrorMessage,
  deletionWarnings,
  isDeleteConfirmed,
} from './account-deletion'
export type { AccountDeletionPreview } from './account-deletion'
