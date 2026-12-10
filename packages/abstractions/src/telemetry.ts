import type { AiErrorCode, AiUsage } from "@pravnix/ai-core";

/** The kind of operation a telemetry event describes. Absent is treated as "chat" for backward compatibility with events produced before the discriminator landed. */
export type AiTelemetryOperationKind = "chat" | "embedding";

/** Per-embedding-call metadata. Only populated when `kind === "embedding"`. */
export interface AiEmbeddingTelemetryMetadata {
  textCount: number;
  batchCount: number;
  dimensions: number;
}

/**
 * Metadata-only by construction: this type structurally has no field that could hold prompt or
 * response content. Any content logging is an explicit, separate opt-in — see ContentLoggingPolicy.
 *
 * `kind` + `embeddingMetadata` are additive, optional fields so chat telemetry callers (predating
 * the embedding layer) are unaffected.
 */
export interface AiTelemetryEvent {
  operationName: string;
  provider: string;
  model?: string;
  success: boolean;
  latencyMs: number;
  retryCount: number;
  repairCount: number;
  errorCode?: AiErrorCode;
  correlationId: string;
  usage?: AiUsage;
  /** Discriminator. Absent = "chat" (back-compat). */
  kind?: AiTelemetryOperationKind;
  /** Only set when `kind === "embedding"`. */
  embeddingMetadata?: AiEmbeddingTelemetryMetadata;
}

export interface AiTelemetrySink {
  record(event: AiTelemetryEvent): void | Promise<void>;
}

export type ContentLoggingPolicy = "None" | "MetadataOnly" | "Redacted" | "DevelopmentFullContent";
