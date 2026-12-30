import { ClickableTile, Tile } from '@carbon/react';

import styles from './metric-tile.scss';

interface MetricTileProps {
  /** The page or section that explains the number. Without it the tile is plain text. */
  readonly href?: string;
  /** What is being counted, already translated. */
  readonly label: string;
  /** Leave it undefined while the number is not known: a tile must never show a false zero. */
  readonly value: number | undefined;
}

/** One number of the day for the home page, with the name of what it counts. */
export function MetricTile({ href, label, value }: MetricTileProps) {
  const content = (
    <>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{value ?? '--'}</span>
    </>
  );

  return href ? (
    <ClickableTile className={styles.metricTile} href={href}>
      {content}
    </ClickableTile>
  ) : (
    <Tile className={styles.metricTile}>{content}</Tile>
  );
}
