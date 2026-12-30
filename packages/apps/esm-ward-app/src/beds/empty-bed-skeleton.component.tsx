import WardPatientSkeletonText from '../ward-patient-card/row-elements/ward-patient-skeleton-text.component';
import styles from './ward-bed.scss';

const EmptyBedSkeleton = () => (
  <li className={styles.emptyBed}>
    <WardPatientSkeletonText />
  </li>
);

export default EmptyBedSkeleton;
