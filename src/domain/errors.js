// DOMAIN - one error type for everything the screens show. `message` is always safe to display.
// `code` lets a caller react to a specific case without comparing text.
export class AppError extends Error {
  constructor(message, code = '') {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }
}

export const networkMessage = 'Could not reach the server. Check your connection and try again.';
export const sessionEndedMessage = 'Your session ended. Please sign out and sign in again.';
export const noPermissionMessage = 'You do not have permission to do this.';

// The readable text of anything that was thrown.
export const errorText = (e) => (e && e.message ? e.message : String(e));

export function isValidEmail(email) {
  const parts = email.split('@');
  return parts.length === 2 && parts[1].includes('.') && !email.includes(' ');
}

// "12" -> 12, "12x" or "" -> null
export function toInt(text) {
  const t = String(text).trim();
  return /^-?\d+$/.test(t) ? Number(t) : null;
}

export function toNumber(text) {
  const t = String(text).trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
