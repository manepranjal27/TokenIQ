import { SERVER_MODEL_CATALOG } from "./catalog.mjs";
import { sanitizeExtractedWorkload } from "./extractionValidator.mjs";

export function getConfiguredAiStatus() {
  const preferred = (process.env.TOKENIQ_AI_PROVIDER || "auto").toLowerCase();
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());

  const available = [];
  if (hasOpenAI) available.push("openai");
  if (hasAnthropic) available.push("anthropic");
  if (hasGemini) available.push("gemini");

  let activeProvider = null;
  if (preferred !== "auto" && available.includes(preferred)) {
    activeProvider = preferred;
  } else if (available.length > 0) {
    activeProvider = available[0];
  }

  return {
    aiConfigured: activeProvider !== null,
    activeProvider,
    availableProviders: available,
  };
}

function buildSystemPrompt(currentWorkloads) {
  return `You are TokenIQ Assistant, a friendly, conversational LLM workload assistant.
You support BOTH:
1. Plain-English conversation: greetings (hi, hello, good morning), general questions about LLMs, tokens, models, prompt caching, batch processing, and TokenIQ. Answer those helpfully without interrupting or forcing a rigid form.
2. Structured workload extraction: when the user describes one or more AI workloads, extract/update every workload cleanly into the JSON schema below.

CRITICAL RULES:
- Do NOT calculate costs or give savings numbers before user confirmation.
- Do NOT invent missing numbers, percentages, or model IDs. Leave unspecified fields as null.
- If a value is inferred from context (for instance "customer support" -> taskType "chat"), list that field name in "inferredFields".
- If multiple workloads are mentioned, return separate workload objects with distinct IDs.
- If a user mentions an unrecognized/legacy model (e.g. "GPT-4.1" or "Claude"), set provider if known, set model to null, and put the string in "unrecognizedModel".

Valid providers and exact model IDs:
${JSON.stringify(SERVER_MODEL_CATALOG, null, 2)}

Valid taskType values: "chat", "classification", "summarisation", "code-generation", "rag", "agentic".
Valid qualityRequirement values: "frontier", "good-enough", "cheapest".

Current workload drafts in session:
${JSON.stringify(currentWorkloads ?? [], null, 2)}

Return STRICT JSON matching:
{
  "workloads": [
    {
      "id": "string (reuse existing id if updating, or generate a new unique id)",
      "provider": "openai|anthropic|gemini|mistral|deepseek|groq|null",
      "model": "exact model id from catalog or null",
      "unrecognizedModel": "string or null",
      "requestsPerMonth": number or null,
      "averageInputTokens": number or null,
      "averageOutputTokens": number or null,
      "taskType": "chat|classification|summarisation|code-generation|rag|agentic|null",
      "qualityRequirement": "frontier|good-enough|cheapest|null",
      "repeatedPrefixPercentage": number (0-100) or null,
      "batchPercentage": number (0-100) or null,
      "inferredFields": ["list of inferred field names"]
    }
  ],
  "assistantMessage": "Natural friendly reply answering any general question and asking ONLY for missing workload details if applicable."
}`;
}

async function callOpenAI(systemPrompt, history, message) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-6-luna",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: message },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI API responded with status ${response.status}`);
  }
  const data = await response.json();
  return data.choices?.[0]?.message?.content ?? "{}";
}

async function callAnthropic(systemPrompt, history, message) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-haiku-5-5",
      max_tokens: 1500,
      system: systemPrompt,
      messages: [
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: message },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Anthropic API responded with status ${response.status}`);
  }
  const data = await response.json();
  return data.content?.[0]?.text ?? "{}";
}

async function callGemini(systemPrompt, history, message) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
    process.env.GEMINI_API_KEY,
  )}`;
  const contents = [
    ...history.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    })),
    { role: "user", content: undefined, parts: [{ text: message }] },
  ];

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { responseMimeType: "application/json" },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini API responded with status ${response.status}`);
  }
  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
}

export async function runAiExtraction({
  message,
  currentWorkloads = [],
  history = [],
}) {
  const status = getConfiguredAiStatus();
  if (!status.aiConfigured) {
    return {
      ok: false,
      aiConfigured: false,
      code: "AI_PROVIDER_NOT_CONFIGURED",
      message:
        "No server-side AI provider API key is configured. Add OPENAI_API_KEY, ANTHROPIC_API_KEY, or GEMINI_API_KEY in backend/.env.",
    };
  }

  const systemPrompt = buildSystemPrompt(currentWorkloads);
  const trimmedHistory = Array.isArray(history) ? history.slice(-10) : [];

  let rawText;
  if (status.activeProvider === "openai") {
    rawText = await callOpenAI(systemPrompt, trimmedHistory, message);
  } else if (status.activeProvider === "anthropic") {
    rawText = await callAnthropic(systemPrompt, trimmedHistory, message);
  } else {
    rawText = await callGemini(systemPrompt, trimmedHistory, message);
  }

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);

  const rawList = Array.isArray(parsed.workloads) ? parsed.workloads : [];
  const validated = rawList.map((item, idx) =>
    sanitizeExtractedWorkload(item, `draft-${Date.now()}-${idx + 1}`),
  );

  return {
    ok: true,
    aiConfigured: true,
    provider: status.activeProvider,
    workloads: validated.map((v) => v.workload),
    missingByWorkload: validated.map((v) => v.missingFields),
    warnings: validated.flatMap((v) => v.warnings),
    assistantMessage:
      typeof parsed.assistantMessage === "string" &&
      parsed.assistantMessage.trim()
        ? parsed.assistantMessage.trim()
        : "I've updated your workload draft. Please review any missing fields below.",
  };
}
