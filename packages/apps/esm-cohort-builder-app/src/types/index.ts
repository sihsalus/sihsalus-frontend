export interface SearchParams {
  query: Query;
}

export interface Query {
  type: string;
  columns: Column[];
  rowFilters: RowFilters[];
  customRowFilterCombination: string;
  name?: string;
  description?: string;
}

export interface RowFilters {
  key?: string;
  parameterValues?: {};
  livingStatus?: string;
  type?: string;
}

export interface Column {
  name: string;
  key: string;
  type?: string;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  gender: string;
  firstname?: string;
  lastname?: string;
  patientId?: number;
  /** The preferred one: the history number or the document. */
  identifier?: string;
}

export interface Concept {
  uuid: string;
  units: string;
  answers: string[];
  hl7Abbrev: string;
  name: string;
  description: string;
  datatype: DataType;
}

export interface DataType {
  uuid: string;
  hl7Abbreviation: string;
  description: string;
  name: string;
}

export interface Cohort {
  uuid: string;
  name: string;
  description: string;
}

export interface NewCohort {
  name: string;
  description: string;
  cohortType: string;
  location: string | undefined;
  patients: Array<Patient>;
}

export interface SearchHistoryItem {
  id: string;
  /** Stable identity within this session; id remains the displayed composition number. */
  historyKey?: number;
  parameters?: Query;
  results: string;
  description: string;
  patients: Patient[];
  memberIds?: number[];
}

export interface PaginationData {
  page: number;
  pageSize: number;
}

export interface DropdownValue {
  id: number;
  label: string;
  value: string;
}

export interface SearchByProps {
  onSubmit: (searchParams: SearchParams, queryDescription: string) => Promise<boolean>;
}

export interface Response {
  uuid: string;
  display: string;
  description?: string;
  name?: string;
  id?: string;
}

export interface EncounterDetails {
  atLeastCount: number | '';
  atMostCount: number | '';
  encounterForms: DropdownValue[];
  encounterLocations: DropdownValue[];
  from: Date | null;
  selectedEncounterTypes: DropdownValue[];
  to: Date | null;
}

export interface DefinitionDataRow {
  id: string;
  name: string;
  description: string;
}
