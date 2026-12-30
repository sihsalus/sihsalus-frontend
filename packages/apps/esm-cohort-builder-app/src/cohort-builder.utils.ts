import { isBlank, type SearchValue } from './search-criteria';
import { addStoredSearchHistory } from './search-history-store';
import type { Column, Patient, Query, RowFilters } from './types';

/**
 * The query of the server. Only what was filled in takes part: the server ignores without a word a value that it does
 * not know, and a criterion without its values finds everybody.
 */
export const composeJson = (criteria: Record<string, string | Array<SearchValue>>) => {
  const rowFilters: Array<RowFilters> = [];

  for (const [field, criterion] of Object.entries(criteria)) {
    if (Array.isArray(criterion)) {
      const values = criterion.filter(({ value }) => !isBlank(value));
      if (criterion.length && !values.length) {
        continue;
      }
      rowFilters.push({
        key: getDefinitionLibraryKey(field, ''),
        parameterValues: getParameterValues(values),
        ...(values[0]?.livingStatus === 'alive' ? { livingStatus: 'alive' } : {}),
        type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
      });
    } else if (criterion && criterion !== 'all') {
      rowFilters.push({
        key: getDefinitionLibraryKey(field, criterion),
        type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
      });
    }
  }

  const query: Query = {
    type: 'org.openmrs.module.reporting.dataset.definition.PatientDataSetDefinition',
    columns: addColumnsToDisplay(),
    rowFilters,
    customRowFilterCombination: composeFilterCombination(rowFilters),
  };
  return { query };
};

export const getDefinitionLibraryKey = (field: string, value: string) => {
  let definitionLibraryKey = 'reporting.library.cohortDefinition.builtIn';
  switch (field) {
    case 'gender':
      definitionLibraryKey += `.${value}`;
      break;
    default:
      definitionLibraryKey += `.${field}`;
  }
  return definitionLibraryKey;
};

export const getParameterValues = (parameterFields: Array<SearchValue>) => {
  const parameter = {};
  parameterFields.forEach((eachParam) => {
    parameter[eachParam.name] = eachParam.value;
  });
  return parameter;
};

export const composeFilterCombination = (filterColumns) => {
  let compositionTitle = '';
  const totalNumber = filterColumns.length;
  for (let index = 1; index <= totalNumber; index++) {
    if (filterColumns[index - 1].livingStatus === 'alive') {
      compositionTitle += `NOT ${index}`;
      delete filterColumns[index - 1].livingStatus;
    } else {
      compositionTitle += `${index}`;
    }
    compositionTitle += index < totalNumber ? ' AND ' : '';
  }
  return compositionTitle;
};

export const addColumnsToDisplay = () => {
  const columns = [
    {
      name: 'firstname',
      key: 'preferredName.givenName',
    },
    {
      name: 'lastname',
      key: 'preferredName.familyName',
    },
    {
      name: 'gender',
      key: 'gender',
    },
    {
      name: 'age',
      key: 'ageOnDate.fullYears',
    },
    {
      name: 'patientId',
      key: 'patientId',
    },
    {
      name: 'identifier',
      key: 'preferredIdentifier.identifier',
    },
  ];

  const columnValues = columns.map((aColumn: Column) => {
    aColumn.type = 'org.openmrs.module.reporting.data.patient.definition.PatientDataDefinition';
    aColumn.key = `reporting.library.patientDataDefinition.builtIn.${aColumn.key}`;
    return aColumn;
  });
  return columnValues;
};

export const addToHistory = (description: string, patients: Patient[], parameters: Query) => {
  addStoredSearchHistory(description, patients, parameters);
};

export const convertToCSV = (patients: Patient[]) => {
  const csv =
    'identifier, full_name, age, gender\n' +
    patients
      .map((patient) => {
        return [patient.identifier ?? patient.id, patient.name, patient.age, patient.gender]
          .map((value) => {
            const text = String(value ?? '');
            const safeText = typeof value === 'string' && /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
            return `"${safeText.replaceAll('"', '""')}"`;
          })
          .join(',');
      })
      .join('\n');

  return csv;
};

export const downloadCSV = (data: Patient[], filename: string) => {
  const blob = new Blob([convertToCSV(data)], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);

  const pom = document.createElement('a');
  try {
    pom.href = url;
    // The name is what was searched, and it may have signs that a file does not accept.
    pom.setAttribute('download', `${filename.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120)}.csv`);
    pom.click();
  } finally {
    URL.revokeObjectURL(url);
  }
};
