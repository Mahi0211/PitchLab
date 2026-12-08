export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(init?.body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };

  const response = await fetch(`${API_BASE}${url}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let errorMessage = `API ${response.status}: ${response.statusText}`;
    try {
      const payload = (await response.json()) as {
        error?: string;
        message?: string;
        details?: {
          formErrors?: string[];
          fieldErrors?: Record<string, string[] | undefined>;
        };
      };
      errorMessage = payload.message || payload.error || errorMessage;
      const fieldIssues = payload.details?.fieldErrors
        ? Object.entries(payload.details.fieldErrors)
            .filter(([, msgs]) => Array.isArray(msgs) && msgs.length > 0)
            .slice(0, 3)
            .map(([field, msgs]) => `${field}: ${msgs![0]}`)
        : [];
      const formIssues = Array.isArray(payload.details?.formErrors)
        ? payload.details.formErrors.slice(0, 2)
        : [];
      const extra = [...formIssues, ...fieldIssues].join('; ');
      if (extra && !errorMessage.includes(extra)) {
        errorMessage = `${errorMessage} (${extra})`;
      }
    } catch {
      // Ignore JSON parse errors on non-JSON error responses.
    }
    throw new ApiError(response.status, errorMessage);
  }

  return (await response.json()) as T;
}
