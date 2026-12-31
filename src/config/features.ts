/**
 * Application feature flags and development toggles.
 * 
 * DISABLE_TURNSTILE:
 * - Set to true during development to bypass Cloudflare Turnstile widget and validation.
 * - Set to false when ready for production to re-enable Cloudflare Turnstile security.
 */
export const DISABLE_TURNSTILE = false;

/**
 * Experimental Interactive Silk-Wave Aurora Background + Glass Halo on Public Homepage.
 * Set to false to instantly revert to the classic clean slate background.
 */
export const ENABLE_AURORA_BG = true;
