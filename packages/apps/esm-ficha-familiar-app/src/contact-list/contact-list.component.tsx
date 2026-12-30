import { Tag } from '@carbon/react';
import { formatDate, parseDate } from '@openmrs/esm-framework';
import {
  InlineNotice,
  type ListColumn,
  ListPage,
  RowFact,
  RowFacts,
  RowNote,
  useLocalPages,
} from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { AddRelationshipButton, RelationshipActions } from '../components/relationship-actions.component';
import RelativeNameCell from '../components/relative-name-cell.component';
import useContacts from '../hooks/useContacts';
import type { Contact } from '../types';
import HIVStatus from './hiv-status.component';
import SensitiveDataReveal from './sensitive-data-reveal.component';

interface ContactListProps {
  patientUuid: string;
}

const formatDay = (date: string) => formatDate(parseDate(date), { noToday: true, time: false });

const ConsentTag: React.FC<{ consent: boolean | null }> = ({ consent }) => {
  const { t } = useTranslation();

  if (consent === null) {
    return <Tag type="gray">{t('consentUnknown', 'Not recorded')}</Tag>;
  }
  return consent ? (
    <Tag type="green">{t('consentGiven', 'Authorized')}</Tag>
  ) : (
    <Tag type="red">{t('consentDenied', 'Not authorized')}</Tag>
  );
};

/** What is known about a contact. What is private is shown one piece at a time. */
const ContactDetails: React.FC<{ contact: Contact }> = ({ contact }) => {
  const { t } = useTranslation();
  const facts = [
    { name: t('phoneNumber', 'Telephone'), value: contact.contact },
    { name: t('livingWithClient', 'Lives with the patient'), value: contact.livingWithClient },
    { name: t('pnsAproach', 'How they are notified'), value: contact.pnsAproach },
    { isPrivate: true, name: t('baselineHivStatus', 'HIV status when registered'), value: contact.baselineHIVStatus },
    { isPrivate: true, name: t('ipvOutcome', 'Partner violence'), value: contact.ipvOutcome },
  ].filter(({ value }) => value);
  const hivStatus = t('hivStatus', 'HIV status');

  if (!facts.length && !contact.patientUuid) {
    return <p>{t('noContactDetails', 'Nothing else was written about this person.')}</p>;
  }

  return (
    <RowFacts>
      {contact.patientUuid ? (
        <RowFact name={hivStatus}>
          <SensitiveDataReveal name={hivStatus}>
            <HIVStatus relativeUuid={contact.patientUuid} />
          </SensitiveDataReveal>
        </RowFact>
      ) : null}
      {facts.map(({ isPrivate, name, value }) => (
        <RowFact key={name} name={name}>
          {isPrivate ? <SensitiveDataReveal name={name}>{value}</SensitiveDataReveal> : value}
        </RowFact>
      ))}
    </RowFacts>
  );
};

/** The sexual contacts of a patient, who may need care because of them. */
const ContactList: React.FC<ContactListProps> = ({ patientUuid }) => {
  const { t } = useTranslation();
  const { contacts, error, isLoading, refresh } = useContacts(patientUuid);
  const pages = useLocalPages(contacts, '');

  const getSex = (gender: string) =>
    ({ F: t('female', 'Female'), M: t('male', 'Male') })[gender?.toUpperCase()] ?? t('sexUnknown', 'Sex not recorded');

  const columns: Array<ListColumn<Contact>> = [
    {
      header: t('name', 'Name'),
      key: 'name',
      render: (contact) => <RelativeNameCell {...contact} />,
      text: 'long',
    },
    {
      header: t('relationToPatient', 'Relationship with the patient'),
      key: 'relationship',
      render: ({ endDate, relationshipType, startDate }) => (
        <>
          {relationshipType}
          {startDate ? (
            <RowNote>
              {t('since', 'Since {{date}}', { date: formatDay(startDate), interpolation: { escapeValue: false } })}
            </RowNote>
          ) : null}
          {endDate ? (
            <RowNote>
              {t('endedOn', 'Until {{date}}', { date: formatDay(endDate), interpolation: { escapeValue: false } })}
            </RowNote>
          ) : null}
        </>
      ),
    },
    {
      header: t('age', 'Age'),
      key: 'age',
      render: ({ age, dead, gender }) => (
        <>
          {age === null ? '—' : t('years', '{{count}} years', { count: age })}
          <RowNote>
            {getSex(gender)}
            {dead ? ` · ${t('dead', 'Dead')}` : null}
          </RowNote>
        </>
      ),
    },
    {
      header: t('dataConsent', 'Use of their data'),
      key: 'consent',
      render: ({ dataConsent }) => <ConsentTag consent={dataConsent} />,
    },
  ];

  return (
    <ListPage
      {...pages}
      actions={
        <AddRelationshipButton form="contact-list-form" patientUuid={patientUuid}>
          {t('addPNSContact', 'Add contact')}
        </AddRelationshipButton>
      }
      columns={columns}
      details={{ getName: ({ name }) => name, render: (contact) => <ContactDetails contact={contact} /> }}
      emptyText={t('noContactToDisplay', 'This patient has no registered sexual contacts.')}
      error={contacts ? undefined : error}
      isLoading={isLoading}
      notice={
        contacts?.length ? (
          <InlineNotice
            subtitle={t(
              'sensitiveDataWarningSubtitle',
              'Open each row and show only what you need for the care of the patient.',
            )}
            title={t('sensitiveDataWarning', 'Sensitive data (Ley N.° 29733)')}
          />
        ) : null
      }
      onRefresh={() => refresh()}
      renderActions={({ name, relationshipType, uuid }) => (
        <RelationshipActions
          name={name}
          patientUuid={patientUuid}
          relationshipType={relationshipType}
          relationshipUuid={uuid}
        />
      )}
      title={t('sexualContacts', 'Sexual contacts')}
    />
  );
};

export default ContactList;
