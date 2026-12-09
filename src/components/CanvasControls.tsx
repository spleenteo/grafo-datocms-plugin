import Button from 'datocms-react-ui/Button';
import EntityRow from 'datocms-react-ui/EntityRow';
import RangeInput from 'datocms-react-ui/RangeInput';
import RowList from 'datocms-react-ui/RowList';
import SegmentedControl from 'datocms-react-ui/SegmentedControl';
import StringInput from 'datocms-react-ui/StringInput';
import Tooltip from 'datocms-react-ui/Tooltip';
import { useEffect, useRef, type ComponentProps, type KeyboardEvent, type ReactNode } from 'react';
import type { LabelMode } from '../graph/renderGraph';
import styles from './CanvasControls.module.css';

// react-ui 3 ships no icons: the icon-only buttons take these SVGs.
function Icon({ children, ...props }: ComponentProps<'svg'>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

const PlusIcon = (props: ComponentProps<'svg'>) => (
  <Icon {...props}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </Icon>
);
const MinusIcon = (props: ComponentProps<'svg'>) => (
  <Icon {...props}>
    <path d="M5 12h14" />
  </Icon>
);
const FrameIcon = (props: ComponentProps<'svg'>) => (
  <Icon {...props}>
    <path d="M4 9V4h5" />
    <path d="M15 4h5v5" />
    <path d="M20 15v5h-5" />
    <path d="M9 20H4v-5" />
  </Icon>
);
const ShuffleIcon = (props: ComponentProps<'svg'>) => (
  <Icon {...props}>
    <path d="M16 3h5v5" />
    <path d="M4 20L21 3" />
    <path d="M21 16v5h-5" />
    <path d="M15 15l6 6" />
    <path d="M4 4l5 5" />
  </Icon>
);

export interface SearchResults {
  models: { index: number; name: string; count: number }[];
  records: { id: string; title: string; modelName: string }[];
  /** Matching records, listed or not. */
  recordCount: number;
}

interface Props {
  query: string;
  onQueryChange: (query: string) => void;
  onSearchEnter: () => void;
  matchCount: number;
  /** Matches to pick from, shown under the search when it reaches every record; null: none. */
  results: SearchResults | null;
  onPickResult: (id: string) => void;
  onPickModel: (model: number) => void;
  /** Shown above the search, which then sits in the middle of the canvas (empty canvas). */
  centerIntro: ReactNode | null;
  /** Focus the search field once, when the controls mount. */
  focusSearchOnMount: boolean;
  labelMode: LabelMode;
  onLabelModeChange: (mode: LabelMode) => void;
  distance: number;
  onDistanceChange: (distance: number) => void;
  isAutoDistance: boolean;
  onAutoDistanceToggle: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onRelayout: () => void;
  stats: string;
  statsTitle?: string;
  onReload: () => void;
  isReloadDisabled: boolean;
}

const LABEL_MODES: { value: LabelMode; label: string }[] = [
  { value: 'smart', label: 'Smart' },
  { value: 'all', label: 'All' },
  { value: 'focus', label: 'On focus' },
];

// SegmentedControl has no per-option tooltip: one tooltip on the group explains the three modes.
const LABEL_MODES_HELP =
  'Record names on the nodes. Smart: the 40 most connected in view, plus the selection and its neighbours. All: every node. On focus: only the selection and its neighbours.';

const SEARCH_ID = 'grafo-search';

const ZOOM_ACTIONS = [
  { label: 'Zoom in', icon: PlusIcon, action: 'onZoomIn' },
  { label: 'Zoom out', icon: MinusIcon, action: 'onZoomOut' },
  { label: 'Fit to screen', icon: FrameIcon, action: 'onFit' },
  { label: 'Rearrange layout', icon: ShuffleIcon, action: 'onRelayout' },
] as const;

function matchLine(query: string, count: number): string | null {
  if (!query.trim()) return null;
  if (count === 0) return 'No matches';
  if (count === 1) return '1 match, press Enter to jump to it';
  return `${count} matches, press Enter to jump to the first`;
}

export default function CanvasControls(props: Props) {
  const { query, matchCount, labelMode, distance, isAutoDistance, onReload, isReloadDisabled } = props;
  const line = matchLine(query, matchCount);
  // StringInput takes no ref: the search is found by its id, once, on mount.
  const shouldFocusRef = useRef(props.focusSearchOnMount);
  useEffect(() => {
    if (shouldFocusRef.current) document.getElementById(SEARCH_ID)?.focus();
  }, []);
  const results = query.trim() ? props.results : null;


  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Keep node keyboard handlers and the workspace Escape out of the input.
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      props.onSearchEnter();
    } else if (event.key === 'Escape') {
      props.onQueryChange('');
    }
  };

  const hasResults = results !== null && results.models.length + results.records.length > 0;
  const search = (
    <div className={`${styles.search} ${styles.auto}`}>
      <StringInput
        id={SEARCH_ID}
        name={SEARCH_ID}
        placeholder={props.centerIntro ? 'Search records and models' : 'Search titles'}
        aria-label={props.centerIntro ? 'Search records and models' : 'Search titles'}
        value={query}
        onChange={(next) => props.onQueryChange(next ?? '')}
        onKeyDown={onSearchKeyDown}
      />
      {!hasResults && (
        <p className={styles.matchLine} role="status">
          {line ?? ''}
        </p>
      )}
      {results !== null && hasResults && (
        <div className={styles.results} role="group" aria-label="Matching models and records">
          <RowList>
            {results.models.map((m) => (
              <RowList.Item key={`m${m.index}`} onClick={() => props.onPickModel(m.index)}>
                <EntityRow layout="row" title={m.name}>
                  Model · {m.count} records
                </EntityRow>
              </RowList.Item>
            ))}
            {results.records.map((r) => (
              <RowList.Item key={r.id} onClick={() => props.onPickResult(r.id)}>
                <EntityRow layout="row" title={r.title}>
                  {r.modelName}
                </EntityRow>
              </RowList.Item>
            ))}
          </RowList>
          {results.recordCount > results.records.length && (
            <p className={styles.resultsMore}>
              +{results.recordCount - results.records.length} more records
            </p>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className={styles.controls}>
      {props.centerIntro ? (
        <div className={styles.center}>
          <div className={styles.intro}>{props.centerIntro}</div>
          {search}
        </div>
      ) : (
        <div className={`${styles.corner} ${styles.topLeft}`}>{search}</div>
      )}

      <div className={`${styles.corner} ${styles.topRight}`}>
        <Tooltip label={LABEL_MODES_HELP} long placement="bottom">
          <div className={`${styles.labels} ${styles.auto}`}>
            <span id="grafo-labels-caption">Labels</span>
            <SegmentedControl
              ariaLabelledBy="grafo-labels-caption"
              options={LABEL_MODES}
              value={labelMode}
              onChange={props.onLabelModeChange}
            />
          </div>
        </Tooltip>
      </div>

      <div className={styles.bottomBar}>
        <p className={`${styles.stats} ${styles.auto}`}>
          <span title={props.statsTitle}>{props.stats}</span>
          <Button size="micro" label="Reload" onClick={onReload} disabled={isReloadDisabled} />
        </p>
        <div className={styles.bottomRight}>
          <div className={`${styles.distance} ${styles.auto}`}>
            <span aria-hidden="true">Distance</span>
            <Tooltip label="Set the distance from the number of visible records and the canvas size">
              <Button
                tone="soft"
                size="micro"
                label="Auto"
                pressed={isAutoDistance}
                onClick={props.onAutoDistanceToggle}
              />
            </Tooltip>
            <span className={styles.range}>
              <RangeInput
                id="grafo-distance"
                name="grafo-distance"
                min={0.4}
                max={3}
                step={0.05}
                value={distance}
                ariaLabel="Node distance"
                onChange={(next) => props.onDistanceChange(next ?? 1)}
              />
            </span>
            <span className={styles.distanceValue}>{Number(distance.toFixed(2))}×</span>
          </div>
          <div className={`${styles.zoomStack} ${styles.auto}`}>
            {ZOOM_ACTIONS.map(({ label, icon, action }) => (
              <Button
                key={label}
                tone="ghost"
                size="small"
                label={label}
                icon={icon}
                iconOnly
                tooltip={{ placement: 'left' }}
                onClick={props[action]}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
