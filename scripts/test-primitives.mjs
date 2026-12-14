import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInThisContext } from "node:vm";
import { vi } from "vitest";

// Harness ships its UI controls as a browser factory with local chunks.
vi.mock("@deepseek-ai/dsh-client-ui-primitives/client", () => {
  const require = createRequire(import.meta.url);
  const source = readFileSync(require.resolve("@deepseek-ai/dsh-client-ui-primitives/client"), "utf8");
  const chunks = new Map();
  const resolve = (id) => (chunks.has(id) ? chunks.get(id) : require(id));
  let controls;
  function load({ chunk, factory }) {
    if (chunk) chunks.set(`./${chunk}`, factory(resolve));
    else controls = factory(resolve);
  }
  const previous = window.__ModuleLoader__;
  window.__ModuleLoader__ = { load };
  try {
    runInThisContext(source);
  } finally {
    if (previous) window.__ModuleLoader__ = previous;
    else delete window.__ModuleLoader__;
  }
  return controls;
});
