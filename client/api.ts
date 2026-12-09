import type {
  ApiErrorBody,
  ExportJsonPayload,
  Presentation,
  SelfTestResult,
  Slide,
  SuggestResponse,
  User,
} from '../shared/types.ts';

export class ApiError extends Error {
  status: number;
  error: string;
  field: string | null;
  isNetworkError: boolean;

  constructor(
    status: number,
    error: string,
    message: string,
    field: string | null = null,
    isNetworkError = false
  ) {
    super(message);
    this.status = status;
    this.error = error;
    this.field = field;
    this.isNetworkError = isNetworkError;
  }
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
      ...init,
    });
  } catch {
    throw new ApiError(
      0,
      'network_error',
      'Could not reach the server. Check your connection and retry.',
      null,
      true
    );
  }

  let parsed: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
  } else {
    const text = await response.text();
    parsed = text;
  }

  if (!response.ok) {
    const errBody =
      parsed && typeof parsed === 'object' ? (parsed as Partial<ApiErrorBody>) : undefined;
    const fallbackMessage =
      response.status === 404
        ? 'Backend API endpoint is unavailable (HTTP 404). Make sure the Express server is running and refresh.'
        : `Request failed with status ${response.status}`;
    throw new ApiError(
      response.status,
      errBody?.error || `http_${response.status}`,
      errBody?.message || fallbackMessage,
      errBody?.field ?? null,
      false
    );
  }

  return parsed as T;
}

export interface HealthInfo {
  ok: boolean;
  demoMode: boolean;
}

export const api = {
  getHealth(): Promise<HealthInfo> {
    return requestJson<HealthInfo>('/api/health', { method: 'GET' });
  },

  getMe(): Promise<{ user: User }> {
    return requestJson<{ user: User }>('/api/auth/me', { method: 'GET' });
  },

  register(payload: { name: string; email: string; password: string }): Promise<{ user: User }> {
    return requestJson<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }): Promise<{ user: User }> {
    return requestJson<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  demoLogin(email: string): Promise<{ user: User }> {
    return requestJson<{ user: User }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  listPresentations(
    limit = 50,
    offset = 0
  ): Promise<{ presentations: Presentation[]; total: number; limit: number; offset: number }> {
    return requestJson(`/api/presentations?limit=${limit}&offset=${offset}`, { method: 'GET' });
  },

  createPresentation(payload: {
    topic: string;
    audience: string;
    duration_minutes: unknown;
  }): Promise<{ presentation: Presentation }> {
    return requestJson('/api/presentations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getPresentation(id: number): Promise<{ presentation: Presentation; slides: Slide[] }> {
    return requestJson(`/api/presentations/${id}`, { method: 'GET' });
  },

  updatePresentation(
    id: number,
    payload: { topic: string; audience: string; duration_minutes: unknown }
  ): Promise<{ presentation: Presentation }> {
    return requestJson(`/api/presentations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deletePresentation(id: number): Promise<{ ok: boolean }> {
    return requestJson(`/api/presentations/${id}`, { method: 'DELETE' });
  },

  duplicatePresentation(id: number): Promise<{ presentation: Presentation }> {
    return requestJson(`/api/presentations/${id}/duplicate`, { method: 'POST' });
  },

  createSlide(
    presentationId: number,
    slide: Omit<Slide, 'id' | 'presentation_id' | 'sequence'>
  ): Promise<{ slide: Slide; slides: Slide[] }> {
    return requestJson(`/api/presentations/${presentationId}/slides`, {
      method: 'POST',
      body: JSON.stringify(slide),
    });
  },

  updateSlide(
    slideId: number,
    slide: Omit<Slide, 'id' | 'presentation_id' | 'sequence'>
  ): Promise<{ slide: Slide }> {
    return requestJson(`/api/slides/${slideId}`, {
      method: 'PUT',
      body: JSON.stringify(slide),
    });
  },

  deleteSlide(slideId: number): Promise<{ ok: boolean; slides: Slide[] }> {
    return requestJson(`/api/slides/${slideId}`, { method: 'DELETE' });
  },

  duplicateSlide(slideId: number): Promise<{ slide: Slide; slides: Slide[] }> {
    return requestJson(`/api/slides/${slideId}/duplicate`, { method: 'POST' });
  },

  reorderSlides(presentationId: number, orderedIds: number[]): Promise<{ slides: Slide[] }> {
    return requestJson(`/api/presentations/${presentationId}/slides/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ orderedIds }),
    });
  },

  bulkReplaceSlides(
    presentationId: number,
    slides: Array<Omit<Slide, 'presentation_id' | 'sequence'>>,
    signal?: AbortSignal
  ): Promise<{ slides: Slide[] }> {
    return requestJson(`/api/presentations/${presentationId}/slides/bulk`, {
      method: 'PUT',
      body: JSON.stringify({ slides }),
      signal,
    });
  },

  autofixSlides(
    presentationId: number,
    mode: 'trim' | 'distribute'
  ): Promise<{ slides: Slide[] }> {
    return requestJson(`/api/presentations/${presentationId}/autofix?mode=${mode}`, {
      method: 'POST',
    });
  },

  suggestOutline(presentationId: number): Promise<SuggestResponse> {
    return requestJson(`/api/presentations/${presentationId}/suggest`, {
      method: 'POST',
    });
  },

  loadSampleData(): Promise<{ ok: boolean; createdIds: number[] }> {
    return requestJson('/api/sample-data', { method: 'POST' });
  },

  runSelfTests(): Promise<{ results: SelfTestResult[] }> {
    return requestJson('/api/selftest', { method: 'POST' });
  },

  async fetchExportText(
    presentationId: number,
    format: 'md' | 'txt'
  ): Promise<string> {
    let response: Response;
    try {
      response = await fetch(`/api/presentations/${presentationId}/export?format=${format}`, {
        credentials: 'include',
      });
    } catch {
      throw new ApiError(0, 'network_error', 'Could not reach the server.', null, true);
    }
    if (!response.ok) {
      let msg = `Export failed (${response.status})`;
      try {
        const body = await response.json();
        if (body?.message) msg = body.message;
      } catch {
        // ignore
      }
      throw new ApiError(response.status, `http_${response.status}`, msg);
    }
    return response.text();
  },

  fetchExportJson(presentationId: number): Promise<ExportJsonPayload> {
    return requestJson(`/api/presentations/${presentationId}/export?format=json`, {
      method: 'GET',
    });
  },
};
