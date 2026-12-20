import { z } from "zod";
import { getModelById } from "../data/modelCatalog";

export const ProviderIdSchema = z.enum([
  "openai",
  "anthropic",
  "gemini",
  "mistral",
  "deepseek",
  "groq",
]);

export const TaskTypeSchema = z.enum([
  "chat",
  "classification",
  "data-extraction",
  "summarisation",
  "code-generation",
  "rag",
  "translation",
  "agentic",
]);

export const QualityRequirementSchema = z.enum([
  "frontier",
  "good-enough",
  "cheapest",
]);

export const WorkloadSchema = z
  .object({
    id: z.string().min(1, "Workload ID is required."),
    name: z.string().max(80).optional(),
    provider: ProviderIdSchema,
    model: z.string().min(1, "Model is required."),
    requestsPerMonth: z
      .number()
      .int("Requests per month must be a whole number.")
      .min(1, "Requests per month must be at least 1."),
    averageInputTokens: z
      .number()
      .int("Average input tokens must be a whole number.")
      .min(0, "Average input tokens cannot be negative."),
    averageOutputTokens: z
      .number()
      .int("Average output tokens must be a whole number.")
      .min(0, "Average output tokens cannot be negative."),
    taskType: TaskTypeSchema,
    qualityRequirement: QualityRequirementSchema,
    repeatedPrefixPercentage: z
      .number()
      .min(0, "Percentage must be between 0 and 100.")
      .max(100, "Percentage must be between 0 and 100."),
    batchPercentage: z
      .number()
      .min(0, "Percentage must be between 0 and 100.")
      .max(100, "Percentage must be between 0 and 100."),
    source: z.enum(["manual", "conversational"]).optional(),
  })
  .superRefine((data, ctx) => {
    if (!getModelById(data.provider, data.model)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["model"],
        message: "Select a valid model for the chosen provider.",
      });
    }
  });

export const WorkloadDraftSchema = z.object({
  id: z.string().min(1),
  name: z.string().max(80).nullable().optional(),
  provider: ProviderIdSchema.nullable(),
  model: z.string().min(1).nullable(),
  requestsPerMonth: z.number().int().min(1).nullable(),
  averageInputTokens: z.number().int().min(0).nullable(),
  averageOutputTokens: z.number().int().min(0).nullable(),
  taskType: TaskTypeSchema.nullable(),
  qualityRequirement: QualityRequirementSchema.nullable(),
  repeatedPrefixPercentage: z.number().min(0).max(100).nullable(),
  batchPercentage: z.number().min(0).max(100).nullable(),
  unrecognizedModel: z.string().nullable().optional(),
  inferredFields: z.array(z.string()).optional(),
});

export const StoredWorkloadsEnvelopeSchema = z.object({
  version: z.literal(1),
  updatedAt: z.string(),
  workloads: z.array(z.unknown()),
});
