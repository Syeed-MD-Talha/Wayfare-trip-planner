# Wayfare

**Trip plans you can use, not read.** Say where you're going and get a live itinerary, a budget that adds itself up, packing lists, and one-tap replanning when the day changes. Every answer is a working screen, not a wall of chat text.

Built with [OpenUI](https://www.openui.com) for the **Burn The Chat** OpenUI Buildathon (Application track).

![Wayfare welcome screen](docs/screenshots/01-welcome.png)

## What it does

| | |
|---|---|
| **Boarding-pass header** | Destination, trip length and tags, with landscape art for the scene (beach, city, mountains, desert, forest, snow). |
| **Day-by-day route** | One day at a time. Numbered stops on a dashed route with time, cost, travel minutes and a **Swap** button on every stop. |
| **Replan in one tap** | *It's raining · I'm tired · Running late · Place is closed*. Only the rest of that day is rebuilt; changed stops are marked **NEW**. |
| **Budget that adds itself up** | Totals are computed in code from the itinerary (never by the model): spend by type, spend per day, an over/under pill, and a live budget slider. |
| **Checklists** | Packing and before-you-go lists that tick off one item at a time, with progress bars. |
| **Smart start** | Name a place without days or budget and you get a short form first. |
| **Saved trips** | Trips are saved in your browser and listed in the sidebar by name. |
| **Light and dark** | A sun/moon switch in the header. Dark mode is a midnight-navy palette. Works on phones too. |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/02-trip-boarding-pass.png" alt="Boarding-pass trip header and day picker"></td>
<td width="50%"><img src="docs/screenshots/03-trip-timeline.png" alt="Numbered stops on a dashed route"></td>
</tr>
<tr>
<td><sub><b>Boarding pass + day picker.</b> The whole trip header, with one day shown at a time.</sub></td>
<td><sub><b>Route.</b> Each stop shows time, kind, cost, travel time and a Swap button.</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/05-replan-result.png" alt="Rainy-day replan with NEW stops"></td>
<td width="50%"><img src="docs/screenshots/04-replan-budget.png" alt="Replan panel and budget"></td>
</tr>
<tr>
<td><sub><b>Replan.</b> After "It's raining", only day 1 is rebuilt with indoor stops marked NEW.</sub></td>
<td><sub><b>Replan panel + budget.</b> Spend by type, spend per day, and a live budget slider.</sub></td>
</tr>
</table>

### Dark mode and mobile

<table>
<tr>
<td width="62%"><img src="docs/screenshots/07-trip-dark.png" alt="Trip in dark mode"></td>
<td width="19%"><img src="docs/screenshots/09-mobile-welcome.png" alt="Mobile welcome"></td>
<td width="19%"><img src="docs/screenshots/10-mobile-trip.png" alt="Mobile trip"></td>
</tr>
</table>

More: [welcome (dark)](docs/screenshots/06-welcome-dark.png) · [replan and budget (dark)](docs/screenshots/08-replan-budget-dark.png)

## How it works

1. The browser sends the chat to `/api/chat`. The server adds a system prompt generated from Wayfare's component library and rules, then streams the model's reply.
2. The model answers in **OpenUI Lang** (a compact, line-based UI language) using a small set of components, so the screen renders while it streams.
3. Wayfare adds its own components on top of OpenUI's library. The model writes one short line per component, and the code draws the details and does all the money maths:

   `TripHero` · `DayPicker` · `DayHeader` · `ActivityCard` · `ReplanBar` · `BudgetSummary` · `Checklist`

4. Buttons such as *Swap* and *It's raining* send a short message back to the model, which rebuilds only what changed. Things that need no model (switching days, ticking a list, moving the budget slider) run locally in the page.

Why custom components: letting the model write every card and chart by hand produced deeply nested programs that broke often. Short component calls made screens faster to stream and far more reliable.

## Quick start

You need **Node.js 20 or newer**.

```bash
npm install
cp .env.example .env     # then fill in a model provider (below)
npm run dev
```

Open <http://localhost:3000>.

### Choose a model provider

Fill in **one** option in `.env`:

**A. Any OpenAI-compatible API** (OpenAI, Nebius, OpenRouter, Groq, Together, a local Ollama, ...):

```
LLM_API_KEY=your-key
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=your-model-name
```

Chats stay in your browser. Use a strong model: small models write broken screens more often.

Optional: for reasoning models (GLM, DeepSeek, o-series...) add `LLM_REASONING=low`. Without it such a model can think silently for a minute or two before the screen starts to appear. Leave it unset for models that don't support it.

**B. OpenUI Gateway:** run `npx @openuidev/cli@latest generate-api-key` to write `THESYS_API_KEY`. This adds streaming error correction, a model switcher, web and image search, and cloud chat history.

Restart `npm run dev` after editing `.env`. Keys stay on the server and are never sent to the browser.

### Other settings

| Variable | Effect |
|---|---|
| `WAYFARE_DEVTOOLS=1` | Shows the Next.js and OpenUI Inspect developer panels (hidden by default). |

## Testing the generated screens

`scripts/trip-check.mjs` runs a conversation against your local app, parses each answer with OpenUI's own parser, and checks Wayfare's rules (one day picker, undefined names, JavaScript syntax, hotel nights, money typed into text, missing meals...).

```bash
npm run dev            # in one terminal
node scripts/trip-check.mjs "4 days in Bali for a couple, \$1200, food and beaches" "Replan day 1: it's raining"
```

It prints a JSON report and exits with code 1 if a turn has a hard failure.

## Project layout

```
src/lib/library.ts          OpenUI library + the trip-planner rules the model follows
src/lib/trip-components.tsx Wayfare components (TripHero, ActivityCard, BudgetSummary, ...)
src/lib/provider.ts         Model provider selection (OpenAI-compatible or OpenUI Gateway)
src/lib/trip-dates.ts       Decides when the weather tool is worth offering
src/lib/local-trips.tsx     Saved trips in the browser
src/app/api/chat/route.ts   Streaming chat endpoint
src/app/globals.css         The design system ("travel poster" neo-brutalism)
scripts/trip-check.mjs      Generated-screen checker
docs/screenshots/           Images used in this README
```

## Known limits

- The AI writes each screen fresh, so results vary between runs. A long trip occasionally misses a hotel night or a meal; the budget card warns about missing nights and offers an **Add them** button.
- Prices are estimates by the model, not live data. The app says so on every trip. There are no bookings.
- Trips are saved per browser (localStorage). There are no accounts and nothing is stored on a server.
- Current weather is only looked up when the trip starts within two weeks.

## License

[MIT](LICENSE)

## Credits

Built with [OpenUI](https://www.openui.com), [Next.js](https://nextjs.org) and React. Display type: Anton. Body type: Inter.
