import type { RenderConfigScreenCtx } from 'datocms-plugin-sdk';
import Button from 'datocms-react-ui/Button';
import Canvas from 'datocms-react-ui/Canvas';
import FieldWrapper from 'datocms-react-ui/FieldWrapper';
import SelectInput from 'datocms-react-ui/SelectInput';
import { useMemo, useState } from 'react';
import { readPluginSettings } from '../data/pluginSettings';
import { errorMessage } from '../utils/errorMessage';
import styles from './ConfigScreen.module.css';

type Option = { label: string; value: string };

export default function ConfigScreen({ ctx }: { ctx: RenderConfigScreenCtx }) {
  const canEdit = ctx.currentRole.meta.final_permissions.can_edit_schema;

  const allOptions = useMemo<Option[]>(
    () =>
      Object.values(ctx.itemTypes)
        .filter((m): m is NonNullable<typeof m> => m !== undefined && !m.attributes.modular_block)
        .map((m) => ({ label: m.attributes.name, value: m.attributes.api_key }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [ctx.itemTypes],
  );

  const existing = useMemo(() => new Set(allOptions.map((o) => o.value)), [allOptions]);
  const saved = readPluginSettings(ctx.plugin.attributes.parameters);

  const [excluded, setExcluded] = useState<string[]>(
    saved.excludedModelApiKeys.filter((k) => existing.has(k)),
  );
  const [starting, setStarting] = useState<string[]>(() => {
    const ex = new Set(saved.excludedModelApiKeys);
    return saved.startingModelApiKeys.filter((k) => existing.has(k) && !ex.has(k));
  });
  const [saving, setSaving] = useState(false);

  const startingOptions = allOptions.filter((o) => !excluded.includes(o.value));

  async function save() {
    setSaving(true);
    try {
      await ctx.updatePluginParameters({
        ...(ctx.plugin.attributes.parameters ?? {}),
        startingModelApiKeys: starting,
        excludedModelApiKeys: excluded,
      });
      await ctx.notice('Settings saved.');
    } catch (error) {
      await ctx.alert(`Settings could not be saved: ${errorMessage(error)}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Canvas ctx={ctx}>
      <div className={styles.root}>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            if (canEdit) void save();
          }}
        >
          <FieldWrapper
            id="excludedModels"
            label="Excluded models"
            hint="Never loaded nor shown in Grafo. The migrations model is excluded by default."
          >
            <SelectInput
              name="excludedModels"
              multiple
              value={excluded}
              onChange={(next) => {
                const keys = next ?? [];
                setExcluded(keys);
                setStarting((s) => s.filter((k) => !keys.includes(k)));
              }}
              disabled={!canEdit}
              options={allOptions}
              menuPlacement="auto"
            />
          </FieldWrapper>
          <FieldWrapper
            id="startingModels"
            label="Starting models"
            hint="Grafo opens with these models selected and shows their linked records as context. Leave empty to start with every model."
          >
            <SelectInput
              name="startingModels"
              multiple
              value={starting}
              onChange={(next) => setStarting(next ?? [])}
              disabled={!canEdit}
              options={startingOptions}
              menuPlacement="auto"
            />
          </FieldWrapper>
          {canEdit ? (
            <Button submit tone="primary" label="Save" busy={saving} />
          ) : (
            <p className={styles.note}>Only roles that can edit the schema can change these settings.</p>
          )}
        </form>
      </div>
    </Canvas>
  );
}
