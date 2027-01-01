let unauthorizedHandler = null;
let activeTeamId = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function setActiveTeamId(teamId) {
  if (teamId === null || teamId === undefined || teamId === '') {
    activeTeamId = null;
    return;
  }
  activeTeamId = String(teamId);
}

export function getActiveTeamId() {
  return activeTeamId;
}

function readCsrfCookie() {
  const csrfCookie = document.cookie
    .split('; ')
    .find(cookie => cookie.startsWith('XSRF-TOKEN='));

  return csrfCookie ? decodeURIComponent(csrfCookie.slice('XSRF-TOKEN='.length)) : null;
}

async function ensureCsrfCookie() {
  if (readCsrfCookie()) {
    return;
  }

  const response = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
  if (!response.ok || !readCsrfCookie()) {
    throw new Error('Unable to initialize request security token');
  }
}

export async function readApiError(response, fallback = `Request failed (${response.status})`) {
  try {
    const data = await response.json();
    if (data && (data.message || data.error)) {
      return data.message || data.error;
    }
  } catch {
    // Non-JSON error response; use fallback.
  }
  return fallback;
}

export async function apiFetch(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (activeTeamId !== null && !options.skipTeamHeader && !headers.has('X-Team-Id')) {
    headers.set('X-Team-Id', activeTeamId);
  }

  if (!['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method)) {
    await ensureCsrfCookie();
    headers.set('X-XSRF-TOKEN', readCsrfCookie());
  }

  const response = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'same-origin'
  });

  if (
    response.status === 401 &&
    !options.skipAuthRedirect &&
    !url.startsWith('/api/auth/login') &&
    !url.startsWith('/api/auth/csrf') &&
    unauthorizedHandler
  ) {
    unauthorizedHandler();
  }

  return response;
}
