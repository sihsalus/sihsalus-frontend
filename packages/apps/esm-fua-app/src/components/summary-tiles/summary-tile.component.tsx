import { SkeletonText, Tile } from '@carbon/react';
import React from 'react';

import styles from './summary-tiles.scss';

interface FuaSummaryTileProps {
  label: string;
  isLoading: boolean;
  /** `null` when the figure could not be read, so that nobody takes it for zero. */
  value: number | null;
}

const FuaSummaryTile: React.FC<FuaSummaryTileProps> = ({ label, isLoading, value }) => (
  <Tile className={styles.tile}>
    <p className={styles.label}>{label}</p>
    <div className={styles.value}>{isLoading ? <SkeletonText width="2rem" /> : (value ?? '—')}</div>
  </Tile>
);

export default FuaSummaryTile;
