import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// Gemini가 레이트리밋일 때 쓰는 폴백. 키는 서버에서만 쓴다.
let client: Anthropic | null = null;

export function getClaude() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  client ??= new Anthropic({ apiKey });
  return client;
}

export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
