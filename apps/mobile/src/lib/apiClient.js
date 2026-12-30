export class ApiError extends Error {
  constructor(message, code = 'API_ERROR', status = 500, details = []) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function buildUrl(baseUrl, path) {
  if (!baseUrl || typeof baseUrl !== 'string') {
    throw new ApiError('API base URL is not configured.', 'MISSING_CONFIG', 0);
  }
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
    throw new ApiError(
      'API path must be a relative path starting with "/".',
      'INVALID_PATH',
      0
    );
  }

  const normalizedBase = baseUrl.replace(/\/+$/, '');
  return `${normalizedBase}${path}`;
}

function parseJsonSafe(rawText) {
  if (!rawText) {
    return { ok: true, value: null };
  }
  try {
    return { ok: true, value: JSON.parse(rawText) };
  } catch {
    return { ok: false, value: null };
  }
}

export function createApiClient({
  baseUrl,
  getAccessToken,
  fetchImpl = globalThis.fetch,
  timeoutMs = 45000,
} = {}) {
  async function requestEnvelope(path, options = {}) {
    const {
      method = 'GET',
      body,
      headers = {},
      requireAuth = true,
      signal: externalSignal,
      timeoutMs: requestTimeoutMs = timeoutMs,
    } = options;

    const url = buildUrl(baseUrl, path);
    const requestHeaders = {
      Accept: 'application/json',
      ...headers,
    };

    const controller = new AbortController();
    let timedOut = false;

    const onExternalAbort = () => {
      controller.abort(externalSignal?.reason);
    };

    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort(externalSignal.reason);
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, requestTimeoutMs);

    try {
      if (requireAuth && !requestHeaders.Authorization) {
        let token = null;
        if (typeof getAccessToken === 'function') {
          try {
            token = await new Promise((resolve, reject) => {
              if (controller.signal.aborted) {
                const err = new Error('aborted');
                err.name = 'AbortError';
                reject(err);
                return;
              }
              const onAbort = () => {
                const err = new Error('aborted');
                err.name = 'AbortError';
                reject(err);
              };
              controller.signal.addEventListener('abort', onAbort, { once: true });
              Promise.resolve()
                .then(() => getAccessToken())
                .then(
                  (value) => {
                    controller.signal.removeEventListener('abort', onAbort);
                    resolve(value);
                  },
                  (err) => {
                    controller.signal.removeEventListener('abort', onAbort);
                    reject(err);
                  }
                );
            });
          } catch (error) {
            if (error?.name === 'AbortError' || timedOut || externalSignal?.aborted) {
              throw error;
            }
            throw new ApiError(
              error?.message || 'Unable to read authentication token.',
              'AUTH_TOKEN_ERROR',
              0
            );
          }
        }
        if (!token) {
          throw new ApiError(
            'Authentication required. Please sign in again.',
            'UNAUTHORIZED',
            401
          );
        }
        requestHeaders.Authorization = `Bearer ${token}`;
      }

      let serializedBody = body;
      if (
        body !== undefined &&
        body !== null &&
        typeof body === 'object' &&
        !(typeof FormData !== 'undefined' && body instanceof FormData)
      ) {
        if (!requestHeaders['Content-Type']) {
          requestHeaders['Content-Type'] = 'application/json';
        }
        serializedBody = JSON.stringify(body);
      }

      const response = await fetchImpl(url, {
        method,
        headers: requestHeaders,
        body: serializedBody,
        signal: controller.signal,
      });

      if (response.status === 204) {
        return null;
      }

      const rawText = await response.text();
      const parsed = parseJsonSafe(rawText);

      if (!response.ok) {
        const errorData =
          parsed.ok && parsed.value && typeof parsed.value === 'object'
            ? parsed.value.error
            : null;
        if (errorData && typeof errorData === 'object') {
          throw new ApiError(
            errorData.message || `Request failed with status ${response.status}.`,
            errorData.code || 'HTTP_ERROR',
            response.status,
            Array.isArray(errorData.details) ? errorData.details : []
          );
        }
        throw new ApiError(
          `Request failed with status ${response.status}.`,
          'HTTP_ERROR',
          response.status
        );
      }

      if (!parsed.ok) {
        throw new ApiError(
          'Received an invalid response from the server.',
          'INVALID_RESPONSE',
          response.status
        );
      }

      return parsed.value;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      if (timedOut) {
        throw new ApiError('Request timed out. Please try again.', 'TIMEOUT', 0);
      }
      if (externalSignal?.aborted || error?.name === 'AbortError') {
        throw new ApiError('Request was cancelled.', 'ABORTED', 0);
      }
      throw new ApiError(
        error?.message || 'Unable to reach the server. Check your connection.',
        'NETWORK_ERROR',
        0
      );
    } finally {
      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  async function request(path, options = {}) {
    const envelope = await requestEnvelope(path, options);
    if (
      envelope &&
      typeof envelope === 'object' &&
      !Array.isArray(envelope) &&
      Object.prototype.hasOwnProperty.call(envelope, 'data')
    ) {
      return envelope.data;
    }
    return envelope;
  }

  return {
    request,
    requestEnvelope,
    get: (path, options) => request(path, { ...options, method: 'GET' }),
    post: (path, body, options) => request(path, { ...options, method: 'POST', body }),
    patch: (path, body, options) => request(path, { ...options, method: 'PATCH', body }),
    delete: (path, options) => request(path, { ...options, method: 'DELETE' }),
  };
}
