import crypto from "node:crypto";
import { getConfiguredAiStatus, runAiExtraction } from "./aiExtractor.mjs";
import { SERVER_MODEL_CATALOG, getModelEntry, getProviderEntry } from "./catalog.mjs";
import {
  analyzeWorkloadsOnServer,
  buildCombinedRecommendedTrioOnServer,
  validateWorkloadArray,
} from "./costEngineServer.mjs";
import { getDb } from "./db.mjs";

const WELCOME_MESSAGE =
  "Hello! Welcome to TokenIQ AI. I'm your conversational cost optimization assistant. Feel free to ask about TokenIQ, LLM models, tokens, or describe your AI workloads in plain English and I'll analyze them and generate your complete report right here.";

function makeId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function createChatbotConversation(userId, title = "New Chat", dbInstance = getDb()) {
  const id = makeId("CONV");
  const now = new Date().toISOString();
  const welcomeId = makeId("MSG");

  dbInstance.exec("BEGIN");
  try {
    dbInstance
      .prepare(
        `INSERT INTO chatbot_conversations (id, user_id, title, drafts_json, report_json, created_at, updated_at)
         VALUES (?, ?, ?, '[]', NULL, ?, ?)`,
      )
      .run(id, userId, title, now, now);

    dbInstance
      .prepare(
        `INSERT INTO chatbot_messages (id, conversation_id, position, role, content, source_mode, quick_replies_json, created_at)
         VALUES (?, ?, 0, 'assistant', ?, 'system', ?, ?)`,
      )
      .run(
        welcomeId,
        id,
        WELCOME_MESSAGE,
        JSON.stringify([
          "Hi! What is TokenIQ?",
          "I am using GPT-6.2 Sol for customer chat with 100K requests/mo, 800 input tokens and 300 output tokens.",
          "Explain LLM cost optimization",
        ]),
        now,
      );
    dbInstance.exec("COMMIT");
  } catch (err) {
    dbInstance.exec("ROLLBACK");
    throw err;
  }

  return getChatbotConversation(id, userId, dbInstance);
}

export function listChatbotConversations(userId, dbInstance = getDb()) {
  return dbInstance
    .prepare(
      `SELECT id, title, created_at, updated_at, (report_json IS NOT NULL) AS has_report
       FROM chatbot_conversations
       WHERE user_id = ?
       ORDER BY updated_at DESC`,
    )
    .all(userId)
    .map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      hasReport: Boolean(r.has_report),
    }));
}

export function getChatbotConversation(conversationId, userId, dbInstance = getDb()) {
  const conv = dbInstance
    .prepare("SELECT * FROM chatbot_conversations WHERE id = ? AND user_id = ?")
    .get(conversationId, userId);
  if (!conv) return null;

  const messages = dbInstance
    .prepare("SELECT * FROM chatbot_messages WHERE conversation_id = ? ORDER BY position ASC")
    .all(conv.id)
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      sourceMode: m.source_mode || "system",
      quickReplies: m.quick_replies_json ? JSON.parse(m.quick_replies_json) : [],
      timestamp: m.created_at,
    }));

  return {
    id: conv.id,
    title: conv.title,
    drafts: JSON.parse(conv.drafts_json || "[]"),
    report: conv.report_json ? JSON.parse(conv.report_json) : null,
    createdAt: conv.created_at,
    updatedAt: conv.updated_at,
    messages,
  };
}

export function clearChatbotConversation(conversationId, userId, dbInstance = getDb()) {
  const conv = dbInstance
    .prepare("SELECT id FROM chatbot_conversations WHERE id = ? AND user_id = ?")
    .get(conversationId, userId);
  if (!conv) return null;

  const now = new Date().toISOString();
  const welcomeId = makeId("MSG");

  dbInstance.exec("BEGIN");
  try {
    dbInstance
      .prepare("DELETE FROM chatbot_messages WHERE conversation_id = ?")
      .run(conv.id);
    dbInstance
      .prepare(
        "UPDATE chatbot_conversations SET title = 'New Chat', drafts_json = '[]', report_json = NULL, updated_at = ? WHERE id = ?",
      )
      .run(now, conv.id);
    dbInstance
      .prepare(
        `INSERT INTO chatbot_messages (id, conversation_id, position, role, content, source_mode, quick_replies_json, created_at)
         VALUES (?, ?, 0, 'assistant', ?, 'system', ?, ?)`,
      )
      .run(
        welcomeId,
        conv.id,
        WELCOME_MESSAGE,
        JSON.stringify([
          "Hi! What is TokenIQ?",
          "I am using GPT-6.2 Sol for customer chat with 100K requests/mo, 800 input tokens and 300 output tokens.",
        ]),
        now,
      );
    dbInstance.exec("COMMIT");
  } catch (err) {
    dbInstance.exec("ROLLBACK");
    throw err;
  }

  return getChatbotConversation(conv.id, userId, dbInstance);
}

export function deleteChatbotConversation(conversationId, userId, dbInstance = getDb()) {
  const res = dbInstance
    .prepare("DELETE FROM chatbot_conversations WHERE id = ? AND user_id = ?")
    .run(conversationId, userId);
  return res.changes > 0;
}

function parseScaledNumber(numText, suffix) {
  const clean = Number(String(numText).replace(/,/g, ""));
  if (!Number.isFinite(clean)) return Number.NaN;
  const s = (suffix || "").toLowerCase();
  if (s === "k") return Math.round(clean * 1000);
  if (s === "m" || s === "million") return Math.round(clean * 1_000_000);
  return Math.round(clean);
}

function extractModelAndProviderFromText(text) {
  const lower = text.toLowerCase();
  for (const p of SERVER_MODEL_CATALOG) {
    for (const m of p.models) {
      const idLower = m.id.toLowerCase();
      const nameLower = m.name.toLowerCase();
      const shortId = idLower.replace(/^openai\//, "");
      if (lower.includes(idLower) || lower.includes(nameLower) || lower.includes(shortId)) {
        return { provider: p.id, model: m.id, mappedNote: null };
      }
    }
  }

  // Handle legacy aliases unambiguously where helpful, with transparent note
  if (/\bgpt[- ]?4o?[- ]?mini\b/i.test(lower)) {
    return {
      provider: "openai",
      model: "gpt-6.2-sol",
      mappedNote: 'Mapped legacy reference "GPT-4o mini" to verified catalog model GPT-6.2 Sol (Mid-tier).',
    };
  }
  if (/\bgpt[- ]?4(?:\.\d+|o| turbo)?\b/i.test(lower)) {
    return {
      provider: "openai",
      model: "gpt-6.3-astra",
      mappedNote: 'Mapped "GPT-4" reference to verified OpenAI Flagship model GPT-6.3 Astra.',
    };
  }
  if (/\b(?:gpt[- ]?6\.3|astra)\b/i.test(lower)) {
    return { provider: "openai", model: "gpt-6.3-astra", mappedNote: null };
  }
  if (/\b(?:gpt[- ]?6\.2|sol)\b/i.test(lower)) {
    return { provider: "openai", model: "gpt-6.2-sol", mappedNote: null };
  }
  if (/\b(?:gpt[- ]?6[- ]?luna|luna)\b/i.test(lower)) {
    return { provider: "openai", model: "gpt-6-luna", mappedNote: null };
  }
  if (/\bclaude.*opus\b/i.test(lower)) {
    return { provider: "anthropic", model: "claude-opus-5-5", mappedNote: null };
  }
  if (/\bclaude.*sonnet\b|\bclaude\s*3\.?5\b/i.test(lower)) {
    return { provider: "anthropic", model: "claude-sonnet-5-5", mappedNote: null };
  }
  if (/\bclaude.*haiku\b/i.test(lower)) {
    return { provider: "anthropic", model: "claude-haiku-5-5", mappedNote: null };
  }
  if (/\bgemini.*(?:pro|carbon|4)\b/i.test(lower)) {
    return { provider: "gemini", model: "gemini-4-carbon", mappedNote: null };
  }
  if (/\bgemini.*flash[- ]?lite\b/i.test(lower)) {
    return { provider: "gemini", model: "gemini-3.5-flash-lite", mappedNote: null };
  }
  if (/\bgemini\b/i.test(lower)) {
    return { provider: "gemini", model: "gemini-3.8-flash", mappedNote: null };
  }
  if (/\bmistral\s*large\b/i.test(lower)) {
    return { provider: "mistral", model: "mistral-large-4", mappedNote: null };
  }
  if (/\bmistral\s*small\b/i.test(lower)) {
    return { provider: "mistral", model: "mistral-small-4", mappedNote: null };
  }
  if (/\bministral\b/i.test(lower)) {
    return { provider: "mistral", model: "ministral-3-3b-25-12", mappedNote: null };
  }
  if (/\bdeepseek.*(?:pro|r1)\b/i.test(lower)) {
    return { provider: "deepseek", model: "deepseek-v4-pro", mappedNote: null };
  }
  if (/\bdeepseek\b/i.test(lower)) {
    return { provider: "deepseek", model: "deepseek-flash", mappedNote: null };
  }
  if (/\b(?:gpt[- ]?oss[- ]?120b|oss\s*120b)\b/i.test(lower)) {
    return { provider: "groq", model: "openai/gpt-oss-120b", mappedNote: null };
  }
  if (/\b(?:gpt[- ]?oss[- ]?20b|oss\s*20b)\b/i.test(lower)) {
    return { provider: "groq", model: "openai/gpt-oss-20b", mappedNote: null };
  }

  let provider = null;
  if (/\bopenai\b/i.test(lower)) provider = "openai";
  else if (/\banthropic|claude\b/i.test(lower)) provider = "anthropic";
  else if (/\bgemini|google\b/i.test(lower)) provider = "gemini";
  else if (/\bmistral\b/i.test(lower)) provider = "mistral";
  else if (/\bdeepseek\b/i.test(lower)) provider = "deepseek";
  else if (/\bgroq\b/i.test(lower)) provider = "groq";

  return { provider, model: null, mappedNote: null };
}

function extractWorkloadFieldsFromMessage(text, currentDrafts) {
  const lower = text.toLowerCase();
  const base =
    currentDrafts.length > 0
      ? { ...currentDrafts[currentDrafts.length - 1] }
      : {
          id: makeId("wl"),
          provider: null,
          model: null,
          requestsPerMonth: null,
          averageInputTokens: null,
          averageOutputTokens: null,
          taskType: null,
          qualityRequirement: null,
          repeatedPrefixPercentage: 0,
          batchPercentage: 0,
        };

  const notes = [];
  const { provider, model, mappedNote } = extractModelAndProviderFromText(text);
  if (provider) base.provider = provider;
  if (model) base.model = model;
  if (mappedNote) notes.push(mappedNote);

  // Task type
  if (/\bsummar[isz]|digest\b/i.test(lower)) base.taskType = "summarisation";
  else if (/\btranslat|locali[sz]|multilingual\b/i.test(lower))
    base.taskType = "translation";
  else if (/\bcode|coding|refactor|debug|programming\b/i.test(lower))
    base.taskType = "code-generation";
  else if (/\brag|retrieval|q&a|knowledge base|docs\b/i.test(lower))
    base.taskType = "rag";
  else if (/\bdata\s*extract|extract(?:ion)?|structured\s*output|json\s*pars\b/i.test(lower))
    base.taskType = "data-extraction";
  else if (/\bclassif|tagging|ner|moderation\b/i.test(lower))
    base.taskType = "classification";
  else if (/\bagent|multi-?step|tool\b/i.test(lower)) base.taskType = "agentic";
  else if (/\bchat|support|assistant|bot|conversational\b/i.test(lower))
    base.taskType = "chat";

  // Quality requirement
  if (/\bfrontier|highest quality|best possible|must stay frontier\b/i.test(lower))
    base.qualityRequirement = "frontier";
  else if (/\bcheapest|lowest cost|budget|minimum cost\b/i.test(lower))
    base.qualityRequirement = "cheapest";
  else if (/\bgood enough|balanced|mid[- ]?tier\b/i.test(lower))
    base.qualityRequirement = "good-enough";

  // Requests per month
  const reqMatch = text.match(
    /(\d[\d,]*(?:\.\d+)?)\s*(k|m|million)?\s*(?:monthly\s*)?(?:requests?|reqs?|calls?|queries?)(?:\s*(?:\/|\s*per)\s*(?:mo|month))?/i,
  );
  if (reqMatch) {
    const val = parseScaledNumber(reqMatch[1], reqMatch[2]);
    if (val >= 1) base.requestsPerMonth = val;
  }

  // Input / Output tokens (handle both per-request tokens AND monthly totals like "700K input tokens and 300K output tokens")
  const inMatch =
    text.match(
      /(\d[\d,]*(?:\.\d+)?)\s*(k|m|million)?\s*(?:average\s*)?(?:monthly\s*)?input\s*tokens?/i,
    ) ||
    text.match(/input\s*tokens?\s*(?:are|is|:|=)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|million)?/i);

  const outMatch =
    text.match(
      /(\d[\d,]*(?:\.\d+)?)\s*(k|m|million)?\s*(?:average\s*)?(?:monthly\s*)?output\s*tokens?/i,
    ) ||
    text.match(/output\s*tokens?\s*(?:are|is|:|=)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|million)?/i);

  const rawIn = inMatch ? parseScaledNumber(inMatch[1], inMatch[2]) : null;
  const rawOut = outMatch ? parseScaledNumber(outMatch[1], outMatch[2]) : null;

  if (reqMatch && base.requestsPerMonth) {
    if (rawIn !== null && Number.isFinite(rawIn)) base.averageInputTokens = rawIn;
    if (rawOut !== null && Number.isFinite(rawOut)) base.averageOutputTokens = rawOut;
  } else if (rawIn !== null || rawOut !== null) {
    // If user states monthly volumes (e.g., 700K input tokens & 300K output tokens) without requests/month,
    // represent monthly volume cleanly so total tokens = requestsPerMonth * avgTokens equals exact monthly totals
    const looksMonthlyAggregate =
      (rawIn !== null && rawIn >= 20_000) ||
      (rawOut !== null && rawOut >= 20_000) ||
      /\bmonthly\b/i.test(lower);

    if (looksMonthlyAggregate) {
      const syntheticReqs = 1000;
      base.requestsPerMonth = syntheticReqs;
      if (rawIn !== null) base.averageInputTokens = Math.max(1, Math.round(rawIn / syntheticReqs));
      if (rawOut !== null) base.averageOutputTokens = Math.max(0, Math.round(rawOut / syntheticReqs));
      notes.push("Treated token figures as monthly totals (using 1,000 requests/mo baseline equivalent).");
    } else {
      if (rawIn !== null) base.averageInputTokens = rawIn;
      if (rawOut !== null) base.averageOutputTokens = rawOut;
    }
  }

  // Optional prefix caching & batch %
  const prefixMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:repeated|prefix|cach)/i);
  if (prefixMatch) {
    base.repeatedPrefixPercentage = Math.min(100, Math.max(0, Number(prefixMatch[1])));
  }
  const batchMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:batch|async|24h)/i);
  if (batchMatch) {
    base.batchPercentage = Math.min(100, Math.max(0, Number(batchMatch[1])));
  }

  const changedSignal = Boolean(
    provider || model || reqMatch || inMatch || outMatch || base.taskType,
  );

  return { draft: base, changedSignal, notes };
}

function buildCanonicalReportFromWorkloads(workloads) {
  const analysis = analyzeWorkloadsOnServer(workloads);
  const recommendedTrio = buildCombinedRecommendedTrioOnServer(workloads);
  return {
    reportId: `CHAT-RPT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    generatedAt: new Date().toISOString(),
    workloads,
    analysis,
    recommendedTrio,
  };
}

export function generateReportForChatbotConversation(
  { conversationId, userId, draftsOverride },
  dbInstance = getDb(),
) {
  const conv = getChatbotConversation(conversationId, userId, dbInstance);
  if (!conv) {
    return { ok: false, statusCode: 404, message: "Conversation not found." };
  }

  const rawDrafts = Array.isArray(draftsOverride) && draftsOverride.length > 0
    ? draftsOverride
    : conv.drafts;

  if (!Array.isArray(rawDrafts) || rawDrafts.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      message: "Please provide at least one workload before generating a report.",
    };
  }

  const validation = validateWorkloadArray(
    rawDrafts.map((d, i) => ({
      ...d,
      id: d.id || `chat-wl-${i + 1}`,
      taskType: d.taskType || "chat",
      qualityRequirement: d.qualityRequirement || "good-enough",
      repeatedPrefixPercentage: d.repeatedPrefixPercentage ?? 0,
      batchPercentage: d.batchPercentage ?? 0,
      source: "conversational",
    })),
  );

  if (!validation.valid) {
    return { ok: false, statusCode: 400, message: validation.error };
  }

  const report = buildCanonicalReportFromWorkloads(validation.workloads);
  const now = new Date().toISOString();
  const botMsgId = makeId("MSG");

  dbInstance.exec("BEGIN");
  try {
    dbInstance
      .prepare(
        `UPDATE chatbot_conversations SET drafts_json = ?, report_json = ?, updated_at = ? WHERE id = ?`,
      )
      .run(JSON.stringify(validation.workloads), JSON.stringify(report), now, conv.id);

    dbInstance
      .prepare(
        `INSERT INTO chatbot_messages (id, conversation_id, position, role, content, source_mode, quick_replies_json, created_at)
         VALUES (?, ?, ?, 'assistant', ?, 'system', '[]', ?)`,
      )
      .run(
        botMsgId,
        conv.id,
        conv.messages.length,
        `Generated your complete TokenIQ Cost Optimization Report for ${validation.workloads.length} ${
          validation.workloads.length === 1 ? "workload" : "workloads"
        } below.`,
        now,
      );
    dbInstance.exec("COMMIT");
  } catch (err) {
    dbInstance.exec("ROLLBACK");
    throw err;
  }

  return {
    ok: true,
    conversation: getChatbotConversation(conv.id, userId, dbInstance),
  };
}

function getMissingEssence(draft) {
  const missing = [];
  if (!draft.provider) missing.push("AI provider");
  if (!draft.model) missing.push("model");
  if (!draft.requestsPerMonth || draft.requestsPerMonth < 1) {
    missing.push("monthly request volume");
  }
  if (draft.averageInputTokens === null || draft.averageInputTokens === undefined) {
    missing.push("average input token usage");
  }
  if (draft.averageOutputTokens === null || draft.averageOutputTokens === undefined) {
    missing.push("average output token usage");
  }
  return missing;
}

function wantsReportGeneration(text) {
  const lower = text.toLowerCase().trim();
  return (
    /\b(?:generate|create|build|show|run)\b.*\breport\b/i.test(lower) ||
    /^(?:yes|yeah|yep|sure|please|go ahead|analyze it|generate it|do it)\b/i.test(lower)
  );
}

function handleNaturalQuestion(text) {
  const lower = text.toLowerCase().trim();
  if (/^(?:hi+|hello+|hey+|good\s+(?:morning|afternoon|evening)|howdy)(?:[!.,?\s]*)$/i.test(lower)) {
    return "Hello! Welcome to TokenIQ. I can answer questions about LLM pricing and optimization, or analyze your AI workloads and generate a cost optimization report right here. How can I help you today?";
  }
  if (/^how\s+are\s+you\??[!.\s]*$/i.test(lower)) {
    return "I'm doing great and ready to help optimize your AI costs! Tell me what models and token volumes you're running, or ask me anything about TokenIQ.";
  }
  if (/\bwhat\s+is\s+tokeniq\b|\btell\s+me\s+about\s+tokeniq\b/i.test(lower)) {
    return "TokenIQ is an AI cost optimization platform that analyzes your LLM workloads across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Groq. It evaluates model right-sizing, prompt caching, 24-hour batch processing, and smart routing to calculate verified monthly and annual savings.";
  }
  if (/\bexplain\s+llm\s+cost\s+optimization\b|\bhow\s+(?:does|do)\s+(?:cost\s+optimization|tokeniq)\s+work\b/i.test(lower)) {
    return "LLM cost optimization reduces monthly AI API spend without sacrificing required quality by combining four non-overlapping levers: (1) Model Right-Sizing / Downgrade for simpler tasks, (2) Prompt Caching on repeated system or RAG prefixes, (3) 24-hour Async Batch APIs (typically 50% off), and (4) Smart Routing to send easy real-time requests to smaller verified models.";
  }
  if (/\bi\s+want\s+to\s+analyze\s+my\s+workload\b|\banalyze\s+my\s+workload\b/i.test(lower)) {
    return "I'd be happy to analyze your workload! Which AI provider and model are you currently using (for example, GPT-6.3 Astra / GPT-4, Claude Sonnet 5.5, or Gemini 3.8 Flash), and what are your monthly request and token volumes?";
  }
  if (/\bprompt\s+cach/i.test(lower)) {
    return "Prompt caching lets LLM providers reuse identical leading tokens (system prompts, schemas, or static RAG context) across requests at 50%–95% discounted read rates.";
  }
  return null;
}

export async function processChatbotMessage(
  { conversationId, userId, message },
  dbInstance = getDb(),
) {
  const conv = getChatbotConversation(conversationId, userId, dbInstance);
  if (!conv) {
    return { ok: false, statusCode: 404, message: "Conversation not found." };
  }

  const trimmed = typeof message === "string" ? message.trim() : "";
  if (!trimmed) {
    return { ok: false, statusCode: 400, message: "Message cannot be empty." };
  }

  const userMsgId = makeId("MSG");
  const now = new Date().toISOString();
  const nextPosition = conv.messages.length;
  const nextTitle =
    conv.title === "New Chat"
      ? trimmed.length > 36
        ? `${trimmed.slice(0, 36)}…`
        : trimmed
      : conv.title;

  dbInstance
    .prepare(
      `INSERT INTO chatbot_messages (id, conversation_id, position, role, content, source_mode, quick_replies_json, created_at)
       VALUES (?, ?, ?, 'user', ?, 'user', '[]', ?)`,
    )
    .run(userMsgId, conv.id, nextPosition, trimmed, now);

  let nextDrafts = Array.isArray(conv.drafts) ? [...conv.drafts] : [];
  let generatedReport = conv.report;
  let assistantContent = "";
  let sourceMode = "server-nlp";
  let quickReplies = [];

  const aiStatus = getConfiguredAiStatus();

  // Check if user wants report generated immediately from collected drafts
  const userRequestedReport = wantsReportGeneration(trimmed);

  // Try live AI extraction first when server LLM key is configured AND message isn't purely "yes, generate my report"
  if (aiStatus.aiConfigured && !userRequestedReport) {
    try {
      const aiRes = await runAiExtraction({
        message: trimmed,
        currentWorkloads: nextDrafts,
        history: conv.messages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      });
      if (aiRes.ok) {
        sourceMode = "live-ai";
        if (Array.isArray(aiRes.workloads) && aiRes.workloads.length > 0) {
          nextDrafts = aiRes.workloads;
        }
        assistantContent = aiRes.assistantMessage;
      }
    } catch {
      // Fall back gracefully to server NLP parser
    }
  }

  if (!assistantContent) {
    const conversationalReply = handleNaturalQuestion(trimmed);
    const extracted = extractWorkloadFieldsFromMessage(trimmed, nextDrafts);
    const notes = extracted.notes;

    if (extracted.changedSignal) {
      if (nextDrafts.length === 0) {
        nextDrafts = [extracted.draft];
      } else {
        nextDrafts[nextDrafts.length - 1] = extracted.draft;
      }
    }

    if (userRequestedReport && nextDrafts.length > 0) {
      // Apply sensible confirmed defaults ONLY for optional/unspecified metadata if tokens & model exist
      const completedDrafts = nextDrafts.map((d, i) => ({
        id: d.id || `chat-wl-${i + 1}`,
        name: d.name || undefined,
        provider: d.provider || "openai",
        model: d.model || (getProviderEntry(d.provider || "openai")?.models[0]?.id ?? "gpt-6.2-sol"),
        requestsPerMonth: d.requestsPerMonth || 1000,
        averageInputTokens: d.averageInputTokens ?? 800,
        averageOutputTokens: d.averageOutputTokens ?? 300,
        taskType: d.taskType || "chat",
        qualityRequirement: d.qualityRequirement || "good-enough",
        repeatedPrefixPercentage: d.repeatedPrefixPercentage ?? 0,
        batchPercentage: d.batchPercentage ?? 0,
        source: "conversational",
      }));

      const missingCheck = getMissingEssence(nextDrafts[nextDrafts.length - 1]);
      if (missingCheck.length > 0) {
        assistantContent = `Before I generate your report, I still need your ${missingCheck.join(
          " and ",
        )} so the cost calculations stay accurate.`;
      } else {
        const validation = validateWorkloadArray(completedDrafts);
        if (!validation.valid) {
          assistantContent = `I need a valid workload configuration before generating the report: ${validation.error}`;
        } else {
          nextDrafts = validation.workloads;
          generatedReport = buildCanonicalReportFromWorkloads(validation.workloads);
          assistantContent = `I've analyzed your ${validation.workloads.length} ${
            validation.workloads.length === 1 ? "workload" : "workloads"
          } using the TokenIQ cost engine and generated your complete report below. You can click **Save Report** to download a PDF or **Share Report** to email it.`;
        }
      }
    } else if (conversationalReply && !extracted.changedSignal) {
      assistantContent = conversationalReply;
      quickReplies = [
        "I am using GPT-4 for my application",
        "I use Anthropic Claude Sonnet 5.5 for summarization with 50K requests/mo",
      ];
    } else {

      if (nextDrafts.length === 0) {
        assistantContent =
          "I didn't catch specific model or token usage details yet. Tell me which AI provider/model you use (for example GPT-6.3 Astra, GPT-4, Claude Sonnet 5.5, or Gemini 3.8 Flash) and your monthly request or token counts, or ask me any question about LLM costs!";
        quickReplies = [
          "What is TokenIQ?",
          "I am using GPT-4 for my application",
        ];
      } else {
        const latest = nextDrafts[nextDrafts.length - 1];
        const missing = getMissingEssence(latest);
        const providerObj = latest.provider ? getProviderEntry(latest.provider) : null;
        const modelObj =
          latest.provider && latest.model
            ? getModelEntry(latest.provider, latest.model)
            : null;
        const noteText = notes.length > 0 ? ` (${notes.join(" ")})` : "";

        if (missing.includes("model") && providerObj) {
          assistantContent = `Great! You're using ${providerObj.name}. Which model tier or model ID do you run (${providerObj.models
            .map((m) => m.name)
            .join(", ")})?`;
          quickReplies = providerObj.models.map((m) => m.name);
        } else if (
          missing.includes("average input token usage") ||
          missing.includes("average output token usage") ||
          missing.includes("monthly request volume")
        ) {
          assistantContent = `Got it — ${
            modelObj ? `${providerObj?.name} ${modelObj.name}` : "your AI model"
          }${noteText}. Can you share your monthly input and output token usage (and optional request count, task type, or quality requirement)?`;
          quickReplies = [
            "My input tokens are 700K and output tokens are 300K",
            "100,000 requests/mo with 800 input tokens and 300 output tokens",
          ];
        } else {
          assistantContent = `Understood!${noteText} I have your workload details (${
            providerObj?.name ?? latest.provider
          } · ${modelObj?.name ?? latest.model}, ${(
            latest.requestsPerMonth * latest.averageInputTokens
          ).toLocaleString()} monthly input tokens, ${(
            latest.requestsPerMonth * latest.averageOutputTokens
          ).toLocaleString()} monthly output tokens). Would you like me to analyze your workload and generate a cost optimization report right here?`;
          quickReplies = ["Yes, generate my report"];
        }
      }
    }
  }

  const botMsgId = makeId("MSG");
  const botTime = new Date().toISOString();

  dbInstance.exec("BEGIN");
  try {
    dbInstance
      .prepare(
        `INSERT INTO chatbot_messages (id, conversation_id, position, role, content, source_mode, quick_replies_json, created_at)
         VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?)`,
      )
      .run(
        botMsgId,
        conv.id,
        nextPosition + 1,
        assistantContent,
        sourceMode,
        JSON.stringify(quickReplies),
        botTime,
      );

    dbInstance
      .prepare(
        `UPDATE chatbot_conversations
         SET title = ?, drafts_json = ?, report_json = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        nextTitle,
        JSON.stringify(nextDrafts),
        generatedReport ? JSON.stringify(generatedReport) : null,
        botTime,
        conv.id,
      );
    dbInstance.exec("COMMIT");
  } catch (err) {
    dbInstance.exec("ROLLBACK");
    throw err;
  }

  return {
    ok: true,
    conversation: getChatbotConversation(conv.id, userId, dbInstance),
  };
}
