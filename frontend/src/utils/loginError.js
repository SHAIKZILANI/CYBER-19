export async function readLoginError(response) {
  if (response.status === 401) {
    return 'Invalid email or password';
  }

  let body = '';
  try {
    body = (await response.text()).trim();
  } catch {
    // Ignore body read failures and fall back to status-based messages.
  }

  if (response.status === 403 && body.includes('Invalid CORS request')) {
    return 'Login request was blocked by CORS policy. Check allowed origins and try again.';
  }

  if (body) {
    try {
      const data = JSON.parse(body);
      if (data && (data.message || data.error)) {
        return data.message || data.error;
      }
    } catch {
      // Non-JSON error body; fall back to status-based messages.
    }
  }

  if (response.status === 403) {
    return 'Request was rejected by server security policy (403). Please refresh the page and try again.';
  }

  return `Unable to sign in right now (${response.status}). Please try again.`;
}
