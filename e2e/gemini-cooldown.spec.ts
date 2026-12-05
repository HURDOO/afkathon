import { expect, test } from "@playwright/test";
import { ApiError } from "@google/genai";
import { GEMINI_COOLDOWN_MS, isGeminiCoolingDown, noteGeminiError } from "../src/lib/gemini-cooldown";

test("Gemini 429·503이면 5분간 건너뛰고, 다른 오류는 건너뛰지 않는다", () => {
  const t0 = 1_000_000;
  expect(noteGeminiError(new ApiError({ message: "not found", status: 404 }), t0)).toBe(false);
  expect(noteGeminiError(new Error("network"), t0)).toBe(false);
  expect(isGeminiCoolingDown(t0)).toBe(false);

  expect(noteGeminiError(new ApiError({ message: "rate limited", status: 429 }), t0)).toBe(true);
  expect(isGeminiCoolingDown(t0 + GEMINI_COOLDOWN_MS - 1)).toBe(true);
  expect(isGeminiCoolingDown(t0 + GEMINI_COOLDOWN_MS)).toBe(false);

  expect(noteGeminiError(new ApiError({ message: "overloaded", status: 503 }), t0)).toBe(true);
});
