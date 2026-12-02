// @vitest-environment jsdom
import { Context, Service } from "@deepseek-ai/cordis";
import type { ConfigForm, ConfigFormSnapshot } from "@deepseek-ai/dsh-client-ui-settings/client";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apply, TempWorkspaceSettingsPage, type TempWorkspaceSettings } from "../src/client/index.ts";
import { en, type LocaleKey } from "../src/client/locales.ts";
import { DEFAULT_PATH_TEMPLATE } from "../src/templates.ts";

const contexts: Context[] = [];
const cleanups: (() => void)[] = [];

afterEach(async () => {
  cleanup();
  for (const stop of cleanups.splice(0).reverse()) stop();
  await Promise.all(contexts.splice(0).map((ctx) => ctx.fiber.dispose()));
  vi.restoreAllMocks();
});

const t = (key: LocaleKey) => en[key];

function createFormFixture(initial = DEFAULT_PATH_TEMPLATE, writable = true) {
  let snapshot: ConfigFormSnapshot<TempWorkspaceSettings> = {
    status: "ready",
    value: { pathTemplate: initial },
    base: { pathTemplate: DEFAULT_PATH_TEMPLATE },
    user: initial === DEFAULT_PATH_TEMPLATE ? undefined : { pathTemplate: initial },
    revision: 1,
    writable,
  };
  const listeners = new Set<() => void>();
  const setMock = vi.fn(async (field: string, value: unknown) => {
    if (field === "pathTemplate" && typeof value === "string") {
      snapshot = { ...snapshot, value: { pathTemplate: value }, revision: (snapshot.revision ?? 0) + 1 };
      for (const listener of listeners) listener();
    }
    return true;
  });
  const form: ConfigForm<TempWorkspaceSettings> = {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: setMock,
    unset: vi.fn(async () => true),
    mutate: vi.fn(async () => true),
  };
  return { form, setMock };
}

describe("client New Session interception", () => {
  it("intercepts default New Session across Cordis service references and restores on dispose", async () => {
    const originalCalls: Array<{ workspaceId: unknown; options: unknown }> = [];

    class FakeUiWorkspace extends Service {
      constructor(ctx: Context) {
        super(ctx, "uiWorkspace");
      }
      startSession(workspaceId?: string, options?: Record<string, unknown>): void {
        originalCalls.push({ workspaceId, options });
      }
    }

    const ctx = new Context();
    contexts.push(ctx);
    let rawUiWorkspace!: FakeUiWorkspace;
    await ctx.plugin((inner) => {
      rawUiWorkspace = new FakeUiWorkspace(inner);
    });

    const createDirectory = vi.fn(async () => ({ ok: true as const, value: "/tmp/dsh/a8f-3k9" }));
    const createWorkspace = vi.fn(async ({ path }: { path: string }) => ({ workspaceId: `ws:${path}` }));
    const registeredSections: unknown[] = [];

    // Register minimal client services required by the plugin.
    await ctx.plugin((inner) => {
      inner.provide("locale", { register: () => () => {}, bind: () => t } as unknown as Context["locale"]);
      inner.provide("slots", {
        inject: (_name: string, factory: () => () => void) => {
          registeredSections.push(factory());
          return () => {};
        },
        register: (meta: unknown) => {
          registeredSections.push(meta);
          return () => {};
        },
      } as unknown as Context["slots"]);
      inner.provide("workspaces" as string, { create: createWorkspace });
      inner.provide("configForms", {
        get: () => createFormFixture().form,
      } as unknown as Context["configForms"]);
      inner.provide("remote", {
        $mount: vi.fn(async () => () => {}),
        shinkuTempWorkspace: { createDirectory },
      } as unknown as Context["remote"]);
      inner.provide("remote.shinkuTempWorkspace" as string, { createDirectory });
    });

    // Simulate sidebar capturing ctx.get("uiWorkspace") before our plugin loads.
    const sidebarNav = ctx.get("uiWorkspace");
    if (!sidebarNav) throw new Error("Expected uiWorkspace service");

    const pluginFiber = ctx.plugin({
      inject: ["slots", "locale", "remote", "uiWorkspace", "workspaces", "configForms"],
      apply,
    });
    await pluginFiber;

    // 1. Default New Session via sidebar reference creates temp dir, opens workspace, starts session.
    sidebarNav.startSession();
    await waitFor(() => {
      expect(originalCalls).toHaveLength(1);
    });
    expect(createDirectory).toHaveBeenCalledTimes(1);
    expect(createWorkspace).toHaveBeenCalledWith({ path: "/tmp/dsh/a8f-3k9" });
    expect(originalCalls[0]).toEqual({ workspaceId: "ws:/tmp/dsh/a8f-3k9", options: undefined });

    // 2. Default New Session via raw UiWorkspaceService reference (shortcut handler) passes options through.
    rawUiWorkspace.startSession(undefined, { prompt: "hello" });
    await waitFor(() => {
      expect(originalCalls).toHaveLength(2);
    });
    expect(originalCalls[1]).toEqual({ workspaceId: "ws:/tmp/dsh/a8f-3k9", options: { prompt: "hello" } });

    // 3. Explicit workspace New Session bypasses temp directory creation.
    sidebarNav.startSession("ws-existing" as never);
    expect(createDirectory).toHaveBeenCalledTimes(2);
    expect(originalCalls).toHaveLength(3);
    expect(originalCalls[2]).toEqual({ workspaceId: "ws-existing", options: undefined });

    // 4. Disposing the plugin restores original startSession behavior and removes style tag.
    expect(document.head.querySelector('style[data-plugin="@shinku-ever/dsh-temp-workspace"]')).not.toBeNull();
    await pluginFiber.dispose();
    expect(document.head.querySelector('style[data-plugin="@shinku-ever/dsh-temp-workspace"]')).toBeNull();

    sidebarNav.startSession();
    expect(createDirectory).toHaveBeenCalledTimes(2);
    expect(originalCalls).toHaveLength(4);
    expect(originalCalls[3]).toEqual({ workspaceId: undefined, options: undefined });
  });

  it("coalesces concurrent default New Session clicks while creation is in flight", async () => {
    let resolveDir!: (value: { ok: true; value: string }) => void;
    const createDirectory = vi.fn(
      () =>
        new Promise<{ ok: true; value: string }>((resolve) => {
          resolveDir = resolve;
        }),
    );
    const createWorkspace = vi.fn(async ({ path }: { path: string }) => ({ workspaceId: `ws:${path}` }));
    const originalStart = vi.fn();

    const uiWorkspace = { startSession: originalStart };
    const ctx = {
      effect: (setup: () => () => void) => {
        cleanups.push(setup());
      },
      locale: { register: () => () => {}, bind: () => t },
      slots: { inject: () => () => {}, register: () => () => {} },
      configForms: { get: () => createFormFixture().form },
      uiWorkspace,
      get: (name: string) => (name === "workspaces" ? { create: createWorkspace } : undefined),
      inject: (_services: string[], cb: (inner: unknown) => void) => cb(ctx),
      remote: {
        $mount: vi.fn(async () => () => {}),
        shinkuTempWorkspace: { createDirectory },
      },
    };

    await apply(ctx as unknown as Context);

    uiWorkspace.startSession();
    uiWorkspace.startSession();
    expect(createDirectory).toHaveBeenCalledTimes(1);

    resolveDir({ ok: true, value: "/tmp/dsh/one-two" });
    await waitFor(() => {
      expect(originalStart).toHaveBeenCalledTimes(1);
    });
    expect(originalStart).toHaveBeenCalledWith("ws:/tmp/dsh/one-two", undefined);
  });
});

describe("TempWorkspaceSettingsPage", () => {
  it("supports choosing preset templates, entering custom templates, canceling, and resetting to default", async () => {
    const { form, setMock } = createFormFixture();
    render(<TempWorkspaceSettingsPage form={form} t={t} />);

    const input = screen.getByLabelText(new RegExp(`^${en.template}`)) as HTMLInputElement;
    expect(input.value).toBe("~/Documents/dsh/{id}");
    expect(screen.getByRole("button", { name: en.preset }).textContent).toContain(en.presetDocuments);

    // Choose a preset from the menu and cancel restores the saved value.
    fireEvent.click(screen.getByRole("button", { name: en.preset }));
    fireEvent.click(screen.getByText("{tmpdir}/dsh/{id}"));
    expect(input.value).toBe("{tmpdir}/dsh/{id}");
    fireEvent.click(screen.getByRole("button", { name: en.cancel }));
    expect(input.value).toBe("~/Documents/dsh/{id}");

    // Choose a preset and save.
    fireEvent.click(screen.getByRole("button", { name: en.preset }));
    fireEvent.click(screen.getByText("{tmpdir}/dsh/{id}"));
    fireEvent.click(screen.getByRole("button", { name: en.save }));
    await waitFor(() => {
      expect(setMock).toHaveBeenCalledWith("pathTemplate", "{tmpdir}/dsh/{id}");
    });

    // Enter a custom template with ~ and placeholders.
    fireEvent.change(input, { target: { value: "~/scratch/{date}/{id}" } });
    expect(screen.getByRole("button", { name: en.preset }).textContent).toContain(en.presetCustom);
    fireEvent.click(screen.getByRole("button", { name: en.save }));
    await waitFor(() => {
      expect(setMock).toHaveBeenCalledWith("pathTemplate", "~/scratch/{date}/{id}");
    });

    // Reset back to default.
    fireEvent.click(screen.getByRole("button", { name: en.reset }));
    await waitFor(() => {
      expect(setMock).toHaveBeenCalledWith("pathTemplate", DEFAULT_PATH_TEMPLATE);
    });
  });

  it("disables saving on blank templates and read-only profiles", () => {
    const { form } = createFormFixture("~/Documents/dsh/{id}", true);
    const { rerender } = render(<TempWorkspaceSettingsPage form={form} t={t} />);

    const input = screen.getByLabelText(new RegExp(`^${en.template}`)) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "   " } });
    expect((screen.getByRole("button", { name: en.save }) as HTMLButtonElement).disabled).toBe(true);

    const readOnly = createFormFixture("~/Documents/dsh/{id}", false);
    rerender(<TempWorkspaceSettingsPage form={readOnly.form} t={t} />);
    expect((screen.getByLabelText(new RegExp(`^${en.template}`)) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(en.readOnly)).toBeTruthy();
  });
});
