import {
  Button,
  Search,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import {
  ConfigurableLink,
  EmptyCardIllustration,
  formatDate,
  launchWorkspace,
  parseDate,
  TablePagination,
  usePagination,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { caseMonitoringEditPrivilege } from '../../utils/constants';
import { type PatientCase, splitPersonDisplay } from '../workspace/case-management.resource';

import styles from './case-management-list.scss';

const patientChartUrl = '${openmrsSpaBase}/patient/${patientUuid}/chart/seguimiento-casos';
const pageSizes = [10, 20, 50];

const toDay = (value: string | null) => (value ? formatDate(parseDate(value), { time: false }) : '—');

interface CaseListProps {
  cases: Array<PatientCase>;
  emptyText: string;
  isClosed?: boolean;
  label: string;
}

const CaseList: React.FC<CaseListProps> = ({ cases, emptyText, isClosed = false, label }) => {
  const { t } = useTranslation();
  const { user } = useSession();
  const canClose = !isClosed && userHasAccess(caseMonitoringEditPrivilege, user);
  const [searchTerm, setSearchTerm] = useState('');
  const [pageSize, setPageSize] = useState(pageSizes[0]);
  const matches = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return cases.filter(({ personB }) => personB.display.toLowerCase().includes(term));
  }, [cases, searchTerm]);
  const { currentPage, goTo, results } = usePagination(matches, pageSize);
  const searchLabel = t('searchPatient', 'Search by name or identifier');

  if (!cases.length) {
    return (
      <div className={styles.empty}>
        <EmptyCardIllustration />
        <p>{emptyText}</p>
      </div>
    );
  }

  return (
    <div className={styles.list}>
      <Search
        labelText={searchLabel}
        onChange={(event) => setSearchTerm(event.target.value)}
        placeholder={searchLabel}
        size="lg"
        value={searchTerm}
      />
      {matches.length ? (
        <>
          <TableContainer>
            <Table aria-label={label} useZebraStyles>
              <TableHead>
                <TableRow>
                  <TableHeader>{t('patient', 'Patient')}</TableHeader>
                  <TableHeader>{t('dateofstart', 'Start Date')}</TableHeader>
                  {isClosed ? <TableHeader>{t('dateofend', 'End Date')}</TableHeader> : null}
                  {canClose ? <TableHeader>{t('actions', 'Actions')}</TableHeader> : null}
                </TableRow>
              </TableHead>
              <TableBody>
                {results.map(({ uuid, personB, relationshipType, startDate, endDate }) => {
                  const { identifier, name } = splitPersonDisplay(personB.display);
                  return (
                    <TableRow key={uuid}>
                      <TableCell className={styles.name}>
                        <ConfigurableLink templateParams={{ patientUuid: personB.uuid }} to={patientChartUrl}>
                          {name}
                        </ConfigurableLink>
                        <p className={styles.details}>
                          {[identifier, relationshipType.displayAIsToB].filter(Boolean).join(' · ')}
                        </p>
                      </TableCell>
                      <TableCell className={styles.date}>{toDay(startDate)}</TableCell>
                      {isClosed ? <TableCell className={styles.date}>{toDay(endDate)}</TableCell> : null}
                      {canClose ? (
                        <TableCell>
                          <Button
                            aria-label={`${t('discontinue', 'Close follow-up')}: ${name}`}
                            className={styles.action}
                            kind="ghost"
                            onClick={() =>
                              launchWorkspace('end-relationship-form', {
                                patientName: name,
                                relationshipUuid: uuid,
                                startDate,
                              })
                            }
                            size="md"
                          >
                            {t('discontinue', 'Close follow-up')}
                          </Button>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            onChange={({ page, pageSize: size }) => {
              setPageSize(size);
              goTo(page);
            }}
            page={currentPage}
            pageSize={pageSize}
            pageSizes={pageSizes}
            totalItems={matches.length}
          />
        </>
      ) : (
        <p className={styles.noMatches}>{t('noCaseMatches', 'No patient matches the search.')}</p>
      )}
    </div>
  );
};

export default CaseList;
