import type { Locator, PlaywrightTestConfig } from '@playwright/test';

export type QuakeId =
  | 'restyle' | 'rebuild' | 'wrap' | 'shell' | 'retag' | 'banner' | 'widget' | 'sibling' | 'similar' | 'reorder' | 'reused-row'
  | 'new-item' | 'hidden-copy' | 'icon' | 'recase' | 'reword' | 'move-urls' | 'translate';

export type Verdict = 'ok' | 'lost' | 'ambiguous' | 'wrong' | 'skipped';

export interface QuakeResult {
  id: QuakeId;
  verdict: Verdict;
  /** What the quake changed on the page. */
  note?: string;
  /** What the locator did afterwards, when it broke. */
  detail?: string;
}

export interface ShakeOptions {
  /** Only run these quakes. By default all run except "translate". */
  quakes?: QuakeId[];
  /** Look for a stronger locator. Default: true. */
  suggest?: boolean;
  /** Default: "data-testid". */
  testIdAttribute?: string;
}

export interface ShakeResult {
  status: 'shaken' | 'skipped';
  /** Why it was skipped. */
  reason?: string;
  element?: string;
  results?: QuakeResult[];
  /** How many quakes could be tried on this element. */
  shaken?: number;
  survived?: number;
  broken?: number;
  /** How many quakes made it silently point at a different element. */
  wrong?: number;
  percent?: number;
  better?: { code: string; survived: number; shaken: number; results: QuakeResult[] };
}

export interface DomquakeOptions {
  /** Only run these quakes. By default all run except "translate". */
  quakes?: QuakeId[];
  /** Fail the run when the average survival is below this percentage. */
  failUnder?: number;
  /** Fail the run when any locator can silently point at the wrong element. */
  failOnWrong?: boolean;
  /** Where to write the report. Default: "domquake-report". */
  outputFolder?: string;
}

/** Wrap your Playwright config. Does nothing unless the DOMQUAKE environment variable is set. */
export function withDomquake<T extends PlaywrightTestConfig<any, any>>(config: T, options?: DomquakeOptions): T;

/** Shake one locator. The page itself is not changed: all shaking happens on a copy. */
export function shake(locator: Locator, options?: ShakeOptions): Promise<ShakeResult>;
