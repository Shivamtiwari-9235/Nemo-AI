const DEFAULT_API_URL = 'http://localhost:5000/api';
let accessToken = null;

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function setAccessToken(token) {
  accessToken = token || null;
}

function getAuthorizationHeader(headers = {}) {
  return headers.Authorization || (accessToken ? `Bearer ${accessToken}` : undefined);
}

function getApiBaseUrl() {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL;
  const baseUrl = (configuredUrl && configuredUrl.trim()) || DEFAULT_API_URL;
  const normalizedUrl = baseUrl.replace(/\/+$/, '');
  return /\/api$/i.test(normalizedUrl) ? normalizedUrl : `${normalizedUrl}/api`;
}

export function buildQuery(params = {}) {
  const entries = Object.entries(params).filter(
    ([, value]) => value !== undefined && value !== null && value !== ''
  );
  if (entries.length === 0) return '';

  const query = entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  return `?${query}`;
}

function parseApiResponse(status, responseText, responseOk) {
  let payload = null;
  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch (_error) {
      throw new ApiError(
        status,
        'INVALID_RESPONSE',
        'The server returned an invalid response.'
      );
    }
  }

  if (!responseOk || (payload && payload.ok === false)) {
    const error = payload && payload.error;
    throw new ApiError(
      status,
      (error && error.code) || 'HTTP_ERROR',
      (error && error.message) || `Request failed with status ${status}.`,
      error && error.details
    );
  }

  return payload && Object.prototype.hasOwnProperty.call(payload, 'data')
    ? payload.data
    : payload;
}

export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    ...fetchOptions
  } = options;
  const requestHeaders = { Accept: 'application/json', ...headers };
  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData;

  if (body !== undefined && !isFormData && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }
  const authorization = getAuthorizationHeader(requestHeaders);
  if (authorization) requestHeaders.Authorization = authorization;

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...fetchOptions,
    method,
    headers: requestHeaders,
    body:
      body === undefined || isFormData
        ? body
        : JSON.stringify(body),
  });

  const responseText = await response.text();
  return parseApiResponse(response.status, responseText, response.ok);
}

export function apiUploadRequest(
  path,
  body,
  { timeoutMessage = 'Statement upload timed out. Please check your connection and try again.' } = {}
) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${getApiBaseUrl()}${path}`);
    xhr.setRequestHeader('Accept', 'application/json');
    const authorization = getAuthorizationHeader();
    if (authorization) xhr.setRequestHeader('Authorization', authorization);
    xhr.timeout = 75000;

    xhr.onload = () => {
      try {
        resolve(parseApiResponse(
          xhr.status,
          xhr.responseText,
          xhr.status >= 200 && xhr.status < 300
        ));
      } catch (error) {
        reject(error);
      }
    };
    xhr.onerror = () => {
      reject(new ApiError(
        xhr.status,
        'NETWORK_ERROR',
        'Unable to reach the server. Check your connection and try again.'
      ));
    };
    xhr.ontimeout = () => {
      reject(new ApiError(
        xhr.status,
        'UPLOAD_TIMEOUT',
        timeoutMessage
      ));
    };
    xhr.onabort = () => {
      reject(new ApiError(xhr.status, 'REQUEST_ABORTED', 'The request was cancelled.'));
    };

    try {
      xhr.send(body);
    } catch (error) {
      reject(error);
    }
  });
}
