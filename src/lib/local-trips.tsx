"use client";

/**
 * Saved trips for the "custom provider" mode: chats live in this browser's localStorage, so a
 * trip survives a reload and shows up in the sidebar history.
 *
 * The chat store only calls storage to list/create/rename/delete threads and to load messages;
 * it never writes messages back. <TripSaver /> fills that gap: it watches the open thread and
 * saves its messages after every finished answer, and names the thread after the trip.
 */
import type { ChatStorage, Message, Thread, UserMessage } from "@openuidev/react-ui";
import { useThread, useThreadList } from "@openuidev/react-ui";
import { useEffect, useRef } from "react";

const THREADS_KEY = "wayfare:threads";
const messagesKey = (id: string) => `wayfare:messages:${id}`;

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota or private mode: the trip just isn't saved.
  }
}

const readThreads = () => read<Thread[]>(THREADS_KEY, []);
const writeThreads = (threads: Thread[]) => write(THREADS_KEY, threads);

function textOf(message: { content?: unknown }): string {
  const c = message.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((p) => (p && typeof p === "object" && "text" in p ? String(p.text) : "")).join(" ");
  return "";
}

export function createLocalTripStorage(): ChatStorage {
  return {
    thread: {
      async listThreads() {
        return { threads: readThreads() };
      },
      async createThread(firstMessage: UserMessage) {
        const thread: Thread = {
          id: crypto.randomUUID(),
          title: textOf(firstMessage).slice(0, 48) || "New trip",
          createdAt: new Date().toISOString(),
        };
        writeThreads([thread, ...readThreads()]);
        write(messagesKey(thread.id), [{ ...firstMessage, id: firstMessage.id ?? crypto.randomUUID() }]);
        return thread;
      },
      async getMessages(threadId: string) {
        return read<Message[]>(messagesKey(threadId), []);
      },
      async updateThread(thread: Thread) {
        writeThreads(readThreads().map((t) => (t.id === thread.id ? { ...t, ...thread } : t)));
        return thread;
      },
      async deleteThread(id: string) {
        writeThreads(readThreads().filter((t) => t.id !== id));
        try {
          window.localStorage.removeItem(messagesKey(id));
        } catch {
          // ignore
        }
      },
    },
  };
}

/** "Bali · 4 days for two" from the latest itinerary's TripHero, if there is one. */
function tripTitle(messages: Message[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role !== "assistant") continue;
    const hero = /TripHero\(\s*"([^"]+)"\s*(?:,\s*"([^"]*)")?/.exec(textOf(m));
    if (hero) return hero[2] ? `${hero[1]} · ${hero[2]}` : hero[1];
  }
  return null;
}

/** Saves the open trip after each finished answer. Renders nothing; mount it inside the chat. */
export function TripSaver() {
  const messages = useThread((s) => s.messages);
  const isRunning = useThread((s) => s.isRunning);
  const threadId = useThreadList((s) => s.selectedThreadId);
  const threads = useThreadList((s) => s.threads);
  const updateThread = useThreadList((s) => s.updateThread);
  // Rename each trip at most once per new title, so a store update can't loop back here.
  const renamed = useRef(new Map<string, string>());

  useEffect(() => {
    if (isRunning || !threadId || messages.length === 0) return;
    write(messagesKey(threadId), messages);
  }, [isRunning, threadId, messages]);

  useEffect(() => {
    if (isRunning || !threadId || messages.length === 0) return;
    const title = tripTitle(messages);
    if (!title || renamed.current.get(threadId) === title) return;
    const thread = threads.find((t) => t.id === threadId);
    if (!thread) return;
    renamed.current.set(threadId, title);
    if (thread.title !== title) updateThread({ ...thread, title });
  }, [isRunning, threadId, messages, threads, updateThread]);

  return null;
}
