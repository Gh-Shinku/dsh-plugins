/** Host service for temporary workspace directory creation and template configuration. */
import { type Context, Service } from "@deepseek-ai/cordis";
import type {} from "@deepseek-ai/dsh-settings";
import { bindTypertRemote, Remote } from "@deepseek-ai/dsh-typert-protocol";
import z from "@deepseek-ai/schemastery";
import { createUniqueWorkspaceDir } from "./path.ts";
import { DEFAULT_PATH_TEMPLATE } from "./templates.ts";

declare module "@deepseek-ai/cordis" {
  interface Context {
    shinkuTempWorkspace: TempWorkspace;
  }
}

export interface TempWorkspaceConfig {
  pathTemplate: { get(): string };
}

export const Config: z<{ pathTemplate?: string }, TempWorkspaceConfig> = z.object({
  pathTemplate: z.string().default(DEFAULT_PATH_TEMPLATE).volatile(),
});

export class TempWorkspace extends Service {
  static inject = ["settings"];
  static Config: typeof Config = Config;
  readonly typertRemote = bindTypertRemote(this, "shinkuTempWorkspace");

  constructor(
    ctx: Context,
    private readonly config: TempWorkspaceConfig,
  ) {
    super(ctx, "shinkuTempWorkspace");
    ctx.effect(() => ctx.settings.configure({ auto: false }, ctx.fiber));
  }

  /** Resolve the active path template and create a unique directory on disk. */
  @Remote
  async createDirectory(): Promise<string> {
    const raw = this.config.pathTemplate.get();
    return createUniqueWorkspaceDir(typeof raw === "string" ? raw : DEFAULT_PATH_TEMPLATE);
  }
}

export { createUniqueWorkspaceDir, generateShortId, resolveWorkspacePath } from "./path.ts";
export {
  DEFAULT_PATH_TEMPLATE,
  expandTemplate,
  formatDate,
  isValidTemplate,
  normalizeTemplate,
  PRESET_TEMPLATES,
  previewTemplate,
  SETTINGS_NAMESPACE,
} from "./templates.ts";
export default TempWorkspace;
