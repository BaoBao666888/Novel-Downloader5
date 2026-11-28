import type { InstalledExtension } from './studio';

export function readAiModels(extension?: InstalledExtension) {
  const schema = extension?.config_schema?.model as { values?: unknown; default?: unknown } | undefined;
  const values = Array.isArray(schema?.values)
    ? [...new Set(schema.values.filter((model): model is string => typeof model === 'string' && Boolean(model.trim())))]
    : [];
  const saved = extension?.dynamic_config?.model ?? extension?.user_config?.model ?? schema?.default;
  return { values, initial: typeof saved === 'string' && values.includes(saved) ? saved : (values[0] ?? '') };
}
