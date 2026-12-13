import librarySpec from "@/generated/spec.json";
import { createOpenAI } from "@ai-sdk/openai";
import { generateSystemPrompt, type LibrarySpec } from "@openuidev/lang-core";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  toUIMessageStream,
  type ModelMessage,
  type UIMessage,
} from "ai";

import { storeTurn } from "@/lib/history";
import { resolveRequestedModel } from "@/lib/models";
import { ownsThread } from "@/lib/openui";
import { getProvider } from "@/lib/provider";
import { baseTools, openuiTools } from "@/lib/tools";
import { tripIsSoon } from "@/lib/trip-dates";
import { WEATHER_RULE } from "@/lib/weather-rule";

// The generated spec carries the library and its prompt options; generateSystemPrompt takes them separately.
const { promptOptions, ...library } = librarySpec;

// Custom providers get the full prompt built locally; OpenUI Gateway builds it from a compact config.
// Each comes in two variants: the weather rule is added only when the weather tool is offered.
const withWeather = { ...promptOptions, additionalRules: [...promptOptions.additionalRules, WEATHER_RULE] };
const localPrompt = (weather: boolean) =>
  generateSystemPrompt({
    library: library as unknown as LibrarySpec,
    promptOptions: weather ? withWeather : promptOptions,
  });
const cloudPrompt = (weather: boolean) =>
  generateSystemPrompt({ cloud: true, library, promptOptions: weather ? withWeather : promptOptions });
const PROMPTS = {
  local: { weather: localPrompt(true), plain: localPrompt(false) },
  cloud: { weather: cloudPrompt(true), plain: cloudPrompt(false) },
};

export const runtime = "nodejs";

export async function POST(req: Request) {
  const {
    messages,
    threadId,
    model: requestedModel,
  } = (await req.json()) as {
    messages?: UIMessage[];
    threadId?: string;
    model?: unknown;
  };

  if (!Array.isArray(messages) || messages.length === 0) {
    return badRequest("messages must be a non-empty UIMessage[]");
  }

  let provider;
  try {
    provider = getProvider();
  } catch (error) {
    return Response.json({ error: { message: (error as Error).message } }, { status: 500 });
  }

  const modelMessages = await convertToModelMessages(messages);
  const question = modelMessages.at(-1);
  if (question?.role !== "user") {
    return badRequest("messages must end with a user message");
  }

  const client = createOpenAI({ baseURL: provider.baseURL, apiKey: provider.apiKey });

  // get_weather returns today's conditions: offer it only when the trip starts within two weeks.
  const userTexts = modelMessages.filter((m) => m.role === "user").map((m) => textOf(m.content));
  const offerWeather = tripIsSoon(userTexts);
  // The model needs today's date for trip dates, weekdays (closing days) and the season.
  const today = `\n\nToday is ${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}. Use it to work out trip dates, weekdays and the season.`;

  // Any OpenAI-compatible provider: the browser keeps the chat and sends the whole thread.
  if (provider.mode === "custom") {
    const result = streamText({
      model: client.chat(provider.model),
      system: (offerWeather ? PROMPTS.local.weather : PROMPTS.local.plain) + today,
      messages: modelMessages,
      ...(offerWeather
        ? {
            tools: baseTools,
            stopWhen: stepCountIs(3),
            // One round of tool calls at most, then the model must write the screen.
            // After the weather result, no more tools: the model must write the screen now.
            prepareStep: ({ stepNumber }: { stepNumber: number }) =>
              stepNumber > 0
                ? { activeTools: [] as (keyof typeof baseTools)[], toolChoice: "none" as const }
                : {},
          }
        : {}),
      ...(provider.reasoning ? { reasoning: provider.reasoning } : {}),
      abortSignal: req.signal,
      onError: ({ error }) => console.error("[chat] provider error:", error),
    });
    return createUIMessageStreamResponse({
      stream: toUIMessageStream({ stream: result.stream }),
    });
  }

  // OpenUI Gateway: threads live in OpenUI Cloud.
  if (typeof threadId !== "string" || !threadId.trim()) {
    return badRequest("threadId is required");
  }
  if (!(await ownsThread(threadId, req.signal))) {
    return Response.json({ error: { message: "Thread not found" } }, { status: 404 });
  }

  const model = resolveRequestedModel(requestedModel);
  if (!model) {
    return badRequest("model is not available in this agent");
  }

  const result = streamText({
    model: client.chat(model),
    system: (offerWeather ? PROMPTS.cloud.weather : PROMPTS.cloud.plain) + today,
    messages: modelMessages,
    tools: withoutWeather(openuiTools(), offerWeather),
    stopWhen: stepCountIs(5),
    reasoning: "low",
    abortSignal: req.signal,
    // Save the completed turn so OpenUI Cloud storage can reload the thread.
    // Only the new user message and this turn's replies; never the replayed history.
    onEnd: async ({ responseMessages }) => {
      try {
        await storeTurn(threadId, [question as ModelMessage, ...responseMessages]);
      } catch (error) {
        console.error("Failed to save the turn to OpenUI Cloud:", error);
      }
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}

function textOf(content: ModelMessage["content"]): string {
  if (typeof content === "string") return content;
  return content.map((part) => (part.type === "text" ? part.text : "")).join(" ");
}

function withoutWeather<T extends { get_weather?: unknown }>(tools: T, keep: boolean) {
  if (keep) return tools;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { get_weather: _weather, ...rest } = tools;
  return rest;
}

function badRequest(message: string): Response {
  return Response.json({ error: { message } }, { status: 400 });
}
