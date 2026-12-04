// Central place for build-time configuration. Vite inlines VITE_* variables at
// build time, so everything here is public — never put secrets in VITE_* vars.

export interface AppConfig {
  apiUrl: string;
  cognitoAuthority: string;
  cognitoClientId: string;
  cognitoDomain: string;
  redirectUri: string;
  turnstileSiteKey: string;
  /** `?debug=1` in the URL: FPS counter, all landmarks, pinch ratios. */
  debug: boolean;
}

type Env = Record<string, string | undefined>;

export function readConfig(env: Env, search: string): AppConfig {
  return {
    apiUrl: env.VITE_API_URL ?? 'http://localhost:3000',
    cognitoAuthority: env.VITE_COGNITO_AUTHORITY ?? '',
    cognitoClientId: env.VITE_COGNITO_CLIENT_ID ?? '',
    cognitoDomain: env.VITE_COGNITO_DOMAIN ?? '',
    redirectUri: env.VITE_REDIRECT_URI ?? '',
    turnstileSiteKey: env.VITE_TURNSTILE_SITE_KEY ?? '',
    debug: new URLSearchParams(search).get('debug') === '1',
  };
}

export const config: AppConfig = readConfig(
  import.meta.env as Env,
  typeof window === 'undefined' ? '' : window.location.search,
);
