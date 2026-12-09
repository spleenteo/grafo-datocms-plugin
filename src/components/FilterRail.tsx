import Button from 'datocms-react-ui/Button';
import { DisclosureChevron } from 'datocms-react-ui/Chevron';
import FieldWrapper from 'datocms-react-ui/FieldWrapper';
import RawButton from 'datocms-react-ui/RawButton';
import SegmentedControl from 'datocms-react-ui/SegmentedControl';
import StringInput from 'datocms-react-ui/StringInput';
import SwitchInput from 'datocms-react-ui/SwitchInput';
import Tooltip from 'datocms-react-ui/Tooltip';
import { memo, useMemo, useState, type KeyboardEvent } from 'react';
import { fieldStats, linksInto } from '../data/fieldStats';
import { normalizeForSearch, orderModels, withoutLeadingSymbols, type ModelSort } from '../data/modelList';
import { fieldLabel, fieldTitle } from '../data/types';
import { allFilters, type Filters } from '../data/filterGraph';
import type { Graph, NodeStatus } from '../data/types';
import { NODE_STATUSES } from '../data/types';
import { modelColor } from '../graph/modelColor';
import { STATUS_LABEL } from './labels';
import styles from './FilterRail.module.css';

interface Props {
  graph: Graph;
  colorIndex: number[];
  filters: Filters;
  onChange: (update: (prev: Filters) => Filters) => void;
  resetFilters: () => Filters;
  onHelp: () => void;
}

// Rows shown before "Show all"; a list only a few rows longer is shown whole.
const MODEL_ROWS = 10;
const MODEL_ROWS_SLACK = 3;
const FIELD_SEARCH_MIN = 10;
const SORT_KEY = 'grafo:modelSort:v1';

function readSort(): ModelSort {
  try {
    return localStorage.getItem(SORT_KEY) === 'name' ? 'name' : 'count';
  } catch {
    return 'count';
  }
}

const DIRECTIONS: { value: Filters['direction']; label: string }[] = [
  { value: 'both', label: 'Both' },
  { value: 'out', label: 'Out' },
  { value: 'in', label: 'In' },
];

function toggled<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

function GroupHeader({
  title,
  onAll,
  onNone,
  isCollapsed,
  onToggleCollapse,
}: {
  title: string;
  onAll: () => void;
  onNone: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  return (
    <div className={styles.header}>
      {onToggleCollapse ? (
        <RawButton
          className={styles.collapse}
          expandable={{ open: !isCollapsed }}
          onClick={onToggleCollapse}
        >
          <DisclosureChevron open={!isCollapsed} />
          {title}
        </RawButton>
      ) : (
        <span>{title}</span>
      )}
      <span className={styles.headerActions}>
        <Button size="micro" label="All" onClick={onAll} />
        <Button size="micro" label="None" onClick={onNone} />
      </span>
    </div>
  );
}

// Column header that sorts the list: name ascending, records descending.
function SortHeader({
  label,
  sort,
  current,
  onSort,
}: {
  label: string;
  sort: ModelSort;
  current: ModelSort;
  onSort: (sort: ModelSort) => void;
}) {
  const isActive = sort === current;
  return (
    <Button
      tone="ghost"
      size="micro"
      label={
        <>
          {label}
          {isActive && <span aria-hidden="true">{sort === 'name' ? ' ↑' : ' ↓'}</span>}
        </>
      }
      pressed={isActive}
      onClick={() => onSort(sort)}
    />
  );
}

// Up to two model names, then a count of the rest; the tooltip lists them all.
function targetHint(names: readonly string[]): string {
  return names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
}

function FilterRail({ graph, colorIndex, filters, onChange, resetFilters, onHelp }: Props) {
  const set = (patch: Partial<Filters>) => onChange((prev) => ({ ...prev, ...patch }));
  const toggleIndex = (key: 'models' | 'fields', value: number) =>
    onChange((prev) => ({ ...prev, [key]: toggled(prev[key], value) }));
  const toggleStatus = (value: NodeStatus) =>
    onChange((prev) => ({ ...prev, statuses: toggled(prev.statuses, value) }));

  const [sort, setSort] = useState<ModelSort>(readSort);
  const [query, setQuery] = useState('');
  const [showsAll, setShowsAll] = useState(false);
  const hasListControls = graph.models.length > MODEL_ROWS;
  const modelOrder = useMemo(
    () => orderModels(graph.models, sort, hasListControls ? query : ''),
    [graph, sort, query, hasListControls],
  );
  // Collapsed: the first rows plus every enabled model further down, so a
  // filter that is on never hides behind "Show all".
  const collapsed = useMemo(
    () => modelOrder.filter((m, i) => i < MODEL_ROWS || filters.models.has(m)),
    [modelOrder, filters.models],
  );
  const hiddenCount = modelOrder.length - collapsed.length;
  const canTruncate = !query.trim() && hiddenCount > MODEL_ROWS_SLACK;
  const isTruncated = canTruncate && !showsAll;
  const shownModels = isTruncated ? collapsed : modelOrder;
  const changeSort = (next: ModelSort) => {
    setSort(next);
    try {
      localStorage.setItem(SORT_KEY, next);
    } catch {
      // Private mode or blocked storage: the choice just lasts for this page.
    }
  };
  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Keep the workspace Escape and shortcuts out of the input.
    event.stopPropagation();
    if (event.key === 'Escape') setQuery('');
  };
  const statusCounts = useMemo(() => {
    const counts: Record<NodeStatus, number> = { published: 0, updated: 0, draft: 0 };
    for (const n of graph.nodes) counts[n.status] += 1;
    return counts;
  }, [graph]);
  const [fieldQuery, setFieldQuery] = useState('');
  const [fieldsCollapsed, setFieldsCollapsed] = useState(false);
  const { counts: fieldCounts, targets: fieldTargets } = useMemo(() => fieldStats(graph), [graph]);
  // Fields of the enabled models, grouped by model in the models list's order;
  // with relations outside the selection shown (both or in), also the fields of
  // other models that link into it, in groups marked `isOutside`.
  const fieldGroups = useMemo(() => {
    const showsIncoming = filters.showsOutside && filters.direction !== 'out';
    const byModel = new Map<number, number[]>();
    graph.fields.forEach((f, i) => {
      const isListed =
        filters.models.has(f.model) ||
        (showsIncoming && linksInto(fieldTargets[i], filters.models));
      if (!isListed) return;
      byModel.set(f.model, [...(byModel.get(f.model) ?? []), i]);
    });
    const byRelations = (a: number, b: number) =>
      fieldCounts[b] - fieldCounts[a] ||
      graph.fields[a].label.localeCompare(graph.fields[b].label);
    const groups = orderModels(graph.models, sort, '')
      .filter((m) => byModel.has(m))
      .map((model) => ({
        model,
        isOutside: !filters.models.has(model),
        fields: byModel.get(model)!.sort(byRelations),
      }));
    return [...groups.filter((g) => !g.isOutside), ...groups.filter((g) => g.isOutside)];
  }, [graph, filters.models, filters.showsOutside, filters.direction, sort, fieldCounts, fieldTargets]);
  const hasFieldSearch = fieldGroups.reduce((n, g) => n + g.fields.length, 0) > FIELD_SEARCH_MIN;
  const listedGroups = useMemo(() => {
    const needle = normalizeForSearch(hasFieldSearch ? fieldQuery.trim() : '');
    if (!needle) return fieldGroups;
    return fieldGroups
      .map(({ model, isOutside, fields }) => ({
        model,
        isOutside,
        fields: fields.filter((i) =>
          [graph.fields[i].label, graph.fields[i].apiKey, graph.models[model].name].some((text) =>
            normalizeForSearch(text).includes(needle),
          ),
        ),
      }))
      .filter((g) => g.fields.length > 0);
  }, [graph, fieldGroups, fieldQuery, hasFieldSearch]);
  const listedFields = listedGroups.flatMap((g) => g.fields);
  // Target model names without their leading emoji, as the hint is small. A
  // field of an outside model only matters for the selected models it links to.
  const targetNames = (targets: ReadonlySet<number>, isOutside: boolean) =>
    [...targets]
      .filter((m) => !isOutside || filters.models.has(m))
      .map((m) => withoutLeadingSymbols(graph.models[m].name))
      .sort();
  const onFieldSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === 'Escape') setFieldQuery('');
  };

  return (
    <aside className={styles.rail}>
      <section className={styles.section}>
        <GroupHeader
          title="Models"
          onAll={() => set({ models: allFilters(graph).models })}
          onNone={() => set({ models: new Set() })}
        />
        {hasListControls && (
          <>
            <StringInput
              id="grafo-model-search"
              name="grafo-model-search"
              placeholder="Search models"
              aria-label="Search models"
              value={query}
              onChange={(next) => setQuery(next ?? '')}
              onKeyDown={onSearchKeyDown}
            />
          </>
        )}
        <div className={styles.models}>
          {hasListControls && (
            <div className={styles.columns}>
              <SortHeader label="Model" sort="name" current={sort} onSort={changeSort} />
              <SortHeader label="Records" sort="count" current={sort} onSort={changeSort} />
            </div>
          )}
          {modelOrder.length === 0 && <p className={styles.empty}>No models match</p>}
          {shownModels.map((m) => {
            const isOn = filters.models.has(m);
            return (
              <div
                key={m}
                className={`${styles.model} ${isOn ? styles.on : styles.off}`}
                role="button"
                tabIndex={0}
                aria-pressed={isOn}
                onClick={() => toggleIndex('models', m)}
                onDoubleClick={() => set({ models: new Set([m]) })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleIndex('models', m);
                  }
                }}
              >
                <span className={styles.dot} style={{ background: modelColor(colorIndex[m]) }} />
                <span className={styles.modelName}>{graph.models[m].name}</span>
                <span className={styles.count}>{graph.models[m].count}</span>
              </div>
            );
          })}
        </div>
        {canTruncate && (
          <Button
            size="micro"
            label={isTruncated ? `Show all (${modelOrder.length})` : 'Show fewer'}
            onClick={() => setShowsAll(isTruncated)}
          />
        )}
      </section>

      <section className={styles.section}>
        <GroupHeader
          title="Status"
          onAll={() => set({ statuses: allFilters(graph).statuses })}
          onNone={() => set({ statuses: new Set() })}
        />
        <div className={styles.chips}>
          {NODE_STATUSES.map((status) => (
            <Tooltip key={status} label={`${statusCounts[status]} records`}>
              <Button
                tone="soft"
                size="micro"
                label={STATUS_LABEL[status]}
                pressed={filters.statuses.has(status)}
                onClick={() => toggleStatus(status)}
              />
            </Tooltip>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <GroupHeader
          title="Relation fields"
          isCollapsed={fieldsCollapsed}
          onToggleCollapse={() => setFieldsCollapsed((c) => !c)}
          onAll={() =>
            set({ fields: new Set([...filters.fields, ...listedFields]) })
          }
          onNone={() => {
            const listed = new Set(listedFields);
            set({ fields: new Set([...filters.fields].filter((i) => !listed.has(i))) });
          }}
        />
        {!fieldsCollapsed && hasFieldSearch && (
          <StringInput
            id="grafo-field-search"
            name="grafo-field-search"
            placeholder="Search fields"
            aria-label="Search fields"
            value={fieldQuery}
            onChange={(next) => setFieldQuery(next ?? '')}
            onKeyDown={onFieldSearchKeyDown}
          />
        )}
        {!fieldsCollapsed && listedGroups.length === 0 && (
          <p className={styles.empty}>
            {fieldGroups.length === 0
              ? 'No relation fields for the selected models'
              : 'No fields match'}
          </p>
        )}
        {!fieldsCollapsed &&
          listedGroups.map(({ model, isOutside, fields }, i) => (
            <div key={model} className={styles.fieldGroup}>
              {isOutside && !listedGroups[i - 1]?.isOutside && (
                <p className={styles.outsideLabel}>Linking into the selection</p>
              )}
              <div className={`${styles.groupLabel} ${isOutside ? styles.groupOutside : ''}`}>
                <span className={styles.dot} style={{ background: modelColor(colorIndex[model]) }} />
                <span className={styles.modelName}>{graph.models[model].name}</span>
              </div>
              <div className={styles.chips}>
                {fields.map((index) => {
                  const field = graph.fields[index];
                  const isOn = filters.fields.has(index);
                  const targets = targetNames(fieldTargets[index], isOutside);
                  return (
                    <Tooltip
                      key={index}
                      label={`${fieldTitle(field, graph)} → ${targets.join(', ')} · ${field.apiKey} · ${fieldCounts[index]} relations`}
                    >
                      <Button
                        tone="soft"
                        size="micro"
                        label={
                          <>
                            {fieldLabel(field)}
                            <span className={styles.chipTarget}>
                              {' → '}
                              {targetHint(targets)}
                            </span>
                          </>
                        }
                        pressed={isOn}
                        onClick={() => toggleIndex('fields', index)}
                      />
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          ))}
      </section>

      <section className={styles.section}>
        <FieldWrapper
          id="grafo-outside"
          container={{ className: styles.switchField }}
          hint={
            filters.showsOutside && filters.models.size === graph.models.length
              ? 'All models are selected: nothing is outside the selection.'
              : undefined
          }
        >
          <SwitchInput
            name="grafo-outside"
            label="Relations outside selection"
            value={filters.showsOutside}
            onChange={(showsOutside) => set({ showsOutside: !!showsOutside })}
          />
        </FieldWrapper>
        {filters.showsOutside && (
          <SegmentedControl
            ariaLabel="Direction of the relations outside the selection"
            options={DIRECTIONS}
            value={filters.direction}
            onChange={(direction) => set({ direction })}
          />
        )}
        <FieldWrapper id="grafo-orphans" container={{ className: styles.switchField }}>
          <SwitchInput
            name="grafo-orphans"
            label="Hide orphans"
            value={filters.hidesOrphans}
            onChange={(hidesOrphans) => set({ hidesOrphans: !!hidesOrphans })}
          />
        </FieldWrapper>
      </section>

      <div className={styles.actions}>
        <Button size="small" label="Reset filters" onClick={() => onChange(() => resetFilters())} />
        <Button size="small" label="Help" onClick={onHelp} />
      </div>
    </aside>
  );
}

export default memo(FilterRail);
