import type { RenderPageCtx } from 'datocms-plugin-sdk';
import Button from 'datocms-react-ui/Button';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { expandAround } from '../data/expandAround';
import { filterGraph, type Filters } from '../data/filterGraph';
import { isLargeGraph, startingFilters } from '../data/startingFilters';
import { deserializeFilters, serializeFilters, startingKeyOf } from '../data/storedFilters';
import { reconcileFilters, reconcileSelection } from '../data/reconcileView';
import { nodeIndexById } from '../data/relationsOf';
import type { Graph } from '../data/types';
import { autoDistance } from '../graph/autoDistance';
import { recordEditPath } from '../graph/recordEditPath';
import { orderModels } from '../data/modelList';
import { searchTitles } from '../data/searchTitles';
import type { LabelMode } from '../graph/renderGraph';
import { prepareSimulation } from '../graph/prepareSimulation';
import CanvasControls, { type SearchResults } from './CanvasControls';
import FilterRail from './FilterRail';
import GraphView, { type GraphViewHandle } from './GraphView';
import Inspector from './Inspector';
import { createCreatorResolver } from './creatorName';
import styles from './GraphWorkspace.module.css';

interface Props {
  graph: Graph;
  requestCount: number;
  isRefreshing: boolean;
  refreshError: string | null;
  onReload: () => void;
  startingModelApiKeys: string[];
  /** localStorage key for this site, environment and user; null disables remembering. */
  storageKey: string | null;
  ctx: RenderPageCtx;
}

/** Results listed under the search field when it reaches every record. */
const MAX_RESULTS = 8;
const MAX_MODEL_RESULTS = 3;

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  );
}

export default function GraphWorkspace({
  graph,
  requestCount,
  isRefreshing,
  refreshError,
  onReload,
  startingModelApiKeys,
  storageKey,
  ctx,
}: Props) {
  const [storedFilters, setFilters] = useState(() => {
    const startingKey = startingKeyOf(startingModelApiKeys);
    try {
      const raw = storageKey === null ? null : window.localStorage.getItem(storageKey);
      if (raw !== null) {
        const restored = deserializeFilters(graph, JSON.parse(raw), startingKey);
        if (restored) return restored;
      }
    } catch {
      // Blocked or partitioned storage, or unparsable JSON: start from the configured models.
    }
    return startingFilters(graph, startingModelApiKeys);
  });
  const startingKeysRef = useRef(startingModelApiKeys);
  useEffect(() => {
    startingKeysRef.current = startingModelApiKeys;
  }, [startingModelApiKeys]);
  // A refreshed graph re-indexes models and fields: remap the filters in this
  // same render, so `filterGraph` never pairs the new graph with old indexes.
  const [prevGraph, setPrevGraph] = useState(graph);
  const { filters, isRemap } = reconcileFilters(prevGraph, graph, storedFilters);
  if (isRemap) {
    setPrevGraph(graph);
    setFilters(filters);
  }
  // Remember the filters. At the starting filters the key is removed instead,
  // so "Reset filters" forgets what was stored and a plain visit stores nothing.
  useEffect(() => {
    if (storageKey === null) return;
    try {
      const startingKey = startingKeyOf(startingKeysRef.current);
      const json = JSON.stringify(serializeFilters(graph, filters, startingKey));
      const atStart = JSON.stringify(
        serializeFilters(graph, startingFilters(graph, startingKeysRef.current), startingKey),
      );
      if (json === atStart) window.localStorage.removeItem(storageKey);
      else window.localStorage.setItem(storageKey, json);
    } catch {
      // Blocked storage: filters just aren't remembered.
    }
  }, [graph, filters, storageKey]);
  const data = useMemo(() => prepareSimulation(graph), [graph]);
  const filtered = useMemo(() => filterGraph(graph, filters), [graph, filters]);
  const modelName = useCallback(
    (model: number) => graph.models[model]?.name ?? '',
    [graph],
  );

  const [rawSelectedId, setSelectedId] = useState<string | null>(null);
  const viewRef = useRef<GraphViewHandle>(null);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const indexById = useMemo(() => nodeIndexById(graph), [graph]);
  // A selection may sit on an expansion node (the user walks from record to
  // record), so it is checked against the filtered set only when the filters
  // change: in this same render, so no frame expands around a stale selection.
  // The remap after a Reload is not a user change: the selection stays while
  // its record is still in the graph, and the expansion recomputes around it.
  const [prevFilters, setPrevFilters] = useState(filters);
  let checkedSelectedId = rawSelectedId;
  if (filters !== prevFilters) {
    setPrevFilters(filters);
    checkedSelectedId = reconcileSelection(rawSelectedId, isRemap, filtered);
    if (checkedSelectedId !== rawSelectedId) setSelectedId(checkedSelectedId);
  }
  // A selection that left the graph (after a reload) counts as none.
  const selectedIndex =
    checkedSelectedId === null ? undefined : indexById.get(checkedSelectedId);
  const selectedId = selectedIndex === undefined ? null : checkedSelectedId;
  // The selected record's own relations join the view; deselect collapses them.
  const visible = useMemo(
    () =>
      selectedIndex === undefined
        ? filtered
        : expandAround(graph, filtered, selectedIndex, filters),
    [graph, filtered, selectedIndex, filters],
  );
  const visibleIds = useMemo(
    () => new Set([...visible.coreIds, ...visible.contextIds]),
    [visible],
  );
  const visibleIdsRef = useRef(visibleIds);
  visibleIdsRef.current = visibleIds;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  // Stage side for the automatic distance, at most once per animation frame.
  // Measured before paint, and the graph mounts only then, so the first
  // layout already runs at the automatic distance (1100 if the stage has no size).
  const stageRef = useRef<HTMLDivElement>(null);
  const [canvasSide, setCanvasSide] = useState<number | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let frame: number | null = null;
    const measure = () => {
      frame = null;
      const side = Math.min(stage.clientWidth, stage.clientHeight);
      setCanvasSide((prev) => (side > 0 ? side : (prev ?? 1100)));
    };
    measure();
    const observer = new ResizeObserver(() => {
      if (frame === null) frame = requestAnimationFrame(measure);
    });
    observer.observe(stage);
    return () => {
      observer.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, []);
  // Auto (default) follows the visible node count and the stage size; the
  // slider switches to manual. A selection's expansion must not move the
  // layout under the focus: while something is selected the automatic value
  // stays at its last unselected one, and recomputes on deselect.
  const [distanceMode, setDistanceMode] = useState<'auto' | 'manual'>('auto');
  const [manualDistance, setManualDistance] = useState(1.6);
  const liveAuto = autoDistance(visibleIds.size, canvasSide ?? 1100);
  const [heldAuto, setHeldAuto] = useState(liveAuto);
  if (selectedId === null && heldAuto !== liveAuto) setHeldAuto(liveAuto);
  const autoValue = selectedId === null ? liveAuto : heldAuto;
  const distance = distanceMode === 'auto' ? autoValue : manualDistance;
  const changeDistance = useCallback((d: number) => {
    setDistanceMode('manual');
    setManualDistance(d);
  }, []);
  const toggleAutoDistance = useCallback(() => {
    if (distanceMode === 'auto') {
      // Keeps the current value: nothing moves until the slider does.
      setManualDistance(autoValue);
      setDistanceMode('manual');
    } else {
      setDistanceMode('auto');
    }
  }, [distanceMode, autoValue]);

  // Every filter change (Reset included) centres the resulting view, even
  // after a user zoom; selection changes keep their own focus behaviour.
  const changeFilters = useCallback((update: (prev: Filters) => Filters) => {
    viewRef.current?.reframe();
    setFilters(update);
  }, []);

  useEffect(() => {
    if (rawSelectedId !== null && selectedId === null) setSelectedId(null);
  }, [rawSelectedId, selectedId]);

  // Every user selection (node click, Enter/Space, search Enter, inspector
  // row) goes through here; null (background click, Esc, close) deselects,
  // and the collapse that follows keeps the camera where it is.
  const selectNode = useCallback((id: string | null) => {
    if (id === null) viewRef.current?.holdView();
    // A record not drawn yet (picked from the search on an empty canvas) has
    // nothing to focus: the expansion's settle frames it, even after a zoom.
    else if (visibleIdsRef.current.has(id)) viewRef.current?.focusOn(id);
    else viewRef.current?.reframe();
    setSelectedId(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || selectedIdRef.current === null) return;
      if (isTextEntry(e.target)) return;
      selectNode(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectNode]);

  const openNode = useCallback(
    (index: number) => {
      const node = graph.nodes[index];
      const { isEnvironmentPrimary, environment, navigateTo } = ctxRef.current;
      navigateTo(
        recordEditPath({
          isEnvironmentPrimary,
          environment,
          itemTypeId: node.itemTypeId,
          itemId: node.id,
        }),
      );
    },
    [graph],
  );
  // Set synchronously on click so a fast double click starts one refresh.
  const reloadStartedRef = useRef(false);
  useEffect(() => {
    if (!isRefreshing) reloadStartedRef.current = false;
  }, [isRefreshing]);
  const resetFilters = useCallback(
    () => startingFilters(graph, startingKeysRef.current),
    [graph],
  );
  const openHelp = useCallback(() => {
    void ctxRef.current.openModal({ id: 'help', title: 'Grafo help', width: 'm', initialHeight: 480 });
  }, []);
  const reload = useCallback(() => {
    if (reloadStartedRef.current) return;
    reloadStartedRef.current = true;
    onReload();
  }, [onReload]);

  const [query, setQuery] = useState('');
  const [labelMode, setLabelMode] = useState<LabelMode>('smart');
  const resolveCreatorName = useMemo(
    () => createCreatorResolver(() => ctxRef.current),
    [],
  );
  // With nothing on the canvas the search reaches every record, so the editor
  // can start the view from a record found; otherwise it stays on what is shown.
  const isCanvasEmpty = visibleIds.size === 0;
  // An empty canvas because of "Hide orphans" alone says so, with a way out:
  // the records that would come back with the filter off.
  const hiddenOrphanCount = useMemo(() => {
    if (!isCanvasEmpty || !filters.hidesOrphans) return 0;
    return filterGraph(graph, { ...filters, hidesOrphans: false }).coreIds.size;
  }, [isCanvasEmpty, graph, filters]);
  const showOrphans = useCallback(
    () => changeFilters((prev) => ({ ...prev, hidesOrphans: false })),
    [changeFilters],
  );
  const matches = useMemo(
    () => searchTitles(graph, isCanvasEmpty ? null : visibleIds, query),
    [graph, isCanvasEmpty, visibleIds, query],
  );
  const results = useMemo((): SearchResults | null => {
    if (!isCanvasEmpty) return null;
    const records = matches.slice(0, MAX_RESULTS).map((id) => {
      const node = graph.nodes[indexById.get(id) ?? 0];
      return { id, title: node.title, modelName: modelName(node.model) };
    });
    // Models first: picking one draws it whole, a wider start than one record.
    const models = query.trim()
      ? orderModels(graph.models, 'count', query)
          .slice(0, MAX_MODEL_RESULTS)
          .map((index) => ({ index, name: graph.models[index].name, count: graph.models[index].count }))
      : [];
    return { models, records, recordCount: matches.length };
  }, [isCanvasEmpty, matches, graph, indexById, modelName, query]);
  const pickModel = useCallback(
    (model: number) => {
      setQuery('');
      changeFilters((prev) => ({ ...prev, models: new Set([model]) }));
    },
    [changeFilters],
  );
  const matchIds = useMemo(() => new Set(matches), [matches]);
  const jumpToFirstMatch = useCallback(() => {
    const first = matches[0];
    const firstModel = results?.models[0];
    if (first !== undefined) selectNode(first);
    else if (firstModel !== undefined) pickModel(firstModel.index);
  }, [matches, results, selectNode, pickModel]);

  const contextCount = visible.contextIds.size;
  const stats =
    `${visible.coreIds.size} of ${graph.nodes.length} records` +
    (contextCount > 0 ? ` (+${contextCount} related)` : '') +
    ` · ${visible.edgeIndexes.length} relations · ${requestCount} API ${requestCount === 1 ? 'call' : 'calls'}` +
    (isRefreshing ? ' · Reloading…' : refreshError ? ` · Reload failed: ${refreshError}` : '');

  return (
    <div className={styles.workspace}>
      <FilterRail
        graph={graph}
        colorIndex={data.colorIndex}
        filters={filters}
        onChange={changeFilters}
        resetFilters={resetFilters}
        onHelp={openHelp}
      />
      <div ref={stageRef} className={styles.stage}>
        {canvasSide !== null && (
          <GraphView
            ref={viewRef}
            data={data}
            visible={visible}
            selectedId={selectedId}
            labelMode={labelMode}
            matchIds={matchIds}
            distance={distance}
            modelName={modelName}
            onSelect={selectNode}
          />
        )}
        <CanvasControls
          query={query}
          onQueryChange={setQuery}
          onSearchEnter={jumpToFirstMatch}
          matchCount={matches.length}
          results={results}
          onPickResult={selectNode}
          onPickModel={pickModel}
          centerIntro={
            isCanvasEmpty && hiddenOrphanCount > 0 ? (
              <>
                <p>
                  <strong>
                    {hiddenOrphanCount} {hiddenOrphanCount === 1 ? 'record' : 'records'}
                  </strong>{' '}
                  hidden by "Hide orphans": none of them has a relation
                </p>
                <p>
                  <Button size="small" label="Show orphans" onClick={showOrphans} />
                </p>
              </>
            ) : isCanvasEmpty ? (
              <>
                <p>
                  {isLargeGraph(graph) ? (
                    <>
                      <strong>{graph.nodes.length} records</strong> · too many to draw at once
                    </>
                  ) : (
                    'Nothing matches the filters'
                  )}
                </p>
                <p>Search a record or a model to start, or pick models in the rail.</p>
              </>
            ) : null
          }
          focusSearchOnMount={isCanvasEmpty}
          labelMode={labelMode}
          onLabelModeChange={setLabelMode}
          distance={distance}
          onDistanceChange={changeDistance}
          isAutoDistance={distanceMode === 'auto'}
          onAutoDistanceToggle={toggleAutoDistance}
          onZoomIn={() => viewRef.current?.zoomBy(1.35)}
          onZoomOut={() => viewRef.current?.zoomBy(1 / 1.35)}
          onFit={() => viewRef.current?.fit()}
          onRelayout={() => viewRef.current?.relayout()}
          stats={stats}
          statsTitle="Content Management API calls for the last load, retries included"
          onReload={reload}
          isReloadDisabled={isRefreshing}
        />
      </div>
      <Inspector
        graph={graph}
        nodeIndex={selectedId === null ? null : (indexById.get(selectedId) ?? null)}
        visibleIds={visibleIds}
        colorIndex={data.colorIndex}
        onSelectNode={selectNode}
        onOpenNode={openNode}
        onClose={() => selectNode(null)}
        locale={ctx.ui.locale}
        resolveCreatorName={resolveCreatorName}
      />
    </div>
  );
}
