/** Client plugin: intercept default New Session to spin up a fresh isolated workspace. */
import type { Context } from "@deepseek-ai/cordis";
import type {} from "@deepseek-ai/dsh-api-remotes/client";
import type {} from "@deepseek-ai/dsh-client-locale/client";
import { IconFolderOpenOutlineRegular } from "@deepseek-ai/dsh-client-ui-primitives/client";
import type {} from "@deepseek-ai/dsh-client-ui-renderer/client";
import type {} from "@deepseek-ai/dsh-client-ui-settings/client";
import type { StartSessionOptions, UiWorkspace } from "@deepseek-ai/dsh-client-ui-workspace/client";
import remoteInfo from "@shinku-ever/dsh-temp-workspace/remote";
import { createElement } from "react";
import { SETTINGS_NAMESPACE } from "../templates.ts";
import { en, type LocaleKey, zh } from "./locales.ts";
import { styles, type TempWorkspaceSettings, TempWorkspaceSettingsPage } from "./settings.tsx";

declare module "@deepseek-ai/dsh-client-ui-slots" {
  interface LocaleNamespaceMap {
    "shinku.tempWorkspace": LocaleKey;
  }
}

type TargetWorkspaceId = NonNullable<Parameters<UiWorkspace["startSession"]>[0]>;

interface WorkspaceControllerLike {
  create(input: { path: string }): Promise<{ workspaceId: TargetWorkspaceId }>;
}

const CORDIS_ORIGINAL = Symbol.for("cordis.original");

export const inject = ["slots", "locale", "remote", "uiWorkspace", "workspaces", "configForms"];

export async function apply(ctx: Context): Promise<void> {
  const unmount = await ctx.remote.$mount(remoteInfo);
  ctx.effect(() => unmount);
  ctx.inject(["remote.shinkuTempWorkspace"], mountTempWorkspace);
}

function mountTempWorkspace(ctx: Context): void {
  ctx.effect(() => {
    const stops = [
      ctx.locale.register("shinku.tempWorkspace", "en", en),
      ctx.locale.register("shinku.tempWorkspace", "zh", zh),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  });

  ctx.effect(() => {
    const style = document.createElement("style");
    style.dataset.plugin = "@shinku-ever/dsh-temp-workspace";
    style.textContent = styles;
    document.head.append(style);
    return () => {
      style.remove();
    };
  });

  const form = ctx.configForms.get<TempWorkspaceSettings>(SETTINGS_NAMESPACE);
  ctx.slots.inject("settings.section", () =>
    ctx.slots.register(
      {
        name: "settings.section",
        id: SETTINGS_NAMESPACE,
        order: 26,
        label: () => ctx.locale.bind("shinku.tempWorkspace")("title"),
        locale: "shinku.tempWorkspace",
        inject: () => ({ form }),
      },
      TempWorkspaceSettingsPage,
    ),
  );
  ctx.slots.inject("settings.section.icon", () =>
    ctx.slots.register({ name: "settings.section.icon", id: SETTINGS_NAMESPACE }, ({ size }) =>
      createElement(IconFolderOpenOutlineRegular, { size }),
    ),
  );

  installStartSessionOverride(ctx);
}

function installStartSessionOverride(ctx: Context): void {
  const uiWorkspace = ctx.uiWorkspace;
  const target = (Reflect.get(uiWorkspace, CORDIS_ORIGINAL) as UiWorkspace | undefined) ?? uiWorkspace;
  const hadOwn = Object.hasOwn(target, "startSession");
  const original = target.startSession;
  const workspaces = ctx.get("workspaces") as WorkspaceControllerLike;

  let active = true;
  let inFlight = false;

  const intercepted: UiWorkspace["startSession"] = function startSession(
    this: UiWorkspace,
    workspaceId?: TargetWorkspaceId,
    options?: StartSessionOptions,
  ): void {
    if (workspaceId !== undefined) {
      original.call(this, workspaceId, options);
      return;
    }
    if (inFlight || !active) return;
    inFlight = true;
    void (async () => {
      const created = await ctx.remote.shinkuTempWorkspace.createDirectory();
      if (!created.ok) throw new Error(created.error.message);
      if (!active) return;
      const workspace = await workspaces.create({ path: created.value });
      if (!active) return;
      original.call(target, workspace.workspaceId, options);
    })()
      .catch((error: unknown) => {
        console.warn("[temp-workspace] Could not start session in a temporary workspace", error);
      })
      .finally(() => {
        inFlight = false;
      });
  };

  target.startSession = intercepted;
  ctx.effect(() => () => {
    active = false;
    if (target.startSession === intercepted) {
      if (hadOwn) target.startSession = original;
      else Reflect.deleteProperty(target, "startSession");
    }
  });
}

export type { LocaleKey } from "./locales.ts";
export type { SettingsPageProps, TempWorkspaceSettings } from "./settings.tsx";
export { TempWorkspaceSettingsPage } from "./settings.tsx";
