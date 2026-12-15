export { authService } from './auth.service'
export { authQueryKeys } from './auth.query'
export { getPasswordStrength, validateEmail, validatePassword, validatePhone } from './auth.validation'

// Server-only: import getCurrentUserId from './current-user.helpers' (uses next/headers)
export {
  registerHrefWithNext,
  rememberAuthNext,
  safeNextPath,
  takeAuthNext,
} from './auth.redirect'
export {
  EMAIL_CODE_LENGTH,
  emailChangeErrorMessage,
  needsNotificationEmail,
  normalizeEmail,
  validateEmailCode,
} from './email-change'
