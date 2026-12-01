import { describe, it, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import registerMemoryExtension from "./index.js";
import { MemoryStore } from "./store.js";

const SYSTEM_PROMPT = "You are pi. Follow the operator's instructions.";
const EDITOR_PROMPT = "which editor do you prefer for rust";
const DEPLOY_PROMPT = "where do we deploy the web service";

type Handler = (event: any, ctx: any) => any;

describe("before_agent_start", () => {
  let tmpRoot: string;
  let handlers: Map<string, Handler>;
  let ctx: any;

  before(async () => {
    mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.now() });

    tmpRoot = mkdtempSync(join(import.meta.dirname, "..", "tmp", "index-test-"));
    const projectDir = join(tmpRoot, "project");
    const dataDir = join(tmpRoot, "data");
    mkdirSync(join(projectDir, ".pi"), { recursive: true });
    writeFileSync(
      join(projectDir, ".pi", "settings.json"),
      JSON.stringify({ "pi-memory": { localPath: dataDir } }),
    );

    const seed = new MemoryStore(join(dataDir, "memory.db"));
    seed.setSemantic("pref.editor", "neovim", 0.95, "user");
    seed.setSemantic("deploy.target", "flyio", 0.95, "user");
    seed.close();

    handlers = new Map();
    const pi = {
      on(event: string, handler: Handler) {
        handlers.set(event, handler);
        return () => {};
      },
      registerTool() {},
      registerCommand() {},
      registerFlag() {},
      registerShortcut() {},
      exec: async () => ({ code: 1, stdout: "", stderr: "" }),
    };
    registerMemoryExtension(pi as unknown as ExtensionAPI);

    ctx = { cwd: projectDir, ui: { setStatus() {}, notify() {} } };
    await handlers.get("session_start")!({}, ctx);
  });

  after(async () => {
    await handlers.get("session_shutdown")!({ reason: "quit" }, ctx);
    mock.timers.reset();
    rmSync(tmpRoot, { recursive: true, force: true });
  });

  function startRun(event: Record<string, unknown>) {
    return handlers.get("before_agent_start")!(
      { systemPrompt: SYSTEM_PROMPT, systemPromptOptions: {}, ...event },
      ctx,
    );
  }

  // @lat: [[tests#Extension Tests#System prompt unchanged across turns]]
  it("leaves the system prompt untouched across turns", async () => {
    const first = await startRun({ messageType: "user", prompt: EDITOR_PROMPT });
    const firstPrompt = first?.systemPrompt ?? SYSTEM_PROMPT;

    mock.timers.tick(7 * 60 * 1000);

    const second = await startRun({ messageType: "user", prompt: DEPLOY_PROMPT });
    const secondPrompt = second?.systemPrompt ?? SYSTEM_PROMPT;

    assert.equal(firstPrompt, SYSTEM_PROMPT);
    assert.equal(secondPrompt, firstPrompt);
  });

  // @lat: [[tests#Extension Tests#Memory arrives as a turn message]]
  it("delivers the memory for the current prompt as a turn message", async () => {
    const first = await startRun({ messageType: "user", prompt: EDITOR_PROMPT });
    const second = await startRun({ messageType: "user", prompt: DEPLOY_PROMPT });

    assert.ok(first.message, "first turn returned no message");
    assert.ok(second.message, "second turn returned no message");
    assert.equal(first.message.customType, "pi-memory");
    assert.equal(first.message.display, false);

    assert.match(first.message.content, /## Relevant Memory/);
    assert.match(first.message.content, /editor: neovim/);
    assert.doesNotMatch(first.message.content, /flyio/);

    assert.match(second.message.content, /## Relevant Memory/);
    assert.match(second.message.content, /target: flyio/);
    assert.doesNotMatch(second.message.content, /neovim/);
  });

  // @lat: [[tests#Extension Tests#Custom message runs get no injection]]
  it("injects nothing for runs started by a custom message", async () => {
    const result = await startRun({
      messageType: "custom",
      message: { role: "user", content: "queued reminder" },
    });

    assert.equal(result, undefined);
  });
});
