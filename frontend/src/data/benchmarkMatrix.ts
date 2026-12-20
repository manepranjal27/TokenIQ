import type {
  ModelTier,
  QualityRequirement,
  TaskType,
} from "../types/workload";

export type TaskCapabilityTier = ModelTier | "unverified";

export interface ModelTaskEvidence {
  tier: TaskCapabilityTier;
  evidenceSummary: string;
  evidenceUrl: string;
  tradeOffs: string;
}

const AA_LEADERBOARD_URL = "https://artificialanalysis.ai/leaderboards/models";
const OPENAI_DOCS_URL = "https://platform.openai.com/docs/models";
const ANTHROPIC_DOCS_URL = "https://docs.anthropic.com/en/docs/about-claude/models";
const GEMINI_DOCS_URL = "https://ai.google.dev/gemini-api/docs/models";
const MISTRAL_DOCS_URL = "https://docs.mistral.ai/getting-started/models/models_overview/";
const DEEPSEEK_DOCS_URL = "https://api-docs.deepseek.com/quick_start/pricing";
const GROQ_DOCS_URL = "https://console.groq.com/docs/models";

/**
 * Task-specific quality-tier placement grounded in public benchmarks
 * (Artificial Analysis Intelligence Index, Terminal-Bench, LiveCodeBench)
 * and official provider model documentation.
 * Models lacking verified task evidence are marked `"unverified"` rather than
 * assumed suitable.
 */
export const BENCHMARK_TASK_MATRIX: Record<
  string,
  Partial<Record<TaskType, ModelTaskEvidence>>
> = {
  // OpenAI GPT-6 family
  "gpt-6.3-astra": {
    chat: {
      tier: "flagship",
      evidenceSummary:
        "Top-tier Artificial Analysis Intelligence Index placement and persistent multi-step reasoning.",
      evidenceUrl: AA_LEADERBOARD_URL,
      tradeOffs: "Highest OpenAI token cost ($8.00/$40.00 per 1M tokens).",
    },
    classification: {
      tier: "flagship",
      evidenceSummary: "Frontier structured extraction and complex taxonomy accuracy.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Over-provisioned for simple deterministic classification.",
    },
    summarisation: {
      tier: "flagship",
      evidenceSummary: "High faithfulness on long-context synthesis.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Higher latency and 5x output multiplier.",
    },
    "code-generation": {
      tier: "flagship",
      evidenceSummary: "Top-tier Artificial Analysis coding and Terminal-Bench agentic performance.",
      evidenceUrl: AA_LEADERBOARD_URL,
      tradeOffs: "Premium cost at scale unless cached or batched.",
    },
    rag: {
      tier: "flagship",
      evidenceSummary: "Strong multi-document grounding across large context windows.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Expensive for high-QPS retrieval QA.",
    },
    agentic: {
      tier: "flagship",
      evidenceSummary: "Supports persistent reasoning and multi-hour autonomous tool execution.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Highest output spend on long agent traces.",
    },
    "data-extraction": {
      tier: "flagship",
      evidenceSummary: "Strict JSON Schema Structured Outputs for complex nested extraction.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "High per-token price for routine flat schemas.",
    },
    translation: {
      tier: "flagship",
      evidenceSummary: "Nuanced technical and domain-specific multilingual translation.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Higher cost than multilingual MoE flagships like Mistral Large 4.",
    },
  },
  "gpt-6.2-sol": {
    chat: {
      tier: "mid-tier",
      evidenceSummary: "OpenAI production workhorse model for everyday conversational workflows.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "75% cheaper than GPT-6.3 Astra; slightly lower peak depth on hardest reasoning.",
    },
    classification: {
      tier: "mid-tier",
      evidenceSummary: "High schema adherence for structured JSON extraction.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Costs more than lightweight tiers for simple binary labels.",
    },
    summarisation: {
      tier: "mid-tier",
      evidenceSummary: "Balanced quality and speed for business document synthesis.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "4x lower cost than flagship Astra.",
    },
    "code-generation": {
      tier: "mid-tier",
      evidenceSummary: "Designed by OpenAI for PR reviews, refactoring, and daily coding.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "May need flagship escalation on complex multi-file architecture.",
    },
    rag: {
      tier: "mid-tier",
      evidenceSummary: "Strong instruction-following for cited RAG answers.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Balanced latency vs. cost.",
    },
    agentic: {
      tier: "mid-tier",
      evidenceSummary: "Capable multi-step tool caller for scoped workflows.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Less resilient than flagship on ultra-long autonomous loops.",
    },
    "data-extraction": {
      tier: "mid-tier",
      evidenceSummary: "Reliable Structured Outputs & JSON schema extraction at 75% lower cost than flagship.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Higher token cost than lightweight extractors on high volume.",
    },
    translation: {
      tier: "mid-tier",
      evidenceSummary: "Accurate business & product localization across major languages.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Higher per-token spend than Gemini 3.8 Flash or Mistral Small 4.",
    },
  },
  "gpt-6-luna": {
    chat: {
      tier: "lightweight",
      evidenceSummary: "OpenAI budget model built for high-volume support chat and routing.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Lowest cost ($0.10/$0.50); narrower reasoning depth on edge cases.",
    },
    classification: {
      tier: "lightweight",
      evidenceSummary: "Explicitly positioned by OpenAI for classification, routing, and extraction.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Requires strict schema validation on complex nested outputs.",
    },
    summarisation: {
      tier: "lightweight",
      evidenceSummary: "Fast concise summarization for high-throughput pipelines.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "May miss subtle nuance in dense technical docs.",
    },
    "code-generation": {
      tier: "lightweight",
      evidenceSummary: "Suitable for short snippets and boilerplate generation.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Not recommended for complex multi-file engineering.",
    },
    rag: {
      tier: "lightweight",
      evidenceSummary: "Fast grounded lookup over concise retrieved chunks.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Lower multi-hop synthesis capability than mid-tier/frontier.",
    },
    agentic: {
      tier: "unverified",
      evidenceSummary: "Insufficient public benchmark evidence for reliable long-horizon agentic execution.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Excluded from agentic downgrade recommendations.",
    },
    "data-extraction": {
      tier: "lightweight",
      evidenceSummary: "Supports Structured Outputs for flat field/entity extraction at $0.10/$0.50.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Requires strict schema validation on deeply nested documents.",
    },
    translation: {
      tier: "unverified",
      evidenceSummary: "Insufficient verified benchmark evidence for high-accuracy multilingual nuance.",
      evidenceUrl: OPENAI_DOCS_URL,
      tradeOffs: "Excluded from translation recommendations where nuanced localization is required.",
    },
  },

  // Anthropic Claude 5.5 family
  "claude-opus-5-5": {
    chat: {
      tier: "flagship",
      evidenceSummary: "Frontier conversational reasoning with adaptive thinking.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Higher latency and $4.00/$20.00 token pricing.",
    },
    classification: {
      tier: "flagship",
      evidenceSummary: "High-precision edge-case classification.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Over-provisioned for routine tagging.",
    },
    summarisation: {
      tier: "flagship",
      evidenceSummary: "Deep synthesis across 1M context window.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Adaptive thinking tokens bill at output rate.",
    },
    "code-generation": {
      tier: "flagship",
      evidenceSummary: "Built for long-running agentic coding and large-scale refactoring.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "2x price of Sonnet 5.5.",
    },
    rag: {
      tier: "flagship",
      evidenceSummary: "High-accuracy citation and synthesis over complex documents.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Expensive for simple fact lookup.",
    },
    agentic: {
      tier: "flagship",
      evidenceSummary: "Top Artificial Analysis & Anthropic flagship for multi-hour agentic workflows.",
      evidenceUrl: AA_LEADERBOARD_URL,
      tradeOffs: "Adaptive thinking always on; monitor output token volume.",
    },
    "data-extraction": {
      tier: "flagship",
      evidenceSummary: "Frontier tool-use & strict structured extraction over complex 1M-token files.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "5x output token pricing; better reserved for complex ambiguity.",
    },
    translation: {
      tier: "flagship",
      evidenceSummary: "High stylistic fidelity for literary, legal, and localized enterprise translation.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Higher output cost than Mistral Large 4 or DeepSeek.",
    },
  },
  "claude-sonnet-5-5": {
    chat: {
      tier: "mid-tier",
      evidenceSummary: "Balanced speed and intelligence across 1M context.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "50% cheaper than Opus 5.5.",
    },
    classification: {
      tier: "mid-tier",
      evidenceSummary: "Reliable structured extraction and policy evaluation.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Higher cost than Haiku 5.5 for high-volume classification.",
    },
    summarisation: {
      tier: "mid-tier",
      evidenceSummary: "Strong long-document synthesis with 90% cache read savings.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Moderate cost compared to Flash/Lite alternatives.",
    },
    "code-generation": {
      tier: "mid-tier",
      evidenceSummary: "Strong Terminal-Bench 4.0 coding gains, 30%+ faster than Sonnet 5.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Slightly less autonomous depth than Opus 5.5 on massive refactors.",
    },
    rag: {
      tier: "mid-tier",
      evidenceSummary: "High-faithfulness enterprise RAG grounding.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Higher per-token cost than Gemini Flash or DeepSeek.",
    },
    agentic: {
      tier: "mid-tier",
      evidenceSummary: "Explicitly tuned by Anthropic for agentic tool use.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Best mid-tier agentic option.",
    },
    "data-extraction": {
      tier: "mid-tier",
      evidenceSummary: "Strong tool-schema JSON adherence across complex semi-structured inputs.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Higher price than Gemini 3.8 Flash or DeepSeek V4.1 Flash.",
    },
    translation: {
      tier: "mid-tier",
      evidenceSummary: "Natural multilingual phrasing across long-form documents.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Moderate cost tier.",
    },
  },
  "claude-haiku-5-5": {
    chat: {
      tier: "lightweight",
      evidenceSummary: "Anthropic's fastest model for high-volume latency-sensitive chat.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Tiered rate increases above 100K prompt tokens.",
    },
    classification: {
      tier: "lightweight",
      evidenceSummary: "Positioned by Anthropic for classification, routing, and extraction.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Verify complex edge cases.",
    },
    summarisation: {
      tier: "lightweight",
      evidenceSummary: "Recommended by Anthropic for fast summarization at $0.10/$0.50.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Less thorough on multi-doc synthesis.",
    },
    "code-generation": {
      tier: "lightweight",
      evidenceSummary: "Fast helper for inline completions and small scripts.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Not suitable for complex system-level engineering.",
    },
    rag: {
      tier: "lightweight",
      evidenceSummary: "Efficient Q&A over well-scoped retrieved context.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Watch >100K token price step-up.",
    },
    agentic: {
      tier: "lightweight",
      evidenceSummary: "Positioned for fast sub-agent tasks inside orchestrated pipelines.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Best used as sub-agent rather than primary planner.",
    },
    "data-extraction": {
      tier: "lightweight",
      evidenceSummary: "Fast schema-constrained extraction for <=100K prompts at $0.10/$0.50.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Tiered price increase above 100K prompt tokens.",
    },
    translation: {
      tier: "lightweight",
      evidenceSummary: "Low-cost translation for short customer support and UI strings.",
      evidenceUrl: ANTHROPIC_DOCS_URL,
      tradeOffs: "Less idiomatic precision than flagship/mid-tier translators.",
    },
  },

  // Google Gemini family
  "gemini-4-carbon": {
    chat: {
      tier: "flagship",
      evidenceSummary: "Google's top reasoning flagship in Artificial Analysis Intelligence Index.",
      evidenceUrl: AA_LEADERBOARD_URL,
      tradeOffs: "Premium $4.00/$20.00 pricing; implicit caching only (>=4,096 tokens).",
    },
    classification: {
      tier: "flagship",
      evidenceSummary: "Frontier-grade accuracy for complex compliance classification.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Overkill for simple categorization.",
    },
    summarisation: {
      tier: "flagship",
      evidenceSummary: "1M context window for deep multi-document synthesis.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Thinking tokens count as output tokens.",
    },
    "code-generation": {
      tier: "flagship",
      evidenceSummary: "Top-tier reasoning and repository-scale code generation.",
      evidenceUrl: AA_LEADERBOARD_URL,
      tradeOffs: "Higher latency than Flash models.",
    },
    rag: {
      tier: "flagship",
      evidenceSummary: "95% implicit cache read discount on large repeated knowledge bases.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Premium output rate.",
    },
    agentic: {
      tier: "flagship",
      evidenceSummary: "Frontier reasoning model for complex multi-step tool planning.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Thinking token overhead on long loops.",
    },
    "data-extraction": {
      tier: "flagship",
      evidenceSummary: "1M context schema-controlled extraction from long PDFs & logs.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Thinking tokens count toward output rate.",
    },
    translation: {
      tier: "flagship",
      evidenceSummary: "Broad 100+ language coverage with frontier contextual preservation.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "$20/1M output spend on long translated outputs.",
    },
  },
  "gemini-3.8-flash": {
    chat: {
      tier: "mid-tier",
      evidenceSummary: "High-speed mid-tier conversational model with implicit/explicit caching.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Introductory rate ($0.75/$3.75) ends Dec 31, 2026 ($1.50/$7.50 Jan 1, 2027).",
    },
    classification: {
      tier: "mid-tier",
      evidenceSummary: "Fast high-accuracy extraction and classification.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "More expensive than Flash-Lite for simple labels.",
    },
    summarisation: {
      tier: "mid-tier",
      evidenceSummary: "Strong long-context summarization with 90% cache discount.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Schedule price review before Jan 2027 rate update.",
    },
    "code-generation": {
      tier: "mid-tier",
      evidenceSummary: "Solid everyday coding and explanation performance.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Not as strong as frontier models on deep architecture refactors.",
    },
    rag: {
      tier: "mid-tier",
      evidenceSummary: "Balanced RAG throughput with native context caching.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Explicit cache storage incurs hourly fees.",
    },
    agentic: {
      tier: "mid-tier",
      evidenceSummary: "Fast tool-use execution for moderate agent chains.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Less deep planning than Gemini 4 Carbon.",
    },
    "data-extraction": {
      tier: "mid-tier",
      evidenceSummary: "Native JSON responseSchema extraction across 1M context at $0.75/$3.75.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Schedule rate check prior to Jan 2027 pricing tier.",
    },
    translation: {
      tier: "mid-tier",
      evidenceSummary: "Strong global language fluency with implicit prefix caching & Batch API.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Balanced quality vs. output price.",
    },
  },
  "gemini-3.5-flash-lite": {
    chat: {
      tier: "lightweight",
      evidenceSummary: "Cost-optimized lightweight Gemini tier for high-volume chat.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Lower complex reasoning ceiling.",
    },
    classification: {
      tier: "lightweight",
      evidenceSummary: "Fast low-cost classification and entity extraction.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Requires clear few-shot examples for tricky schemas.",
    },
    summarisation: {
      tier: "lightweight",
      evidenceSummary: "Efficient digest generation at $0.30/$2.50 per 1M.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Higher output cost ($2.50) than GPT-6 Luna or Haiku 5.5 ($0.50).",
    },
    "code-generation": {
      tier: "unverified",
      evidenceSummary: "Insufficient public benchmark evidence for general production code generation.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Excluded from code-generation recommendations.",
    },
    rag: {
      tier: "lightweight",
      evidenceSummary: "Fast Q&A retrieval over short/medium contexts.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Less nuanced on conflicting sources.",
    },
    agentic: {
      tier: "unverified",
      evidenceSummary: "Not benchmarked for multi-step autonomous agentic workflows.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Excluded from agentic recommendations.",
    },
    "data-extraction": {
      tier: "lightweight",
      evidenceSummary: "Fast JSON entity extraction for short/medium documents.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "Higher output cost ($2.50) than GPT-6 Luna or Haiku 5.5.",
    },
    translation: {
      tier: "lightweight",
      evidenceSummary: "Cost-effective multilingual translation for routine localization.",
      evidenceUrl: GEMINI_DOCS_URL,
      tradeOffs: "May need mid-tier/flagship for technical jargon.",
    },
  },

  // Mistral family
  "mistral-large-4": {
    chat: {
      tier: "flagship",
      evidenceSummary: "Mistral flagship MoE (1M context) competitive on Artificial Analysis cost-to-intelligence.",
      evidenceUrl: AA_LEADERBOARD_URL,
      tradeOffs: "Extremely cost-competitive flagship ($0.70/$2.10), slightly below closed max-reasoning leaders on hardest benchmarks.",
    },
    classification: {
      tier: "flagship",
      evidenceSummary: "High-accuracy multilingual extraction and classification.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Low flagship price makes it practical even for complex extraction.",
    },
    summarisation: {
      tier: "flagship",
      evidenceSummary: "1M context window with 90% prompt caching discount.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "EU/US regional residency adds +10% surcharge.",
    },
    "code-generation": {
      tier: "flagship",
      evidenceSummary: "Strong Artificial Analysis coding & Terminal-Bench agentic scores.",
      evidenceUrl: AA_LEADERBOARD_URL,
      tradeOffs: "Strong cost-to-performance ratio for coding.",
    },
    rag: {
      tier: "flagship",
      evidenceSummary: "1M context + $0.07 cached input rate for large enterprise RAG.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Very low baseline cost.",
    },
    agentic: {
      tier: "flagship",
      evidenceSummary: "Designed by Mistral for agentic coding and multi-step reasoning.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Verify tool-calling reliability on specialized domains.",
    },
    "data-extraction": {
      tier: "flagship",
      evidenceSummary: "High-precision multilingual structured JSON extraction across 1M context.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Low flagship price ($0.70/$2.10) with 90% prompt caching.",
    },
    translation: {
      tier: "flagship",
      evidenceSummary: "Specialized flagship European & global multilingual translation fidelity.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Strong flagship cost-to-quality leader for multilingual workflows.",
    },
  },
  "mistral-small-4": {
    chat: {
      tier: "mid-tier",
      evidenceSummary: "Hybrid MoE unifying instruct and reasoning at $0.15/$0.60.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Cached input rate not listed on standard Mistral rate card.",
    },
    classification: {
      tier: "mid-tier",
      evidenceSummary: "Strong fast extraction and classification performance.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Very economical mid-tier option.",
    },
    summarisation: {
      tier: "mid-tier",
      evidenceSummary: "256K context summarization at low output cost ($0.60/1M).",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "No listed prompt caching discount.",
    },
    "code-generation": {
      tier: "mid-tier",
      evidenceSummary: "Hybrid instruct/coding capability for routine tasks.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Less capable than Large 4 on large architectures.",
    },
    rag: {
      tier: "mid-tier",
      evidenceSummary: "256K context retrieval synthesis.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "No listed prompt caching discount on standard card.",
    },
    agentic: {
      tier: "unverified",
      evidenceSummary: "Insufficient public benchmark evidence for reliable multi-step agentic loops.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Excluded from agentic downgrade recommendations.",
    },
    "data-extraction": {
      tier: "mid-tier",
      evidenceSummary: "Structured JSON output extraction over 256K context at $0.15/$0.60.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "No listed prompt caching rate on standard card.",
    },
    translation: {
      tier: "mid-tier",
      evidenceSummary: "Economical multilingual translation ($0.15/$0.60) with Batch API support.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Cached input rate not listed on standard rate card.",
    },
  },
  "ministral-3-3b-25-12": {
    chat: {
      tier: "lightweight",
      evidenceSummary: "Ultra-compact 3B model for simple low-latency chat.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Limited world knowledge and reasoning capacity.",
    },
    classification: {
      tier: "lightweight",
      evidenceSummary: "Built for fast edge/cloud classification & tagging ($0.10/$0.10).",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Best for well-defined narrow categories.",
    },
    summarisation: {
      tier: "lightweight",
      evidenceSummary: "Ultra-low output cost ($0.10/1M) for short summaries.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Lower nuance on dense multi-topic texts.",
    },
    "code-generation": {
      tier: "unverified",
      evidenceSummary: "3B model lacks sufficient benchmark evidence for general code generation.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Excluded from code-generation recommendations.",
    },
    rag: {
      tier: "lightweight",
      evidenceSummary: "Simple factual extraction from short context windows.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Higher hallucination risk on complex synthesis.",
    },
    agentic: {
      tier: "unverified",
      evidenceSummary: "3B parameter budget not verified for multi-step agentic planning.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Excluded from agentic recommendations.",
    },
    "data-extraction": {
      tier: "unverified",
      evidenceSummary: "3B model lacks verified complex nested JSON extraction consistency.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Excluded from structured data-extraction recommendations.",
    },
    translation: {
      tier: "unverified",
      evidenceSummary: "3B model lacks verified benchmark precision for multi-language translation.",
      evidenceUrl: MISTRAL_DOCS_URL,
      tradeOffs: "Excluded from translation recommendations.",
    },
  },

  // DeepSeek V4 family
  "deepseek-v4-pro": {
    chat: {
      tier: "flagship",
      evidenceSummary: "Strong Artificial Analysis placement with 1M context and thinking modes.",
      evidenceUrl: AA_LEADERBOARD_URL,
      tradeOffs: "No async Batch API; Peak vs. Off-Peak UTC pricing.",
    },
    classification: {
      tier: "flagship",
      evidenceSummary: "High-accuracy structured output and JSON support.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "Vision input not supported on V4 Pro.",
    },
    summarisation: {
      tier: "flagship",
      evidenceSummary: "1M context synthesis with automatic prefix cache hits ($0.044/1M).",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "Peak UTC hours double off-peak pricing.",
    },
    "code-generation": {
      tier: "flagship",
      evidenceSummary: "Strong reasoning and code synthesis performance.",
      evidenceUrl: AA_LEADERBOARD_URL,
      tradeOffs: "Check regional data residency requirements before adopting.",
    },
    rag: {
      tier: "flagship",
      evidenceSummary: "Deep automatic prefix caching yields steep savings on repeated RAG docs.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "No separate Batch API.",
    },
    agentic: {
      tier: "flagship",
      evidenceSummary: "Designed by DeepSeek for long-horizon agentic tool workflows.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "Concurrency limit 500.",
    },
    "data-extraction": {
      tier: "flagship",
      evidenceSummary: "Reliable JSON structured extraction with 1M context and auto prefix caching.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "No separate async Batch API.",
    },
    translation: {
      tier: "flagship",
      evidenceSummary: "Strong CJK and English technical translation quality.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "Check regional data residency requirements.",
    },
  },
  "deepseek-flash": {
    chat: {
      tier: "mid-tier",
      evidenceSummary: "High-throughput V4.1 Flash serving everyday chat with 1M context.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "No separate Batch API.",
    },
    classification: {
      tier: "mid-tier",
      evidenceSummary: "Fast JSON output & tool calls at $0.30/$1.20 Peak.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "Check data residency policies.",
    },
    summarisation: {
      tier: "mid-tier",
      evidenceSummary: "Low-cost 1M context summarization with $0.006 cache hits.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "Peak UTC rates are 2x off-peak.",
    },
    "code-generation": {
      tier: "mid-tier",
      evidenceSummary: "Strong cost-performance for coding & tool use.",
      evidenceUrl: AA_LEADERBOARD_URL,
      tradeOffs: "Less deep than V4 Pro on hard algorithmic reasoning.",
    },
    rag: {
      tier: "mid-tier",
      evidenceSummary: "Automatic prefix cache hits ($0.006/1M) ideal for repeated RAG context.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "No Batch API.",
    },
    agentic: {
      tier: "mid-tier",
      evidenceSummary: "Long-horizon tool and computer-use updates in V4.1-Flash-1214.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "Verify complex multi-step reliability per workflow.",
    },
    "data-extraction": {
      tier: "mid-tier",
      evidenceSummary: "Fast strict JSON mode extraction with $0.006/1M prefix cache hits.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "No Batch API.",
    },
    translation: {
      tier: "mid-tier",
      evidenceSummary: "Cost-effective general translation at $0.30/$1.20 Peak.",
      evidenceUrl: DEEPSEEK_DOCS_URL,
      tradeOffs: "Peak UTC pricing is 2x off-peak.",
    },
  },

  // Groq hosted open-weight models
  "openai/gpt-oss-120b": {
    chat: {
      tier: "flagship",
      evidenceSummary: "Groq's flagship hosted open-weight reasoning model (~500 tok/s, 131K context).",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "131K context window; batch and caching discounts do not stack.",
    },
    classification: {
      tier: "flagship",
      evidenceSummary: "High-speed structured tool use and extraction ($0.33/$0.71).",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Very low flagship price on Groq.",
    },
    summarisation: {
      tier: "flagship",
      evidenceSummary: "Ultra-fast ~500 tok/s summarization up to 131K tokens.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Limited to 131K context vs. 1M on closed models.",
    },
    "code-generation": {
      tier: "flagship",
      evidenceSummary: "Open-weight reasoning and coding with 65K max output.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "May trail top closed frontier models on large multi-file repos.",
    },
    rag: {
      tier: "flagship",
      evidenceSummary: "50% cached input discount ($0.17/1M) on repeated prefixes.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "131K max context.",
    },
    agentic: {
      tier: "flagship",
      evidenceSummary: "Fast tool-use execution for low-latency agent loops.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Validate complex multi-step reliability against closed frontier baselines.",
    },
    "data-extraction": {
      tier: "flagship",
      evidenceSummary: "Ultra-fast ~500 tok/s JSON schema extraction up to 131K tokens.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Batch and caching discounts do not stack.",
    },
    translation: {
      tier: "unverified",
      evidenceSummary: "English-reasoning focus; multilingual translation benchmarks not verified across non-English locales.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Excluded from multilingual translation recommendations.",
    },
  },
  "openai/gpt-oss-20b": {
    chat: {
      tier: "lightweight",
      evidenceSummary: "~1,000 tok/s ultra-fast lightweight open-weight model ($0.17/$0.36).",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Smaller parameter count reduces complex reasoning depth.",
    },
    classification: {
      tier: "lightweight",
      evidenceSummary: "High-speed classification & extraction at ~1,000 tok/s.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Ideal for fast triage/routing.",
    },
    summarisation: {
      tier: "lightweight",
      evidenceSummary: "Low-cost rapid summarization up to 131K context.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Less nuanced on subtle technical synthesis.",
    },
    "code-generation": {
      tier: "unverified",
      evidenceSummary: "Insufficient benchmark evidence for production multi-file code generation.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Excluded from code-generation recommendations.",
    },
    rag: {
      tier: "lightweight",
      evidenceSummary: "Fast low-cost lookup over concise RAG snippets.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Lower multi-hop synthesis capability.",
    },
    agentic: {
      tier: "unverified",
      evidenceSummary: "20B model lacks sufficient evidence for reliable autonomous agentic planning.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Excluded from agentic recommendations.",
    },
    "data-extraction": {
      tier: "unverified",
      evidenceSummary: "20B open-weight model lacks verified strict nested JSON extraction stability.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Excluded from data-extraction recommendations.",
    },
    translation: {
      tier: "unverified",
      evidenceSummary: "20B model is not benchmarked for reliable cross-language translation.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Excluded from translation recommendations.",
    },
  },
  "llama-3.3-70b-versatile": {
    chat: {
      tier: "unverified",
      evidenceSummary: "Enterprise-only Groq tier without verified public pay-as-you-go pricing.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Pricing unverified for self-serve cost comparison.",
    },
  },
  "llama-3.1-8b-instant": {
    chat: {
      tier: "unverified",
      evidenceSummary: "Enterprise-only Groq tier without verified public pay-as-you-go pricing.",
      evidenceUrl: GROQ_DOCS_URL,
      tradeOffs: "Pricing unverified for self-serve cost comparison.",
    },
  },
};

export function getModelTaskEvidence(
  modelId: string,
  taskType: TaskType,
): ModelTaskEvidence | null {
  return BENCHMARK_TASK_MATRIX[modelId]?.[taskType] ?? null;
}

export function doesModelMeetQualityRequirement(
  taskTier: TaskCapabilityTier | undefined,
  requirement: QualityRequirement,
): boolean {
  if (!taskTier || taskTier === "unverified") {
    return false;
  }

  switch (requirement) {
    case "frontier":
      return taskTier === "flagship";
    case "good-enough":
      return taskTier === "flagship" || taskTier === "mid-tier";
    case "cheapest":
      return (
        taskTier === "flagship" ||
        taskTier === "mid-tier" ||
        taskTier === "lightweight"
      );
  }
}
