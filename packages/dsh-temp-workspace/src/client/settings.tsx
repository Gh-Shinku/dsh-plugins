/** Native DSH settings section matching Harness desktop and MCP manager visual proportions. */
import {
  Button,
  IconChevronDownOutlineRegular,
  IconFolderOpenOutlineRegular,
  IconRefreshOutlineRegular,
  Input,
  Menu,
} from "@deepseek-ai/dsh-client-ui-primitives/client";
import type { ConfigForm } from "@deepseek-ai/dsh-client-ui-settings/client";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import {
  DEFAULT_PATH_TEMPLATE,
  isValidTemplate,
  normalizeTemplate,
  type PathTemplatePreset,
  PRESET_TEMPLATES,
  previewTemplate,
} from "../templates.ts";
import type { LocaleKey, T } from "./locales.ts";

export interface TempWorkspaceSettings {
  pathTemplate?: string;
}

export interface SettingsPageProps {
  form: ConfigForm<TempWorkspaceSettings>;
  t: T;
}

export const styles = `
.shinku-tw { color:var(--dsw-alias-label-primary); font:inherit; font-size:14px; line-height:22px; min-width:0; }
.shinku-tw-settings-header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-bottom:4px; }
.shinku-tw-title { display:flex; align-items:center; gap:8px; margin:0; min-height:28px; font-size:16px; line-height:24px; font-weight:500; }
.shinku-tw-meta { color:var(--dsw-alias-label-tertiary); font-size:12px; line-height:18px; overflow-wrap:anywhere; }
.shinku-tw-tokens { font-family:var(--ds-font-family-code); }
.shinku-tw-setting-row { display:grid; grid-template-columns:minmax(0,1fr) minmax(220px,320px); align-items:center; gap:16px; padding:16px 0; border-bottom:0.5px solid var(--dsw-alias-border-l2); }
.shinku-tw-setting-row-last { border-bottom:0; }
.shinku-tw-row-label { display:flex; flex-direction:column; gap:2px; min-width:0; }
.shinku-tw-picker { display:flex; width:100%; min-width:0; }
.shinku-tw-picker > .shinku-tw-trigger { width:100%; height:32px; justify-content:space-between; padding:0 8px; border:0.5px solid var(--dsw-alias-border-l4); border-radius:var(--dsw-radius-md); box-shadow:none; font-size:14px; line-height:22px; }
.shinku-tw-picker > .shinku-tw-trigger[aria-expanded="true"] { border-color:var(--dsw-alias-state-business-primary); }
.shinku-tw-trigger { min-width:0; max-width:100%; }
.shinku-tw-trigger > span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.shinku-tw-trigger > svg { flex:none; }
button.shinku-tw-secondary { border:0; background:var(--dsw-alias-bg-module-platform); color:var(--dsw-alias-label-primary); box-shadow:inset 0 0 0 var(--dsh-hairline-width,0.5px) var(--dsh-button-outline-color,var(--dsw-alias-border-l4)); }
@media(hover:hover) {
  button.shinku-tw-secondary:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover); }
}
.shinku-tw-preset-item { display:flex; flex-direction:column; gap:2px; min-width:0; }
.shinku-tw-preview { font-family:var(--ds-font-family-code); font-size:13px; line-height:20px; color:var(--dsw-alias-label-secondary); overflow-wrap:anywhere; }
.shinku-tw-settings-footer { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; padding-top:16px; border-top:0.5px solid var(--dsw-alias-border-l2); }
.shinku-tw-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin:0; }
.shinku-tw-error { display:flex; align-items:center; gap:8px; margin:8px 0 0; color:var(--dsw-alias-label-error); font-size:13px; line-height:20px; overflow-wrap:anywhere; }
@media(max-width:480px) {
  .shinku-tw-setting-row { grid-template-columns:minmax(0,1fr); gap:8px; }
}
`;

const PRESET_LABEL_KEYS: Record<PathTemplatePreset["id"], LocaleKey> = {
  documents: "presetDocuments",
  "documents-dated": "presetDocumentsDated",
  desktop: "presetDesktop",
  tmpdir: "presetTmpdir",
};

export function TempWorkspaceSettingsPage({ form, t }: SettingsPageProps) {
  const inputId = useId();
  const snapshot = useSyncExternalStore(
    (listener) => form.subscribe(listener),
    () => form.getSnapshot(),
  );
  const saved = normalizeTemplate(snapshot.value?.pathTemplate ?? "") || DEFAULT_PATH_TEMPLATE;
  const [draft, setDraft] = useState(saved);
  const [menuOpen, setMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setDraft(saved);
  }, [saved]);

  const normalizedDraft = normalizeTemplate(draft);
  const matchedPreset = PRESET_TEMPLATES.find((preset) => preset.template === normalizedDraft);
  const dirty = normalizedDraft !== saved;
  const valid = isValidTemplate(draft);
  const readOnly = snapshot.status === "ready" && !snapshot.writable;
  const disabled = saving || readOnly;

  const commit = async (nextValue: string) => {
    const cleaned = normalizeTemplate(nextValue);
    if (!isValidTemplate(cleaned)) {
      setError(t("invalidTemplate"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      const ok = await form.set("pathTemplate", cleaned);
      if (!ok) {
        setError(t("saveFailed"));
        return;
      }
      setDraft(cleaned);
    } catch {
      setError(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="shinku-tw" aria-label={t("title")}>
      <header className="shinku-tw-settings-header">
        <h2 className="shinku-tw-title">
          <IconFolderOpenOutlineRegular size={16} />
          {t("title")}
        </h2>
        {readOnly ? <span className="shinku-tw-meta">{t("readOnly")}</span> : null}
      </header>

      {error ? (
        <div role="alert" className="shinku-tw-error">
          {error}
        </div>
      ) : null}

      <div className="shinku-tw-setting-row">
        <span>{t("preset")}</span>
        <Menu
          open={menuOpen && !disabled}
          portal
          autoFocus
          minWidthFromAnchor
          className="shinku-tw-picker"
          selectedId={matchedPreset ? matchedPreset.id : "custom"}
          anchor={
            <Button
              size="sm"
              variant="outline"
              className="shinku-tw-trigger shinku-tw-secondary"
              aria-label={t("preset")}
              aria-haspopup="menu"
              aria-expanded={menuOpen && !disabled}
              disabled={disabled}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span>{matchedPreset ? t(PRESET_LABEL_KEYS[matchedPreset.id]) : t("presetCustom")}</span>
              <IconChevronDownOutlineRegular size={14} />
            </Button>
          }
          items={[
            ...PRESET_TEMPLATES.map((preset) => ({
              id: preset.id,
              label: (
                <span className="shinku-tw-preset-item">
                  <span>{t(PRESET_LABEL_KEYS[preset.id])}</span>
                  <span className="shinku-tw-meta shinku-tw-tokens">{preset.template}</span>
                </span>
              ),
            })),
            ...(matchedPreset ? [] : [{ id: "custom", label: t("presetCustom"), disabled: true }]),
          ]}
          onClose={() => setMenuOpen(false)}
          onSelect={(id) => {
            setMenuOpen(false);
            const selected = PRESET_TEMPLATES.find((preset) => preset.id === id);
            if (!selected) return;
            setDraft(selected.template);
            if (error) setError("");
          }}
        />
      </div>

      <label className="shinku-tw-setting-row" htmlFor={inputId}>
        <span className="shinku-tw-row-label">
          <span>{t("template")}</span>
          <span className="shinku-tw-meta shinku-tw-tokens">
            ~ · {"{id}"} · {"{date}"} · {"{tmpdir}"}
          </span>
        </span>
        <Input
          id={inputId}
          value={draft}
          placeholder={DEFAULT_PATH_TEMPLATE}
          disabled={disabled}
          onChange={(event) => {
            setDraft(event.target.value);
            if (error) setError("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && dirty && valid && !disabled) {
              event.preventDefault();
              void commit(draft);
            }
          }}
        />
      </label>

      <div className="shinku-tw-setting-row shinku-tw-setting-row-last">
        <span>{t("preview")}</span>
        <code className="shinku-tw-preview">{previewTemplate(draft)}</code>
      </div>

      <div className="shinku-tw-settings-footer">
        <div>
          <Button
            size="sm"
            variant="outline"
            className="shinku-tw-secondary"
            icon={<IconRefreshOutlineRegular size={14} />}
            disabled={disabled || (saved === DEFAULT_PATH_TEMPLATE && normalizedDraft === DEFAULT_PATH_TEMPLATE)}
            onClick={() => {
              setDraft(DEFAULT_PATH_TEMPLATE);
              void commit(DEFAULT_PATH_TEMPLATE);
            }}
          >
            {t("reset")}
          </Button>
        </div>
        <div className="shinku-tw-actions">
          <Button
            size="sm"
            variant="primary"
            disabled={disabled || !dirty || !valid}
            onClick={() => {
              void commit(draft);
            }}
          >
            {saving ? t("saving") : t("save")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="shinku-tw-secondary"
            disabled={disabled || !dirty}
            onClick={() => {
              setDraft(saved);
              setError("");
            }}
          >
            {t("cancel")}
          </Button>
        </div>
      </div>
    </section>
  );
}
