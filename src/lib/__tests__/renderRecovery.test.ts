import test from "node:test";
import assert from "node:assert/strict";
import { classifyRenderFailure, createErrorReference, recoveryUrl, shouldAutoRecover } from "../renderRecovery";

test("identifies failed Vite module loads without treating render exceptions as cache errors", () => {
  assert.equal(classifyRenderFailure(new TypeError("Failed to fetch dynamically imported module: /assets/Home-old.js")), "module_load");
  assert.equal(classifyRenderFailure(new Error("Importing a module script failed.")), "module_load");
  assert.equal(classifyRenderFailure(new TypeError("Cannot read properties of undefined")), "render");
});

test("recovery preserves route, existing query and fragment", () => {
  const url = new URL(recoveryUrl("https://example.test/9fit/hub?tab=week#today", 123));
  assert.equal(url.pathname, "/9fit/hub");
  assert.equal(url.searchParams.get("tab"), "week");
  assert.equal(url.searchParams.get("__app_recovery"), "123");
  assert.equal(url.hash, "#today");
  assert.ok(createErrorReference().length > 5);
});

test("diagnostic reference works without randomUUID", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  try {
    Object.defineProperty(globalThis, "crypto", { configurable: true, value: undefined });
    assert.match(createErrorReference(), /^[a-z0-9]+-[a-z0-9]+$/);
  } finally {
    if (original) Object.defineProperty(globalThis, "crypto", original);
    else Reflect.deleteProperty(globalThis, "crypto");
  }
});

test("automatic recovery is limited to one attempt per minute per tab", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const storage = new Map<string, string>();
  try {
    Object.defineProperty(globalThis, "window", { configurable: true, value: {
      sessionStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
    } });
    assert.equal(shouldAutoRecover(), true);
    assert.equal(shouldAutoRecover(), false);
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
