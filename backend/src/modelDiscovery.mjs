import { SERVER_MODEL_CATALOG } from "./catalog.mjs";

const DISCOVERY_TIMEOUT_MS = 4500;

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function discoverOpenAIModels() {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return { providerId: "openai", live: false, models: [] };

  try {
    const res = await fetchWithTimeout("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return { providerId: "openai", live: false, models: [] };
    const data = await res.json();
    const models = Array.isArray(data.data)
      ? data.data
          .filter((m) => typeof m.id === "string" && /gpt/i.test(m.id))
          .slice(0, 12)
          .map((m) => ({
            providerId: "openai",
            id: m.id,
            name: m.id,
            sourceUrl: "https://platform.openai.com/docs/models",
            lastVerifiedDate: new Date().toISOString().slice(0, 10),
          }))
      : [];
    return { providerId: "openai", live: true, models };
  } catch {
    return { providerId: "openai", live: false, models: [] };
  }
}

async function discoverAnthropicModels() {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) return { providerId: "anthropic", live: false, models: [] };

  try {
    const res = await fetchWithTimeout("https://api.anthropic.com/v1/models", {
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
    });
    if (!res.ok) return { providerId: "anthropic", live: false, models: [] };
    const data = await res.json();
    const models = Array.isArray(data.data)
      ? data.data.slice(0, 12).map((m) => ({
          providerId: "anthropic",
          id: m.id,
          name: m.display_name || m.id,
          sourceUrl: "https://docs.anthropic.com/en/docs/about-claude/models",
          lastVerifiedDate: new Date().toISOString().slice(0, 10),
        }))
      : [];
    return { providerId: "anthropic", live: true, models };
  } catch {
    return { providerId: "anthropic", live: false, models: [] };
  }
}

async function discoverGeminiModels() {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { providerId: "gemini", live: false, models: [] };

  try {
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`,
    );
    if (!res.ok) return { providerId: "gemini", live: false, models: [] };
    const data = await res.json();
    const models = Array.isArray(data.models)
      ? data.models
          .filter((m) => typeof m.name === "string" && /gemini/i.test(m.name))
          .slice(0, 12)
          .map((m) => {
            const cleanId = m.name.replace(/^models\//, "");
            return {
              providerId: "gemini",
              id: cleanId,
              name: m.displayName || cleanId,
              sourceUrl: "https://ai.google.dev/gemini-api/docs/models",
              lastVerifiedDate: new Date().toISOString().slice(0, 10),
            };
          })
      : [];
    return { providerId: "gemini", live: true, models };
  } catch {
    return { providerId: "gemini", live: false, models: [] };
  }
}

async function discoverMistralModels() {
  const key = process.env.MISTRAL_API_KEY?.trim();
  if (!key) return { providerId: "mistral", live: false, models: [] };

  try {
    const res = await fetchWithTimeout("https://api.mistral.ai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return { providerId: "mistral", live: false, models: [] };
    const data = await res.json();
    const models = Array.isArray(data.data)
      ? data.data.slice(0, 12).map((m) => ({
          providerId: "mistral",
          id: m.id,
          name: m.name || m.id,
          sourceUrl: "https://docs.mistral.ai/getting-started/models/models_overview/",
          lastVerifiedDate: new Date().toISOString().slice(0, 10),
        }))
      : [];
    return { providerId: "mistral", live: true, models };
  } catch {
    return { providerId: "mistral", live: false, models: [] };
  }
}

async function discoverDeepSeekModels() {
  const key = process.env.DEEPSEEK_API_KEY?.trim();
  if (!key) return { providerId: "deepseek", live: false, models: [] };

  try {
    const res = await fetchWithTimeout("https://api.deepseek.com/models", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return { providerId: "deepseek", live: false, models: [] };
    const data = await res.json();
    const models = Array.isArray(data.data)
      ? data.data.slice(0, 12).map((m) => ({
          providerId: "deepseek",
          id: m.id,
          name: m.id,
          sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
          lastVerifiedDate: new Date().toISOString().slice(0, 10),
        }))
      : [];
    return { providerId: "deepseek", live: true, models };
  } catch {
    return { providerId: "deepseek", live: false, models: [] };
  }
}

async function discoverGroqModels() {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) return { providerId: "groq", live: false, models: [] };

  try {
    const res = await fetchWithTimeout("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return { providerId: "groq", live: false, models: [] };
    const data = await res.json();
    const models = Array.isArray(data.data)
      ? data.data.slice(0, 12).map((m) => ({
          providerId: "groq",
          id: m.id,
          name: m.id,
          sourceUrl: "https://console.groq.com/docs/models",
          lastVerifiedDate: new Date().toISOString().slice(0, 10),
        }))
      : [];
    return { providerId: "groq", live: true, models };
  } catch {
    return { providerId: "groq", live: false, models: [] };
  }
}

export async function discoverModelsAcrossProviders() {
  const results = await Promise.all([
    discoverOpenAIModels(),
    discoverAnthropicModels(),
    discoverGeminiModels(),
    discoverMistralModels(),
    discoverDeepSeekModels(),
    discoverGroqModels(),
  ]);

  const liveProviders = results.filter((r) => r.live).map((r) => r.providerId);
  const discoveredModels = results.flatMap((r) => r.models);

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    liveDiscoveryEnabled: liveProviders.length > 0,
    liveProviders,
    baselineCatalogCount: SERVER_MODEL_CATALOG.reduce(
      (sum, p) => sum + p.models.length,
      0,
    ),
    discoveredModels,
    message:
      liveProviders.length > 0
        ? `Live model discovery refreshed for: ${liveProviders.join(", ")}.`
        : "Using verified snapshot catalog (2026-12-17). Configure provider API keys in backend/.env for live model-list polling.",
  };
}
