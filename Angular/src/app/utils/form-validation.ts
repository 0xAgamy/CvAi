import { AbstractControl } from '@angular/forms';

/**
 * Maps the first validation error of a control to a user-facing message.
 *
 * Returns `null` when the control has no errors or has not been touched yet,
 * so templates can render errors only after user interaction (or submit).
 */
export function firstErrorMessage(
  control: AbstractControl,
  messages: Record<string, string>,
): string | null {
  if (!control.touched || control.errors === null) {
    return null;
  }
  for (const [key, message] of Object.entries(messages)) {
    if (control.errors?.[key] !== undefined) {
      return message;
    }
  }
  return null;
}
