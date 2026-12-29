import { Search, Select, SelectItem, TextInput } from '@carbon/react';
import { OpenmrsDatePicker, useDebounce } from '@openmrs/esm-framework';
import { isEqual } from 'lodash-es';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ReportParameter } from '../types/report-definition';

import ConceptSearchResults from './concept-search/concept-search-results';
import { useLocations } from './reports.resource';
import styles from './run-report/run-report-form.scss';

interface ReportParameterInputProps {
  parameter: ReportParameter;
  value: unknown;
  onChange: (value: unknown) => void;
}

function isLocationValue(value: unknown): value is { uuid: string } {
  return typeof value === 'object' && value !== null && 'uuid' in value && typeof value.uuid === 'string';
}

function toComparableDateValue(value: unknown): string | number | Date {
  if (typeof value === 'string' || typeof value === 'number' || value instanceof Date) {
    return value;
  }

  return '';
}

function getInitialValue(parameter: ReportParameter, value: unknown) {
  if (parameter.type === 'java.util.Date') {
    const date = new Date(toComparableDateValue(value));
    return Number.isNaN(date.getTime()) ? '' : date.toISOString();
  } else if (parameter.type === 'org.openmrs.Location') {
    return isLocationValue(value) ? value.uuid : '';
  } else {
    return value;
  }
}

const ReportParameterInput: React.FC<ReportParameterInputProps> = ({ parameter, value, onChange }) => {
  const { t } = useTranslation();
  const { locations } = useLocations();
  const [valueInternal, setValueInternal] = useState<string | number>(() => {
    const initialValue = getInitialValue(parameter, value);
    return typeof initialValue === 'string' || typeof initialValue === 'number' ? initialValue : '';
  });
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedConcept, setSelectedConcept] = useState<{ uuid: string; display?: string } | null>(null);
  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  const focusAndClearSearchInput = useCallback(() => {
    setSearchTerm('');
    searchInputRef.current?.focus();
  }, []);

  const handleOnChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const target = event.target as HTMLInputElement | HTMLSelectElement;
      const eventValue =
        (target as HTMLInputElement).type === 'checkbox' ? (target as HTMLInputElement).checked : target.value;

      if (typeof eventValue === 'boolean') {
        onChange(eventValue);
        return;
      }

      setValueInternal(eventValue);

      onChange(eventValue);
    },
    [onChange],
  );

  const handleConceptSelect = useCallback(
    (concept: { uuid: string; display?: string }) => {
      setSelectedConcept(concept);
      setSearchTerm(concept.display || '');
      if (handleOnChange) {
        const syntheticEvent = {
          target: {
            name: parameter.name,
            value: concept.uuid,
          },
        } as React.ChangeEvent<HTMLInputElement>;
        handleOnChange(syntheticEvent);
      }
    },
    [handleOnChange, parameter.name],
  );

  const isValueEqual = useCallback(
    (valueA: unknown, valueB: unknown) => {
      if (parameter.type === 'java.util.Date') {
        return isEqual(new Date(toComparableDateValue(valueA)), new Date(toComparableDateValue(valueB)));
      } else {
        return isEqual(valueA, valueB);
      }
    },
    [parameter.type],
  );

  const handleSearchTermChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setSearchTerm(event.target.value ?? '');
      // Clear selected concept when user starts typing again
      if (selectedConcept) {
        setSelectedConcept(null);
      }
    },
    [selectedConcept],
  );

  useEffect(() => {
    const newInternalValue = getInitialValue(parameter, value);
    setValueInternal((prevValue) => {
      const normalizedValue =
        typeof newInternalValue === 'string' || typeof newInternalValue === 'number' ? newInternalValue : '';
      if (!isValueEqual(normalizedValue, prevValue)) {
        return normalizedValue;
      }
      return prevValue;
    });
  }, [value, isValueEqual, parameter]);

  const renderParameterElementBasedOnType = () => {
    switch (parameter.type) {
      case 'java.util.Date':
        return (
          <OpenmrsDatePicker
            className={styles.datePicker}
            id={parameter.name}
            labelText={parameter.label}
            onChange={handleOnDateChange}
            value={valueInternal || null}
          />
        );
      case 'java.lang.String':
      case 'java.lang.Integer':
        return (
          <TextInput
            id={parameter.name}
            name={parameter.name}
            labelText={parameter.label}
            className={styles.basicInputElement}
            onChange={(e) => handleOnChange(e)}
            value={valueInternal}
          />
        );
      case 'org.openmrs.Location':
        return (
          <Select
            id={parameter.name}
            name={parameter.name}
            labelText={parameter.label}
            className={styles.basicInputElement}
            onChange={(e) => handleOnChange(e)}
            value={valueInternal}
          >
            <SelectItem text="" value={''} />
            {locations?.map((location) => (
              <SelectItem key={location.uuid} text={location.display} value={location.uuid}>
                {location.display}
              </SelectItem>
            ))}
          </Select>
        );
      case 'org.openmrs.Concept':
        return (
          <div>
            <Search
              size="lg"
              placeholder={t('searchFieldPlaceholder', 'Search for a concept')}
              labelText={t('searchFieldPlaceholder', 'Search for a concept')}
              onChange={handleSearchTermChange}
              ref={searchInputRef}
              value={searchTerm}
            />
            {!selectedConcept && (
              <ConceptSearchResults
                searchTerm={debouncedSearchTerm}
                focusAndClearSearchInput={focusAndClearSearchInput}
                onConceptSelect={handleConceptSelect}
              />
            )}
          </div>
        );
      default:
        return (
          <span className={styles.unknownParameterTypeSpan}>
            {`Unknown parameter type: ${parameter.type} for parameter: ${parameter.label}`}
          </span>
        );
    }
  };

  function handleOnDateChange(date: Date | null | undefined) {
    setValueInternal(date?.toISOString() ?? '');
    onChange(date?.toISOString() ?? null);
  }

  return <div className={styles.runReportInnerDivElement}>{renderParameterElementBasedOnType()}</div>;
};

export default ReportParameterInput;
