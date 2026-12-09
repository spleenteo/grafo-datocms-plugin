import Button from 'datocms-react-ui/Button';
import SegmentedControl from 'datocms-react-ui/SegmentedControl';
import StringInput from 'datocms-react-ui/StringInput';
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { LabelMode } from '../graph/renderGraph';
import styles from './CanvasControls.module.css';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={16}
      height={16}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const PlusIcon = () => (
  <Icon>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </Icon>
);
const MinusIcon = () => (
  <Icon>
    <path d="M5 12h14" />
  </Icon>
);
const FrameIcon = () => (
  <Icon>
    <path d="M4 9V4h5" />
    <path d="M15 4h5v5" />
    <path d="M20 15v5h-5" />
    <path d="M9 20H4v-5" />
  </Icon>
);
const ShuffleIcon = () => (
  <Icon>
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

const SEARCH_ID = 'grafo-search';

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
        <ul className={styles.results} aria-label="Matching models and records">
          {results.models.map((m) => (
            <li key={`m${m.index}`}>
              <button type="button" onClick={() => props.onPickModel(m.index)}>
                <span className={styles.resultTitle}>{m.name}</span>
                <span className={styles.resultModel}>Model · {m.count} records</span>
              </button>
            </li>
          ))}
          {results.records.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => props.onPickResult(r.id)}>
                <span className={styles.resultTitle}>{r.title}</span>
                <span className={styles.resultModel}>{r.modelName}</span>
              </button>
            </li>
          ))}
          {results.recordCount > results.records.length && (
            <li className={styles.resultsMore}>
              +{results.recordCount - results.records.length} more records
            </li>
          )}
        </ul>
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
        <div className={styles.auto}>
          <SegmentedControl
            ariaLabel="Labels"
            options={LABEL_MODES}
            value={labelMode}
            onChange={props.onLabelModeChange}
          />
        </div>
      </div>

      <div className={styles.bottomBar}>
        <p className={`${styles.stats} ${styles.auto}`}>
          <span title={props.statsTitle}>{props.stats}</span>
          <Button size="micro" label="Reload" onClick={onReload} disabled={isReloadDisabled} />
        </p>
        <div className={styles.bottomRight}>
          <div className={`${styles.distance} ${styles.auto}`}>
            <span aria-hidden="true">Distance</span>
            <button
              type="button"
              className={styles.autoToggle}
              aria-pressed={isAutoDistance}
              title="Set the distance from the number of visible records and the canvas size"
              onClick={props.onAutoDistanceToggle}
            >
              Auto
              {isAutoDistance && <span className={styles.srOnly}> (on)</span>}
            </button>
            <input
              id="grafo-distance"
              type="range"
              min={0.4}
              max={3}
              step={0.05}
              value={distance}
              aria-label="Node distance"
              onChange={(e) => props.onDistanceChange(Number(e.target.value))}
            />
            <span className={styles.distanceValue}>{Number(distance.toFixed(2))}×</span>
          </div>
          <div className={`${styles.zoomStack} ${styles.auto}`}>
            <button type="button" title="Zoom in" onClick={props.onZoomIn}>
              <PlusIcon />
              <span className={styles.srOnly}>Zoom in</span>
            </button>
            <button type="button" title="Zoom out" onClick={props.onZoomOut}>
              <MinusIcon />
              <span className={styles.srOnly}>Zoom out</span>
            </button>
            <button type="button" title="Fit to screen" onClick={props.onFit}>
              <FrameIcon />
              <span className={styles.srOnly}>Fit to screen</span>
            </button>
            <button type="button" title="Rearrange layout" onClick={props.onRelayout}>
              <ShuffleIcon />
              <span className={styles.srOnly}>Rearrange layout</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
