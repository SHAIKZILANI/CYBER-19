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

export async function apiFetch(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (!['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method)) {
    await ensureCsrfCookie();
    headers.set('X-XSRF-TOKEN', readCsrfCookie());
  }

  return fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'same-origin'
  });
}
