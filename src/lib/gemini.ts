import "server-only";
import { GoogleGenAI } from "@google/genai";

// 서버에서만 Gemini를 호출한다. 키는 절대 클라이언트로 내보내지 않는다 (루브릭 B3).
let client: GoogleGenAI | null = null;

export function getGemini() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

// 빈 문자열(GEMINI_MODEL=)도 기본값으로 처리
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
