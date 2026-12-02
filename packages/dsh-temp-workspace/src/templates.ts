/** Shared path template presets and pure placeholder formatting (host and browser safe). */

export const SETTINGS_NAMESPACE = "shinku-temp-workspace";
export const DEFAULT_PATH_TEMPLATE = "~/Documents/dsh/{id}";
export const SAMPLE_SHORT_ID = "a8f-3k9";

export interface PathTemplatePreset {
  readonly id: "documents" | "documents-dated" | "desktop" | "tmpdir";
  readonly template: string;
}

export const PRESET_TEMPLATES: readonly PathTemplatePreset[] = [
  { id: "documents", template: "~/Documents/dsh/{id}" },
  { id: "documents-dated", template: "~/Documents/dsh/{date}-{id}" },
  { id: "desktop", template: "~/Desktop/dsh/{id}" },
  { id: "tmpdir", template: "{tmpdir}/dsh/{id}" },
];

export function formatDate(date: Date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

export function normalizeTemplate(raw: string): string {
  return raw.trim();
}

export function isValidTemplate(raw: string): boolean {
  const normalized = normalizeTemplate(raw);
  return normalized.length > 0 && !normalized.includes("\0");
}

export function expandTemplate(template: string, vars: { id: string; date: string; tmpdir: string }): string {
  return template
    .replaceAll("{tmpdir}", () => vars.tmpdir)
    .replaceAll("{date}", () => vars.date)
    .replaceAll("{id}", () => vars.id);
}

export function previewTemplate(template: string, now: Date = new Date()): string {
  const normalized = normalizeTemplate(template) || DEFAULT_PATH_TEMPLATE;
  return normalized.replaceAll("{date}", () => formatDate(now)).replaceAll("{id}", () => SAMPLE_SHORT_ID);
}
