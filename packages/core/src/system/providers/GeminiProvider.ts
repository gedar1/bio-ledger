import { GoogleGenAI } from "@google/genai";
import { resolveProviderApiKey } from "../../config/llmConfig.js";
import { ProviderError } from "../../errors.js";
import { formatToolsForGemini } from "../../atoms/toolFormat.js";
import type { ILLMProvider } from "./ILLMProvider.js";
import {
  mapFinishReason,
  normalizeLLMRequest,
  normalizeUsage,
  parseProviderJSON,
  providerError,
} from "./providerSchemas.js";
import type {
  JSONObject,
  LLMMessage,
  LLMRequest,
  LLMResponse,
  LLMStreamEvent,
  LLMToolCall,
  NormalizedLLMRequest,
  ProviderOptions,
} from "./providerTypes.js";

export interface GeminiClient {
  readonly models: {
    generateContent(request: unknown): Promise<unknown>;
    generateContentStream(request: unknown): Promise<AsyncGenerator<unknown>>;
  };
}

export interface GeminiProviderOptions extends Omit<ProviderOptions, "model"> {
  readonly model?: string;
  readonly client?: GeminiClient;
  readonly createClient?: (apiKey: string) => GeminiClient;
}

type UnknownRecord = Record<string, unknown>;
function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asObject(value: unknown, field: string): JSONObject {
  return parseProviderJSON(value, "gemini", field);
}
function transportError(
  error: unknown,
  signal: AbortSignal | undefined,
  phase: string,
): ProviderError {
  if (signal?.aborted || (isRecord(error) && error.name === "AbortError"))
    return new ProviderError("gemini", "cancelled", "Operación cancelada", {
      retryable: false,
      safeContext: { phase },
    });
  return providerError("gemini", error, phase);
}

interface GeminiProjection {
  readonly contents: UnknownRecord[];
  readonly systemInstruction?: string;
}

function projectMessages(messages: readonly LLMMessage[]): GeminiProjection {
  const contents: UnknownRecord[] = [];
  const toolCalls = new Map<string, string>();
  const systemParts = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content);

  for (const message of messages) {
    if (message.role === "system") continue;
    if (message.role === "user") {
      contents.push({ role: "user", parts: [{ text: message.content }] });
      continue;
    }
    if (message.role === "tool") {
      const name = toolCalls.get(message.toolCallId);
      if (!name || name !== message.name) {
        throw new ProviderError(
          "gemini",
          "malformed_response",
          "Correlación de tool Gemini inválida",
          { retryable: false, safeContext: { field: "functionResponse" } },
        );
      }
      contents.push({
        role: "user",
        parts: [
          {
            functionResponse: {
              name,
              response: {
                content: message.content,
                isError: message.isError,
              },
            },
          },
        ],
      });
      continue;
    }

    const parts: UnknownRecord[] = [];
    if (message.content) parts.push({ text: message.content });
    for (const call of message.toolCalls) {
      toolCalls.set(call.id, call.name);
      const functionCall = {
        name: call.name,
        args: call.arguments,
      };
      parts.push({
        functionCall,
        ...(call.providerMetadata?.geminiThoughtSignature
          ? { thoughtSignature: call.providerMetadata.geminiThoughtSignature }
          : {}),
      });
    }
    contents.push({ role: "model", parts });
  }

  return {
    contents,
    ...(systemParts.length
      ? { systemInstruction: systemParts.join("\n") }
      : {}),
  };
}

function responseToCommon(
  value: unknown,
  requestId: string,
  indexOffset = 0,
): LLMResponse {
  if (!isRecord(value)) {
    throw new ProviderError(
      "gemini",
      "malformed_response",
      "Respuesta Gemini inválida",
      { retryable: true, safeContext: { field: "response" } },
    );
  }
  const response = isRecord(value.response) ? value.response : value;
  const candidates = Array.isArray(response.candidates)
    ? response.candidates
    : [];
  const candidate = candidates[0];
  const content = isRecord(candidate?.content) ? candidate.content : undefined;
  const parts = content && Array.isArray(content.parts) ? content.parts : [];
  const textParts: string[] = [];
  const toolCalls: LLMToolCall[] = [];
  let callIndex = indexOffset;

  for (const part of parts) {
    if (!isRecord(part)) continue;
    if (typeof part.text === "string") textParts.push(part.text);
    if (!isRecord(part.functionCall)) continue;
    const functionCall = part.functionCall;
    if (typeof functionCall.name !== "string") continue;
    const thoughtSignature =
      typeof functionCall.thought_signature === "string"
        ? functionCall.thought_signature
        : typeof functionCall.thoughtSignature === "string"
          ? functionCall.thoughtSignature
          : typeof part.thoughtSignature === "string"
            ? part.thoughtSignature
            : undefined;
    const id =
      typeof functionCall.id === "string"
        ? functionCall.id
        : `gemini-${requestId}-${callIndex++}`;
    toolCalls.push({
      id,
      name: functionCall.name,
      arguments: asObject(functionCall.args ?? {}, "functionCall.args"),
      ...(thoughtSignature
        ? { providerMetadata: { geminiThoughtSignature: thoughtSignature } }
        : {}),
    });
  }

  const usage = isRecord(response.usageMetadata) ? response.usageMetadata : {};
  return {
    text: textParts.join(""),
    toolCalls,
    usage: normalizeUsage(usage.promptTokenCount, usage.candidatesTokenCount),
    finishReason: mapFinishReason(candidate?.finishReason),
  };
}

export class GeminiProvider implements ILLMProvider {
  readonly name = "gemini" as const;
  readonly model: string;
  private readonly client: GeminiClient;
  private readonly env: Readonly<Record<string, string | undefined>>;
  private readonly supportsStreaming: boolean;

  constructor(options: GeminiProviderOptions = {}) {
    this.model = options.model ?? "gemini-2.5-flash";
    this.env = options.env ?? process.env;
    const key = resolveProviderApiKey("gemini", this.env) ?? "";
    this.client =
      options.client ??
      options.createClient?.(key) ??
      (new GoogleGenAI({
        apiKey: key,
        httpOptions: { timeout: options.timeoutMs ?? 10_000 },
      }) as unknown as GeminiClient);
    this.supportsStreaming = options.supportsStreaming ?? true;
  }

  private tools(request: NormalizedLLMRequest): UnknownRecord[] {
    if (request.tools.length === 0) return [];
    return formatToolsForGemini(request.tools) as unknown as UnknownRecord[];
  }

  async complete(
    request: LLMRequest | NormalizedLLMRequest,
  ): Promise<LLMResponse> {
    const normalized = normalizeLLMRequest(request);
    const key = resolveProviderApiKey("gemini", this.env);
    if (!key)
      throw new ProviderError("gemini", "missing_key", "Falta GOOGLE_API_KEY", {
        retryable: true,
        safeContext: { env: "GOOGLE_API_KEY" },
      });
    if (normalized.signal?.aborted)
      throw transportError(undefined, normalized.signal, "complete");

    try {
      const projection = projectMessages(normalized.messages);
      const response = await this.client.models.generateContent({
        model: normalized.model ?? this.model,
        contents: projection.contents,
        config: {
          maxOutputTokens: normalized.maxTokens,
          ...(normalized.temperature !== undefined
            ? { temperature: normalized.temperature }
            : {}),
          ...(projection.systemInstruction
            ? { systemInstruction: projection.systemInstruction }
            : {}),
          tools: this.tools(normalized),
          automaticFunctionCalling: { disable: true },
          ...(normalized.signal ? { abortSignal: normalized.signal } : {}),
        },
      });
      return responseToCommon(response, `request-${Date.now()}`);
    } catch (error: unknown) {
      if (error instanceof ProviderError) throw error;
      throw transportError(error, normalized.signal, "complete");
    }
  }

  async *stream(
    request: LLMRequest | NormalizedLLMRequest,
  ): AsyncGenerator<LLMStreamEvent> {
    const normalized = normalizeLLMRequest(request);
    if (!this.supportsStreaming) {
      const response = await this.complete(normalized);
      if (response.text) yield { type: "text_delta", text: response.text };
      yield { type: "completed", response };
      return;
    }
    const key = resolveProviderApiKey("gemini", this.env);
    if (!key)
      throw new ProviderError("gemini", "missing_key", "Falta GOOGLE_API_KEY", {
        retryable: true,
        safeContext: { env: "GOOGLE_API_KEY" },
      });
    if (normalized.signal?.aborted)
      throw transportError(undefined, normalized.signal, "stream");

    try {
      const projection = projectMessages(normalized.messages);
      const streamResult = await this.client.models.generateContentStream({
        model: normalized.model ?? this.model,
        contents: projection.contents,
        config: {
          maxOutputTokens: normalized.maxTokens,
          ...(normalized.temperature !== undefined
            ? { temperature: normalized.temperature }
            : {}),
          ...(projection.systemInstruction
            ? { systemInstruction: projection.systemInstruction }
            : {}),
          tools: this.tools(normalized),
          automaticFunctionCalling: { disable: true },
          ...(normalized.signal ? { abortSignal: normalized.signal } : {}),
        },
      });
      let text = "";
      const toolCalls: LLMToolCall[] = [];
      let usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
      let finishReason: LLMResponse["finishReason"] = "unknown";
      let callIndex = 0;
      for await (const chunk of streamResult) {
        const parsed = responseToCommon(
          chunk,
          `request-${Date.now()}`,
          callIndex,
        );
        if (parsed.text) {
          text += parsed.text;
          yield { type: "text_delta", text: parsed.text };
        }
        toolCalls.push(...parsed.toolCalls);
        callIndex = toolCalls.length;
        usage = {
          inputTokens: usage.inputTokens + parsed.usage.inputTokens,
          outputTokens: usage.outputTokens + parsed.usage.outputTokens,
          totalTokens: usage.totalTokens + parsed.usage.totalTokens,
        };
        if (parsed.finishReason !== "unknown")
          finishReason = parsed.finishReason;
      }
      yield {
        type: "completed",
        response: {
          text,
          toolCalls,
          usage,
          finishReason: toolCalls.length ? "tool_use" : finishReason,
        },
      };
    } catch (error: unknown) {
      if (error instanceof ProviderError) throw error;
      throw transportError(error, normalized.signal, "stream");
    }
  }
}
