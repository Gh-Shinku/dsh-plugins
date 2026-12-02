/** Host-side path template resolution, short ID generation, and collision-safe directory creation. */
import { randomInt } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DEFAULT_PATH_TEMPLATE, expandTemplate, formatDate, isValidTemplate, normalizeTemplate } from "./templates.ts";

const SHORT_ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const SEGMENT_LENGTH = 3;
const DEFAULT_MAX_ATTEMPTS = 32;

export function generateShortId(nextInt: (min: number, max: number) => number = randomInt): string {
  const segment = () => {
    let out = "";
    for (let i = 0; i < SEGMENT_LENGTH; i += 1) {
      out += SHORT_ID_ALPHABET[nextInt(0, SHORT_ID_ALPHABET.length)];
    }
    return out;
  };
  return `${segment()}-${segment()}`;
}

export function resolveWorkspacePath(
  template: string,
  env: { homeDir: string; tmpDir: string; id: string; date: string },
): string {
  const normalized = normalizeTemplate(template);
  if (!isValidTemplate(normalized)) throw new Error("Workspace path template must be a non-empty valid path");
  const expanded = expandTemplate(normalized, {
    id: env.id,
    date: env.date,
    tmpdir: env.tmpDir,
  });
  let withHome = expanded;
  if (expanded === "~") {
    withHome = env.homeDir;
  } else if (expanded.startsWith("~/")) {
    withHome = join(env.homeDir, expanded.slice(2));
  } else if (expanded.startsWith("~\\")) {
    withHome = join(env.homeDir, expanded.slice(2).replaceAll("\\", "/"));
  }
  return resolve(env.homeDir, withHome);
}

export interface CreateWorkspaceDirOptions {
  homeDir?: string;
  tmpDir?: string;
  now?: Date;
  generateId?: () => string;
  maxAttempts?: number;
}

/**
 * Resolve the path template and atomically create a non-colliding directory on disk.
 * Uses non-recursive leaf `mkdir` so `EEXIST` guarantees collision detection without TOCTOU races.
 */
export async function createUniqueWorkspaceDir(
  template: string,
  options: CreateWorkspaceDirOptions = {},
): Promise<string> {
  const activeTemplate = normalizeTemplate(template) || DEFAULT_PATH_TEMPLATE;
  if (!isValidTemplate(activeTemplate)) throw new Error("Workspace path template contains invalid characters");
  const homeDir = options.homeDir ?? homedir();
  const tmpDir = options.tmpDir ?? tmpdir();
  const date = formatDate(options.now);
  const generateId = options.generateId ?? generateShortId;
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const hasIdPlaceholder = activeTemplate.includes("{id}");

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const id = generateId();
    let candidate = resolveWorkspacePath(activeTemplate, { homeDir, tmpDir, id, date });
    if (attempt > 0 && !hasIdPlaceholder) candidate = `${candidate}-${id}`;
    await mkdir(dirname(candidate), { recursive: true });
    try {
      await mkdir(candidate);
      return candidate;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") continue;
      throw error;
    }
  }
  throw new Error(`Could not allocate a unique temporary workspace directory after ${maxAttempts} attempts`);
}
