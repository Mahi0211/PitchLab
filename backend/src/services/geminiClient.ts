const DEFAULT_GEMINI_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-2.5-flash',
] as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseErrorMessage(rawText: string, fallbackStatusText: string): string {
  try {
    const parsed = JSON.parse(rawText) as { error?: { message?: string } };
    if (parsed.error?.message) return parsed.error.message;
  } catch {
    // ignore non-JSON body
  }
  return rawText.trim() || fallbackStatusText;
}

function extractSuggestedModel(errorMessage: string): string | null {
  const match = errorMessage.match(/models\/([a-z0-9._-]+)/i);
  if (!match) return null;
  const candidate = match[1].trim();
  // Avoid re-suggesting the deprecated 2.5-flash if it appeared earlier in the sentence
  const useMatch = errorMessage.match(/use\s+models\/([a-z0-9._-]+)/i);
  return useMatch ? useMatch[1].trim() : candidate;
}

export function extractGeminiJson(rawText: string): unknown {
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(stripped);
  } catch {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(stripped.slice(start, end + 1));
    }
    throw new Error('Malformed JSON returned by Gemini');
  }
}

export interface GeminiContentTurn {
  role: 'user' | 'model';
  parts: Array<Record<string, unknown>>;
}

export async function callGeminiGenerateContent(params: {
  apiKey: string;
  preferredModel: string;
  parts?: Array<Record<string, unknown>>;
  contents?: GeminiContentTurn[];
  systemInstruction?: string;
  generationConfig?: Record<string, unknown>;
}): Promise<{ ok: true; text: string; modelUsed: string } | { ok: false; reason: string }> {
  const { apiKey, preferredModel, parts, contents, systemInstruction, generationConfig } = params;

  const queue: string[] = [];
  const tried = new Set<string>();
  const enqueue = (model: string | null | undefined) => {
    const clean = model?.trim();
    if (clean && !tried.has(clean) && !queue.includes(clean)) {
      queue.push(clean);
    }
  };

  enqueue(preferredModel);
  for (const fallback of DEFAULT_GEMINI_FALLBACK_MODELS) {
    enqueue(fallback);
  }

  const normalizedContents: GeminiContentTurn[] =
    contents && contents.length > 0
      ? contents
      : [{ role: 'user', parts: parts ?? [] }];

  const requestBody: Record<string, unknown> = {
    contents: normalizedContents,
    generationConfig: generationConfig ?? { temperature: 0.2 },
  };
  if (systemInstruction?.trim()) {
    requestBody.systemInstruction = {
      parts: [{ text: systemInstruction.trim() }],
    };
  }
  const serializedBody = JSON.stringify(requestBody);

  let lastReason = 'Gemini API call failed.';
  const retryDelays = [800];

  while (queue.length > 0) {
    const model = queue.shift()!;
    tried.add(model);

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), 45000);
      let response: Response;
      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: serializedBody,
        });
      } catch (err) {
        const isAbort = err instanceof Error && err.name === 'AbortError';
        lastReason = isAbort
          ? `Gemini request timed out after 45s (${model}).`
          : `Gemini network error (${model}): ${err instanceof Error ? err.message : 'Unknown error'}`;
        if (attempt < retryDelays.length) {
          await sleep(retryDelays[attempt]);
          continue;
        }
        break; // Move on to next fallback model in queue
      } finally {
        clearTimeout(timeoutHandle);
      }

      if (response.ok) {
        const payload = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) {
          lastReason = `Gemini (${model}) returned an empty response payload.`;
          break;
        }
        return { ok: true, text, modelUsed: model };
      }

      const rawErr = await response.text().catch(() => '');
      const message = parseErrorMessage(rawErr, response.statusText);
      lastReason = `Gemini HTTP ${response.status} (${model}): ${message.slice(0, 160)}`;

      if (response.status === 404) {
        const suggested = extractSuggestedModel(message);
        if (suggested && !tried.has(suggested)) {
          queue.unshift(suggested);
        }
        break; // Move immediately to next fallback model in queue
      }

      if (response.status === 429 || response.status === 503) {
        if (attempt < retryDelays.length) {
          await sleep(retryDelays[attempt]);
          continue;
        }
        break; // Switch to next fallback model once retries on this model are exhausted
      }

      if (response.status === 408 || response.status >= 500) {
        break; // Try next fallback model on transient server errors
      }

      // Non-retryable client/auth error (e.g. invalid API key 400/401/403)
      return { ok: false, reason: lastReason };
    }
  }

  return { ok: false, reason: lastReason };
}
