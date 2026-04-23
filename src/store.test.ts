import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { MemoryStore } from "./store.js";

describe("MemoryStore", () => {
  let store: MemoryStore;
  let tmpDir: string;

  before(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "pi-memory-test-"));
    store = new MemoryStore(join(tmpDir, "test.db"));
  });

  after(() => {
    store.close();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("semantic", () => {
    // @lat: [[tests#Store Tests#Semantic set and get]]
    it("set and get", () => {
      store.setSemantic("pref.editor", "vim", 0.9, "user");
      const entry = store.getSemantic("pref.editor");
      assert.ok(entry);
      assert.equal(entry.value, "vim");
      assert.equal(entry.confidence, 0.9);
      assert.equal(entry.source, "user");
    });

    // @lat: [[tests#Store Tests#Higher confidence wins]]
    it("higher confidence wins", () => {
      store.setSemantic("pref.theme", "dark", 0.9, "user");
      store.setSemantic("pref.theme", "light", 0.7, "consolidation");
      assert.equal(store.getSemantic("pref.theme")!.value, "dark");
    });

    // @lat: [[tests#Store Tests#Same or higher confidence updates]]
    it("same or higher confidence updates", () => {
      store.setSemantic("pref.lang", "typescript", 0.8, "consolidation");
      store.setSemantic("pref.lang", "rust", 0.9, "user");
      assert.equal(store.getSemantic("pref.lang")!.value, "rust");
    });

    // @lat: [[tests#Store Tests#List with prefix]]
    it("list with prefix", () => {
      store.setSemantic("project.rosie.lang", "java", 0.9, "consolidation");
      store.setSemantic("project.rosie.di", "dagger", 0.9, "consolidation");
      const results = store.listSemantic("project.rosie.");
      assert.ok(results.length >= 2);
      assert.ok(results.some(r => r.key === "project.rosie.lang"));
    });

    // @lat: [[tests#Store Tests#Search by keyword]]
    it("search by keyword", () => {
      store.setSemantic("tool.sed", "use for daily note insertion", 0.9, "user");
      const results = store.searchSemantic("daily note");
      assert.ok(results.length > 0);
      assert.ok(results.some(r => r.key === "tool.sed"));
    });

    // @lat: [[tests#Store Tests#FTS5 search basic query]]
    it("FTS5 search: basic query", () => {
      store.setSemantic("pref.music", "jazz and classical", 0.9, "user");
      const results = store.searchSemantic("jazz");
      assert.ok(results.some(r => r.key === "pref.music"));
    });

    // @lat: [[tests#Store Tests#FTS5 search multi-term OR]]
    it("FTS5 search: multi-term OR", () => {
      store.setSemantic("pref.food", "sushi is favorite", 0.9, "user");
      store.setSemantic("pref.drink", "coffee every morning", 0.9, "user");
      const results = store.searchSemantic("sushi coffee");
      assert.ok(results.length >= 2);
      assert.ok(results.some(r => r.key === "pref.food"));
      assert.ok(results.some(r => r.key === "pref.drink"));
    });

    // @lat: [[tests#Store Tests#FTS5 search no results for nonsense]]
    it("FTS5 search: no results for nonsense", () => {
      const results = store.searchSemantic("xyzzyplugh");
      assert.equal(results.length, 0);
    });

    // @lat: [[tests#Store Tests#FTS5 search special characters handled safely]]
    it("FTS5 search: special characters handled safely", () => {
      // Should not throw — special chars are quoted
      const results = store.searchSemantic('hello "world" (test)');
      assert.ok(Array.isArray(results));
    });

    // @lat: [[tests#Store Tests#TouchAccessed updates last_accessed]]
    it("touchAccessed updates last_accessed", () => {
      store.setSemantic("pref.accessed_test", "some value", 0.9, "user");
      const before = store.getSemantic("pref.accessed_test");
      assert.ok(!before!.last_accessed); // initially null

      store.touchAccessed(["pref.accessed_test"]);
      const after = store.getSemantic("pref.accessed_test");
      assert.ok(after!.last_accessed);
    });

    // @lat: [[tests#Store Tests#Delete]]
    it("delete", () => {
      store.setSemantic("pref.temp", "value", 0.8, "user");
      assert.ok(store.getSemantic("pref.temp"));
      assert.ok(store.deleteSemantic("pref.temp"));
      assert.equal(store.getSemantic("pref.temp"), undefined);
    });

    // @lat: [[tests#Store Tests#Delete nonexistent returns false]]
    it("delete nonexistent returns false", () => {
      assert.equal(store.deleteSemantic("pref.nonexistent"), false);
    });
  });

  describe("lessons", () => {
    // @lat: [[tests#Store Tests#Lesson add and list]]
    it("add and list", () => {
      const result = store.addLesson("Use sed for daily notes, not echo >>", "vault", "user", true);
      assert.ok(result.success);
      assert.ok(result.id);

      const lessons = store.listLessons("vault");
      assert.ok(lessons.some(l => l.rule.includes("sed for daily")));
    });

    // @lat: [[tests#Store Tests#Lesson exact dedup]]
    it("exact dedup", () => {
      store.addLesson("Always use conventional commits", "git");
      const result = store.addLesson("always use conventional commits", "git");
      assert.equal(result.success, false);
      assert.equal(result.reason, "duplicate");
    });

    // @lat: [[tests#Store Tests#Lesson Jaccard dedup]]
    it("jaccard dedup", () => {
      store.addLesson("Never hardcode secrets in source code", "security");
      const result = store.addLesson("Never hardcode secrets in the source code files", "security");
      assert.equal(result.success, false);
      assert.equal(result.reason, "similar");
    });

    // @lat: [[tests#Store Tests#Lesson soft delete]]
    it("soft delete", () => {
      const { id } = store.addLesson("Temporary lesson to delete", "test");
      assert.ok(id);
      assert.ok(store.deleteLesson(id!));
      assert.equal(store.getLesson(id!), undefined);
    });

    // @lat: [[tests#Store Tests#Lesson empty rule rejected]]
    it("empty rule rejected", () => {
      const result = store.addLesson("", "test");
      assert.equal(result.success, false);
      assert.equal(result.reason, "empty rule");
    });

    // @lat: [[tests#Store Tests#Lesson negative flag preserved]]
    it("negative flag preserved", () => {
      const { id } = store.addLesson("Do not use echo >> for vault notes", "vault", "user", true);
      const lesson = store.getLesson(id!);
      assert.ok(lesson);
      assert.equal(lesson.negative, true);
    });

    // @lat: [[tests#Store Tests#SearchLessons by keyword]]
    it("searchLessons by keyword", () => {
      store.addLesson("Always verify exploit PoC before report submission", "bug-bounty", "user", false);
      store.addLesson("Use conventional commits for all repos", "general", "user", false);

      const results = store.searchLessons("exploit PoC", 10);
      assert.ok(results.length > 0);
      assert.ok(results.some(r => r.rule.includes("exploit")));
    });

    // @lat: [[tests#Store Tests#SearchLessons returns empty for nonsense]]
    it("searchLessons returns empty for nonsense", () => {
      const results = store.searchLessons("xyzzy12345 qqqqq", 10);
      assert.equal(results.length, 0);
    });
  });

  describe("events", () => {
    // @lat: [[tests#Store Tests#Events logs operations]]
    it("logs operations", () => {
      const events = store.listEvents(100);
      assert.ok(events.length > 0);
      assert.ok(events.some(e => e.event_type === "create"));
    });
  });

  describe("stats", () => {
    // @lat: [[tests#Store Tests#Stats returns counts]]
    it("returns counts", () => {
      const stats = store.stats();
      assert.ok(stats.semantic > 0);
      assert.ok(stats.lessons > 0);
      assert.ok(stats.events > 0);
    });
  });
});
