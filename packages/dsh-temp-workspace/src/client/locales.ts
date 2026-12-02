/** Concise bilingual UI copy for temporary workspace settings. */

export const en = {
  title: "Temporary workspace",
  preset: "Preset",
  presetCustom: "Custom",
  presetDocuments: "Documents",
  presetDocumentsDated: "Documents (dated)",
  presetDesktop: "Desktop",
  presetTmpdir: "System temp",
  template: "Path template",
  preview: "Example",
  save: "Save",
  saving: "Saving…",
  cancel: "Cancel",
  reset: "Reset to default",
  readOnly: "Read only",
  invalidTemplate: "Enter a path template",
  saveFailed: "Could not save",
} as const;

export type LocaleKey = keyof typeof en;
export type T = (key: LocaleKey) => string;

export const zh: Record<LocaleKey, string> = {
  title: "临时工作区",
  preset: "预设",
  presetCustom: "自定义",
  presetDocuments: "Documents",
  presetDocumentsDated: "Documents（含日期）",
  presetDesktop: "桌面",
  presetTmpdir: "系统临时目录",
  template: "路径模板",
  preview: "示例",
  save: "保存",
  saving: "保存中…",
  cancel: "取消",
  reset: "恢复默认",
  readOnly: "只读",
  invalidTemplate: "请输入路径模板",
  saveFailed: "保存失败",
};
