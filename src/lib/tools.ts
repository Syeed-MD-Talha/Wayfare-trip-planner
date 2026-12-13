import { openui } from "@/lib/openui";
import { executeGetWeather, getWeatherTool } from "@/lib/tools/get-weather";
import { tool } from "ai";
import { z } from "zod";

/** Tools that work with any model provider (no OpenUI key needed). */
export const baseTools = {
  get_weather: tool({
    description: getWeatherTool.description,
    inputSchema: z.object({
      location: z.string().trim().min(1).describe("City or place name, e.g. Berlin."),
    }),
    execute: ({ location }, { abortSignal }) =>
      executeGetWeather(JSON.stringify({ location }), {
        signal: abortSignal,
      }),
  }),
} as const;

/** Base tools plus OpenUI Gateway web and image search (needs THESYS_API_KEY). */
export function openuiTools() {
  return { ...baseTools, ...openui.search.tools() } as const;
}
