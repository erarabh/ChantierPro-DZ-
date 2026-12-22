import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured =
  isValidHttpUrl(rawUrl) && rawAnonKey.length > 20;

export const SUPABASE_PORTFOLIO_BUCKET = 'portfolios';

export interface SupabaseDebugError {
  targetUrl: string;
  method: string;
  httpStatus: number | null;
  statusText?: string;
  rawMessage: string;
  rawCause?: string;
  viteSupabaseUrlDefined: boolean;
  viteSupabaseUrl: string;
  timestamp: string;
}

let lastSupabaseError: SupabaseDebugError | null = null;

export function getSupabaseRuntimeInfo() {
  return {
    defined: Boolean(rawUrl),
    isValid: isValidHttpUrl(rawUrl),
    url: rawUrl || '(non définie)',
  };
}

function formatCause(cause: unknown): string | undefined {
  if (cause === undefined || cause === null) return undefined;
  if (cause instanceof Error) {
    return `${cause.name}: ${cause.message}`;
  }
  if (typeof cause === 'string') return cause;
  try {
    return JSON.stringify(cause);
  } catch {
    return String(cause);
  }
}

function sanitizeUrlForDebug(url: string): string {
  // Ensure no apikey query param ever leaks into logs or UI
  try {
    const parsed = new URL(url);
    if (parsed.searchParams.has('apikey')) {
      parsed.searchParams.set('apikey', '***');
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

function resolveRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function resolveRequestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method.toUpperCase();
  if (input instanceof Request && input.method) return input.method.toUpperCase();
  return 'GET';
}

export function clearLastSupabaseError(): void {
  lastSupabaseError = null;
}

export function getLastSupabaseError(): SupabaseDebugError | null {
  return lastSupabaseError;
}

export function buildSupabaseDebugError(
  err: unknown,
  fallback?: { targetUrl?: string; method?: string }
): SupabaseDebugError {
  const runtime = getSupabaseRuntimeInfo();
  if (lastSupabaseError) {
    return lastSupabaseError;
  }
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : (() => {
          try {
            return JSON.stringify(err);
          } catch {
            return String(err);
          }
        })();
  const cause =
    err instanceof Error && 'cause' in err
      ? formatCause((err as Error & { cause?: unknown }).cause)
      : undefined;

  const info: SupabaseDebugError = {
    targetUrl: sanitizeUrlForDebug(fallback?.targetUrl || runtime.url),
    method: fallback?.method || 'GET',
    httpStatus: null,
    rawMessage: message || 'Erreur inconnue',
    rawCause: cause,
    viteSupabaseUrlDefined: runtime.defined,
    viteSupabaseUrl: runtime.url,
    timestamp: new Date().toISOString(),
  };
  console.error('[Supabase Debug Error]', info);
  return info;
}

const debugSupabaseFetch: typeof fetch = async (input, init) => {
  const targetUrl = sanitizeUrlForDebug(resolveRequestUrl(input));
  const method = resolveRequestMethod(input, init);
  const runtime = getSupabaseRuntimeInfo();

  try {
    const response = await fetch(input, init);
    if (!response.ok) {
      let bodySnippet = '';
      try {
        const cloned = response.clone();
        bodySnippet = (await cloned.text()).slice(0, 400);
      } catch {
        // Ignore body read error
      }
      lastSupabaseError = {
        targetUrl,
        method,
        httpStatus: response.status,
        statusText: response.statusText || undefined,
        rawMessage: bodySnippet || response.statusText || `HTTP ${response.status}`,
        viteSupabaseUrlDefined: runtime.defined,
        viteSupabaseUrl: runtime.url,
        timestamp: new Date().toISOString(),
      };
      console.error('[Supabase HTTP Error]', lastSupabaseError);
    }
    return response;
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    const rawCause =
      err instanceof Error && 'cause' in err
        ? formatCause((err as Error & { cause?: unknown }).cause)
        : undefined;
    lastSupabaseError = {
      targetUrl,
      method,
      httpStatus: null,
      rawMessage,
      rawCause,
      viteSupabaseUrlDefined: runtime.defined,
      viteSupabaseUrl: runtime.url,
      timestamp: new Date().toISOString(),
    };
    console.error('[Supabase Network Error]', lastSupabaseError, err);
    throw err;
  }
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      global: {
        fetch: debugSupabaseFetch,
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
  : null;

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase non configuré. Définissez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY.'
    );
  }
  return supabase;
}
