"use client";

import { HeaderBrand, OpenUIWordmark, ThemeSwitch } from "@/components/openui-wordmark";
import { usePersistedModel } from "@/hooks/use-persisted-model";
import { library } from "@/lib/library";
import { createLocalTripStorage, TripSaver } from "@/lib/local-trips";
import { MODEL_OPTIONS } from "@/lib/models";
import { STARTERS, WAYFARE_LOGO } from "@/lib/starters";
import { SCENE_COLORS, SceneArt, type Scene } from "@/lib/trip-components";
import { ThemeProvider } from "@openuidev/intelligent-ui-library";
import {
  AgentInterface,
  type ChatStorage,
  fetchLLM,
  ModelSwitcher,
  useOpenuiCloudStorage,
  useThemeModePreference,
  vercelAIAdapter,
  vercelAIMessageFormat,
} from "@openuidev/react-ui";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";

export type ChatMode = "custom" | "openui" | "none";

type Props = { mode: ChatMode; customModel: string | null };

const PLACEHOLDER = "Where to? e.g. 5 days in Lisbon, €1500, couple";

export default function CloudChat({ mode }: Props) {
  if (mode === "openui") return <OpenUICloudChat />;
  return <LocalChat mode={mode} />;
}

/** OpenUI Gateway: model switcher and chat history in OpenUI Cloud. */
function OpenUICloudChat() {
  const [selectedModel, setSelectedModel] = usePersistedModel();
  const storage = useOpenuiCloudStorage({
    token: "/api/frontend-token",
    apiBaseUrl: "https://api.thesys.dev",
    features: { artifact: false },
  });
  const switcher = (
    <ModelSwitcher models={MODEL_OPTIONS} value={selectedModel} onValueChange={setSelectedModel} />
  );
  return <ChatShell storage={storage} body={{ model: selectedModel }} headerStart={switcher} />;
}

/** Your own OpenAI-compatible provider: trips are saved in this browser. */
function LocalChat({ mode }: { mode: "custom" | "none" }) {
  // One storage object for the page's lifetime.
  const [storage] = useState(createLocalTripStorage);
  const header =
    mode === "none" ? (
      <span style={{ fontSize: 13, color: "#DC2626" }}>No model configured. See README.</span>
    ) : (
      <HeaderBrand />
    );
  return <ChatShell storage={storage} body={{}} headerStart={header} saver={mode === "custom"} />;
}

/** Postcard thumbnail for a starter card. */
function StarterArt({ scene }: { scene: Scene }) {
  const [a, b, c] = SCENE_COLORS[scene];
  const style = { "--wf-hero-a": a, "--wf-hero-b": b, "--wf-hero-c": c } as CSSProperties;
  return (
    <span className="wf-starter-art" style={style} aria-hidden="true">
      <SceneArt scene={scene} />
    </span>
  );
}

/** The chat kit's composers have no placeholder prop on the welcome screen; set it on the DOM. */
function PlaceholderText() {
  useEffect(() => {
    const apply = () =>
      document.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>("textarea, input[type=text]").forEach((el) => {
        if (el.placeholder === "Ask anything...") el.placeholder = PLACEHOLDER;
      });
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return null;
}

function ChatShell({
  storage,
  body,
  headerStart,
  saver = false,
}: {
  storage?: ChatStorage;
  body: Record<string, unknown>;
  headerStart: ReactNode;
  /** Mount the local trip saver (once, in the thread header). */
  saver?: boolean;
}) {
  // Follows the system theme until the footer toggle is first used, then remembers the choice.
  const { setPreference, mode } = useThemeModePreference();
  // The route returns the AI SDK's native UIMessage stream, so the browser decodes it with the
  // SDK's own adapter and message format.
  const llm = fetchLLM({
    url: "/api/chat",
    streamAdapter: vercelAIAdapter(),
    messageFormat: vercelAIMessageFormat,
    body,
  });
  const starters = STARTERS.map((s) => ({ ...s, icon: <StarterArt scene={s.scene} /> }));

  return (
    <ThemeProvider
      mode={mode}
      lightTheme={{ intelligentChart1: "#0e7c66", intelligentChart2: "#f5a524" }}
      darkTheme={{ intelligentChart1: "#2cc5a0", intelligentChart2: "#f5a524" }}
    >
      <PlaceholderText />
      <AgentInterface
        storage={storage}
        llm={llm}
        componentLibrary={library}
        logoUrl={WAYFARE_LOGO}
        theme={{ mode }}
        starters={starters}
      >
        <AgentInterface.SidebarHeader agentName={<OpenUIWordmark mode={mode} />} />
        {/* The theme switch lives in the header (always visible), so the sidebar footer stays empty. */}
        <AgentInterface.SidebarFooter>{null}</AgentInterface.SidebarFooter>
        <AgentInterface.MobileHeader
          agentName=""
          logo={headerStart}
          actions={<ThemeSwitch mode={mode} onChange={setPreference} />}
        />
        <AgentInterface.ThreadHeader
          showChatTitle={false}
          start={
            <>
              {saver ? <TripSaver /> : null}
              {headerStart}
            </>
          }
          end={<ThemeSwitch mode={mode} onChange={setPreference} />}
        />
        <AgentInterface.Welcome
          className="wf-welcome"
          image={
            <div className="wf-welcome-top">
              <img src="/wayfare-logo.svg" alt="" width={76} height={76} className="wf-welcome__logo" />
              <ol className="wf-steps" aria-label="How it works">
                <li>
                  <b>1</b>Say where
                </li>
                <li className="wf-steps__dash" aria-hidden="true" />
                <li>
                  <b>2</b>Tweak the plan
                </li>
                <li className="wf-steps__dash" aria-hidden="true" />
                <li>
                  <b>3</b>Replan in one tap
                </li>
              </ol>
            </div>
          }
          title="Trip plans you can use, not read."
          description="Say where you're going. Get a live itinerary, a budget that adds itself up, packing lists, and one-tap replanning when the day changes."
          starterVariant="card"
          glowAnimation
        />
      </AgentInterface>
    </ThemeProvider>
  );
}
