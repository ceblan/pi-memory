import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildConsolidationPrompt,
  parseConsolidationResponse,
} from "./consolidator.js";

describe("buildConsolidationPrompt", () => {
  // @lat: [[tests#Consolidator Tests#Includes conversation messages]]
  it("includes conversation messages", () => {
    const prompt = buildConsolidationPrompt({
      userMessages: ["Fix the daily note insertion"],
      assistantMessages: ["I'll use sed instead of echo >>"],
      cwd: "/workplace/samfp/Rosie",
    });
    assert.ok(prompt.includes("Fix the daily note insertion"));
    assert.ok(prompt.includes("sed instead of echo"));
    assert.ok(prompt.includes("/workplace/samfp/Rosie"));
  });

  // @lat: [[tests#Consolidator Tests#Truncates long messages]]
  it("truncates long messages", () => {
    const longMsg = "x".repeat(2000);
    const prompt = buildConsolidationPrompt({
      userMessages: [longMsg],
      assistantMessages: [],
    });
    assert.ok(prompt.length < longMsg.length + 5000);
  });

  // @lat: [[tests#Consolidator Tests#Caps at 30 message pairs]]
  it("caps at 30 message pairs", () => {
    const prompt = buildConsolidationPrompt({
      userMessages: Array(50).fill("msg"),
      assistantMessages: Array(50).fill("reply"),
    });
    const userCount = (prompt.match(/User: msg/g) || []).length;
    assert.ok(userCount <= 30);
  });

  // @lat: [[tests#Consolidator Tests#Includes current facts in prompt]]
  it("includes current facts in prompt", () => {
    const prompt = buildConsolidationPrompt(
      { userMessages: ["hello"], assistantMessages: ["hi"] },
      [{ key: "pref.editor", value: "vim" }, { key: "wife", value: "Eryn" }],
      []
    );
    assert.ok(prompt.includes("Current Memory State"));
    assert.ok(prompt.includes("pref.editor: vim"));
    assert.ok(prompt.includes("wife: Eryn"));
  });

  // @lat: [[tests#Consolidator Tests#Includes current lessons in prompt]]
  it("includes current lessons in prompt", () => {
    const prompt = buildConsolidationPrompt(
      { userMessages: ["hello"], assistantMessages: ["hi"] },
      [],
      [{ rule: "Never hardcode secrets", category: "security" }]
    );
    assert.ok(prompt.includes("And these lessons"));
    assert.ok(prompt.includes("[security] Never hardcode secrets"));
  });

  // @lat: [[tests#Consolidator Tests#Truncates long values in memory state]]
  it("truncates long values in memory state", () => {
    const longValue = "x".repeat(300);
    const prompt = buildConsolidationPrompt(
      { userMessages: ["hello"], assistantMessages: ["hi"] },
      [{ key: "test.long", value: longValue }],
      []
    );
    assert.ok(prompt.includes("\u2026")); // truncation indicator
    assert.ok(!prompt.includes(longValue)); // full value not present
  });
});

describe("parseConsolidationResponse", () => {
  // @lat: [[tests#Consolidator Tests#Parses valid JSON]]
  it("parses valid JSON", () => {
    const result = parseConsolidationResponse(JSON.stringify({
      semantic: [{ key: "pref.editor", value: "vim", confidence: 0.9 }],
      lessons: [{ rule: "Use sed for daily notes", category: "vault", negative: true }],
    }));
    assert.equal(result.semantic.length, 1);
    assert.equal(result.semantic[0].key, "pref.editor");
    assert.equal(result.lessons.length, 1);
    assert.equal(result.lessons[0].negative, true);
  });

  // @lat: [[tests#Consolidator Tests#Parses JSON in markdown code block]]
  it("parses JSON in markdown code block", () => {
    const result = parseConsolidationResponse(`Here's what I found:
\`\`\`json
{
  "semantic": [{ "key": "pref.style", "value": "functional", "confidence": 0.85 }],
  "lessons": []
}
\`\`\`
`);
    assert.equal(result.semantic.length, 1);
    assert.equal(result.semantic[0].key, "pref.style");
  });

  // @lat: [[tests#Consolidator Tests#Rejects low confidence]]
  it("rejects low confidence", () => {
    const result = parseConsolidationResponse(JSON.stringify({
      semantic: [{ key: "pref.maybe", value: "unsure", confidence: 0.5 }],
      lessons: [],
    }));
    assert.equal(result.semantic.length, 0);
  });

  // @lat: [[tests#Consolidator Tests#Rejects invalid key format]]
  it("rejects invalid key format", () => {
    const result = parseConsolidationResponse(JSON.stringify({
      semantic: [{ key: "INVALID KEY!", value: "bad", confidence: 0.9 }],
      lessons: [],
    }));
    assert.equal(result.semantic.length, 0);
  });

  // @lat: [[tests#Consolidator Tests#Accepts flexible key prefixes]]
  it("accepts flexible key prefixes like family, health, config", () => {
    const result = parseConsolidationResponse(JSON.stringify({
      semantic: [
        { key: "family.brother", value: "Joe", confidence: 0.95 },
        { key: "health.allergy", value: "penicillin", confidence: 0.9 },
        { key: "config.theme", value: "dark", confidence: 0.9 },
        { key: "wife", value: "Eryn", confidence: 0.95 },
      ],
      lessons: [],
    }));
    assert.equal(result.semantic.length, 4);
  });

  // @lat: [[tests#Consolidator Tests#Rejects single-char keys]]
  it("rejects single-char keys", () => {
    const result = parseConsolidationResponse(JSON.stringify({
      semantic: [{ key: "x", value: "too short", confidence: 0.9 }],
      lessons: [],
    }));
    assert.equal(result.semantic.length, 0);
  });

  // @lat: [[tests#Consolidator Tests#Returns empty for garbage input]]
  it("returns empty for garbage input", () => {
    const result = parseConsolidationResponse("not json at all");
    assert.equal(result.semantic.length, 0);
    assert.equal(result.lessons.length, 0);
  });

  // @lat: [[tests#Consolidator Tests#Returns empty for empty response]]
  it("returns empty for empty response", () => {
    const result = parseConsolidationResponse("");
    assert.equal(result.semantic.length, 0);
    assert.equal(result.lessons.length, 0);
  });

  // @lat: [[tests#Consolidator Tests#Handles missing fields gracefully]]
  it("handles missing fields gracefully", () => {
    const result = parseConsolidationResponse(JSON.stringify({
      semantic: [{ key: "pref.x" }], // missing value and confidence
      lessons: [{}], // missing rule
    }));
    assert.equal(result.semantic.length, 0);
    assert.equal(result.lessons.length, 0);
  });
});
