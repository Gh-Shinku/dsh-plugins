import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Context, Service } from "@deepseek-ai/cordis";
import { afterEach, describe, expect, it } from "vitest";
import TempWorkspace, {
  Config,
  createUniqueWorkspaceDir,
  DEFAULT_PATH_TEMPLATE,
  formatDate,
  generateShortId,
  isValidTemplate,
  PRESET_TEMPLATES,
  previewTemplate,
  resolveWorkspacePath,
} from "../src/index.ts";

const tempDirs: string[] = [];
const contexts: Context[] = [];

afterEach(async () => {
  await Promise.all(contexts.splice(0).map((ctx) => ctx.fiber.dispose()));
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function makeTempRoot(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "dsh-temp-workspace-test-"));
  tempDirs.push(dir);
  return dir;
}

class SettingsFixture extends Service {
  configured: { auto?: boolean }[] = [];
  constructor(ctx: Context) {
    super(ctx, "settings");
  }
  configure(presentation: { auto?: boolean }): () => void {
    this.configured.push(presentation);
    return () => {};
  }
}

describe("templates and short IDs", () => {
  it("generates two-segment lowercase alphanumeric short IDs", () => {
    for (let i = 0; i < 20; i += 1) {
      expect(generateShortId()).toMatch(/^[0-9a-z]{3}-[0-9a-z]{3}$/);
    }
    const seq = [10, 8, 15, 3, 20, 9];
    let idx = 0;
    expect(generateShortId(() => seq[idx++] ?? 0)).toBe("a8f-3k9");
  });

  it("exposes all four required preset templates with ~/Documents/dsh/{id} as default", () => {
    expect(DEFAULT_PATH_TEMPLATE).toBe("~/Documents/dsh/{id}");
    expect(PRESET_TEMPLATES.map((preset) => preset.template)).toEqual([
      "~/Documents/dsh/{id}",
      "~/Documents/dsh/{date}-{id}",
      "~/Desktop/dsh/{id}",
      "{tmpdir}/dsh/{id}",
    ]);
  });

  it("formats local dates as YYYYMMDD and previews templates", () => {
    const date = new Date(2026, 11, 1);
    expect(formatDate(date)).toBe("20261201");
    expect(previewTemplate("~/Documents/dsh/{date}-{id}", date)).toBe("~/Documents/dsh/20261201-a8f-3k9");
    expect(previewTemplate("   ", date)).toBe("~/Documents/dsh/a8f-3k9");
  });

  it("resolves ~ expansion, {tmpdir}, {date}, and {id} placeholders", () => {
    const homeDir = join(tmpdir(), "fake-home");
    const tmp = join(tmpdir(), "fake-tmp");
    const env = { homeDir, tmpDir: tmp, id: "a8f-3k9", date: "20261201" };

    expect(resolveWorkspacePath("~/Documents/dsh/{id}", env)).toBe(join(homeDir, "Documents", "dsh", "a8f-3k9"));
    expect(resolveWorkspacePath("~/Documents/dsh/{date}-{id}", env)).toBe(
      join(homeDir, "Documents", "dsh", "20261201-a8f-3k9"),
    );
    expect(resolveWorkspacePath("~/Desktop/dsh/{id}", env)).toBe(join(homeDir, "Desktop", "dsh", "a8f-3k9"));
    expect(resolveWorkspacePath("{tmpdir}/dsh/{id}", env)).toBe(join(tmp, "dsh", "a8f-3k9"));
    expect(resolveWorkspacePath("~\\scratch\\{id}", env)).toBe(join(homeDir, "scratch", "a8f-3k9"));
    expect(resolveWorkspacePath("~", env)).toBe(homeDir);
  });

  it("rejects empty and NUL-containing templates", () => {
    expect(isValidTemplate("")).toBe(false);
    expect(isValidTemplate("   ")).toBe(false);
    expect(isValidTemplate("~/Documents/\0bad")).toBe(false);
    expect(isValidTemplate("~/Documents/dsh/{id}")).toBe(true);
  });
});

describe("createUniqueWorkspaceDir", () => {
  it("creates the resolved directory on disk", async () => {
    const root = await makeTempRoot();
    const created = await createUniqueWorkspaceDir("~/Documents/dsh/{id}", {
      homeDir: root,
      tmpDir: join(root, "tmp"),
      now: new Date(2026, 11, 1),
      generateId: () => "a8f-3k9",
    });

    expect(created).toBe(join(root, "Documents", "dsh", "a8f-3k9"));
    expect((await stat(created)).isDirectory()).toBe(true);
  });

  it("retries with a new ID when a directory or file already exists at the candidate path", async () => {
    const root = await makeTempRoot();
    const base = join(root, "Documents", "dsh");
    const ids = ["dup-001", "dup-002", "ok0-003"];
    let index = 0;
    const nextId = () => ids[index++] ?? "end-999";

    const first = await createUniqueWorkspaceDir("~/Documents/dsh/{id}", {
      homeDir: root,
      generateId: () => "dup-001",
    });
    expect(first).toBe(join(base, "dup-001"));
    await writeFile(join(base, "dup-002"), "collision file");

    const second = await createUniqueWorkspaceDir("~/Documents/dsh/{id}", {
      homeDir: root,
      generateId: nextId,
    });
    expect(second).toBe(join(base, "ok0-003"));
    expect((await stat(second)).isDirectory()).toBe(true);
  });

  it("guarantees uniqueness even when a custom template omits {id}", async () => {
    const root = await makeTempRoot();
    const date = new Date(2026, 11, 1);

    const first = await createUniqueWorkspaceDir("~/scratch/{date}", {
      homeDir: root,
      now: date,
      generateId: () => "abc-123",
    });
    const second = await createUniqueWorkspaceDir("~/scratch/{date}", {
      homeDir: root,
      now: date,
      generateId: () => "xyz-789",
    });

    expect(first).toBe(join(root, "scratch", "20261201"));
    expect(second).toBe(join(root, "scratch", "20261201-xyz-789"));
    expect((await stat(first)).isDirectory()).toBe(true);
    expect((await stat(second)).isDirectory()).toBe(true);
  });

  it("throws when collisions exhaust maxAttempts", async () => {
    const root = await makeTempRoot();
    await createUniqueWorkspaceDir("~/Documents/dsh/{id}", {
      homeDir: root,
      generateId: () => "fix-000",
    });

    await expect(
      createUniqueWorkspaceDir("~/Documents/dsh/{id}", {
        homeDir: root,
        generateId: () => "fix-000",
        maxAttempts: 3,
      }),
    ).rejects.toThrow(/after 3 attempts/);
  });
});

describe("TempWorkspace host service", () => {
  it("registers with native settings and creates directories from live volatile config", async () => {
    const root = await makeTempRoot();
    const ctx = new Context();
    contexts.push(ctx);
    let settingsFixture!: SettingsFixture;
    await ctx.plugin((inner) => {
      settingsFixture = new SettingsFixture(inner);
    });

    let currentTemplate = `${join(root, "custom")}/{date}-{id}`;
    await ctx.plugin({
      inject: TempWorkspace.inject,
      apply(inner: Context) {
        new TempWorkspace(inner, { pathTemplate: { get: () => currentTemplate } });
      },
    });

    expect(settingsFixture.configured).toEqual([{ auto: false }]);
    expect(Config).toBeDefined();

    const first = await ctx.shinkuTempWorkspace.createDirectory();
    expect(first.startsWith(join(root, "custom"))).toBe(true);
    expect((await stat(first)).isDirectory()).toBe(true);

    currentTemplate = `${join(root, "updated")}/{id}`;
    const second = await ctx.shinkuTempWorkspace.createDirectory();
    expect(second.startsWith(join(root, "updated"))).toBe(true);
    expect((await stat(second)).isDirectory()).toBe(true);
  });
});
