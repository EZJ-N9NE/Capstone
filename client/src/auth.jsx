import { useEffect, useState } from 'react';
import { Auth0Provider, useAuth0 } from '@auth0/auth0-react';
import { getMe, setAccessTokenGetter } from './api/client.js';

const domain = import.meta.env.VITE_AUTH0_DOMAIN;
const clientId = import.meta.env.VITE_AUTH0_CLIENT_ID;
const audience = import.meta.env.VITE_AUTH0_AUDIENCE;
export const authEnabled = Boolean(domain && clientId && audience);

// Lets the plain-JS API client ask Auth0 for a token without being a React component.
function AuthTokenBridge({ children }) {
  const { isAuthenticated, getAccessTokenSilently } = useAuth0();
  // Set during render (not in an effect) so it's already in place when children's effects run,
  // since React runs child effects before parent effects.
  setAccessTokenGetter(isAuthenticated ? () => getAccessTokenSilently() : async () => null);
  return children;
}

export function AuthProvider({ children }) {
  if (!authEnabled) return children;
  return (
    <Auth0Provider
      domain={domain}
      clientId={clientId}
      authorizationParams={{ redirect_uri: window.location.origin, audience }}
      // Keep users signed in across reloads. Browsers block the third-party cookies
      // Auth0's default silent login relies on, so use stored tokens + refresh tokens.
      cacheLocation="localstorage"
      useRefreshTokens
      useRefreshTokensFallback
    >
      <AuthTokenBridge>{children}</AuthTokenBridge>
    </Auth0Provider>
  );
}

// Header control: "Sign in" when signed out, avatar + name + "Sign out" when signed in.
export function AuthButton() {
  if (!authEnabled) return null;
  return <AuthButtonInner />;
}

function AuthButtonInner() {
  const { isLoading, isAuthenticated, user, loginWithRedirect, logout, error } = useAuth0();
  const [syncError, setSyncError] = useState(null);

  // Creates the user's row on the server the first time they sign in.
  useEffect(() => {
    if (!isAuthenticated) return;
    getMe().then(() => setSyncError(null)).catch((e) => setSyncError(e.message));
  }, [isAuthenticated]);

  if (isLoading) return <div className="auth" />;
  if (!isAuthenticated) {
    return (
      <div className="auth">
        {error && <span className="auth-error" title={error.message}>Sign-in failed</span>}
        <button type="button" onClick={() => loginWithRedirect()}>Sign in</button>
      </div>
    );
  }
  return (
    <div className="auth">
      {syncError && <span className="auth-error" title={syncError}>Server sign-in failed</span>}
      {user?.picture && <img className="avatar" src={user.picture} alt="" referrerPolicy="no-referrer" />}
      <span className="auth-name">{user?.name || user?.email}</span>
      <button
        type="button"
        className="secondary"
        onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })}
      >
        Sign out
      </button>
    </div>
  );
}
