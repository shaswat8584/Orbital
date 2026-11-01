import supabase from './supabaseClient.js';

const BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

export class ApiError extends Error {
  constructor(message, code = 'API_ERROR', status = 500, details = []) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export async function apiRequest(endpoint, options = {}) {
  const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${endpoint}`;

  const defaultHeaders = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  const config = {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
    credentials: 'include', // Ensure cookies are sent and received
  };

  // Attach Supabase access token if available and not already provided
  if (!config.headers.Authorization && supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.access_token) {
        config.headers.Authorization = `Bearer ${data.session.access_token}`;
      }
    } catch {
      // Fall back without authorization header
    }
  }

  if (
    config.body &&
    typeof config.body === 'object' &&
    !(typeof FormData !== 'undefined' && config.body instanceof FormData)
  ) {
    config.body = JSON.stringify(config.body);
  }

  try {
    const response = await fetch(url, config);
    let json = null;

    try {
      json = await response.json();
    } catch {
      // Non-JSON or empty response
    }

    if (!response.ok) {
      const errorData = json?.error || {};
      throw new ApiError(
        errorData.message || `Request failed with status ${response.status}`,
        errorData.code || 'HTTP_ERROR',
        response.status,
        errorData.details || []
      );
    }

    if (json && typeof json === 'object') {
      const data = json.data !== undefined ? json.data : json;
      if (data && typeof data === 'object') {
        if (data.data === undefined) {
          try {
            Object.defineProperty(data, 'data', {
              value: data,
              enumerable: false,
              configurable: true,
            });
          } catch {
            // Ignore if sealed or non-extensible
          }
        }
        if (json.unreadCount !== undefined && data.unreadCount === undefined) {
          try {
            data.unreadCount = json.unreadCount;
          } catch {
            // Ignore
          }
        }
        if (json.pagination !== undefined && data.pagination === undefined) {
          try {
            data.pagination = json.pagination;
          } catch {
            // Ignore
          }
        }
      }
      return data;
    }

    return json;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(error.message || 'Network error occurred', 'NETWORK_ERROR', 0);
  }
}

export const api = {
  get: (endpoint, options) => apiRequest(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: 'POST', body }),
  patch: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: 'PATCH', body }),
  delete: (endpoint, options) => apiRequest(endpoint, { ...options, method: 'DELETE' }),
};
