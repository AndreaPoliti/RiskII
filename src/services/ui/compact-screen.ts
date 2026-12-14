/**
 * Phone-sized screens: narrow portrait or short landscape.
 * Keep in step with the `$compact` media query of src/styles/_breakpoints.scss.
 */
export const COMPACT_SCREEN_QUERY = '(max-width: 48rem), (max-height: 30rem)';

/** True on a phone-sized screen; false where matchMedia is missing (tests, server). */
export function isCompactScreen(): boolean {
  return globalThis.matchMedia?.(COMPACT_SCREEN_QUERY).matches ?? false;
}
