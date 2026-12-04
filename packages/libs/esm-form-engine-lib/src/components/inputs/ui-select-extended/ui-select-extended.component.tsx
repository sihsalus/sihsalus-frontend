import { Button, ComboBox, DropdownSkeleton, InlineLoading, Layer } from '@carbon/react';
import { type OpenmrsResource } from '@openmrs/esm-framework/src/internal';
import { debounce } from 'lodash-es';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import useDataSourceDependentValue from '../../../hooks/useDataSourceDependentValue';
import { useFormProviderContext } from '../../../provider/form-provider';
import { getControlTemplate } from '../../../registry/inbuilt-components/control-templates';
import { getRegisteredDataSource } from '../../../registry/registry';
import { type DataSource, type FormFieldInputProps } from '../../../types';
import { isTrue } from '../../../utils/boolean-utils';
import { isViewMode } from '../../../utils/common-utils';
import { shouldUseInlineLayout } from '../../../utils/form-helper';
import { isEmpty } from '../../../validators/form-validator';
import FieldLabel from '../../field-label/field-label.component';
import FieldValueView from '../../value/view/field-value-view.component';
import styles from './ui-select-extended.scss';

type SelectItem = OpenmrsResource & { uuid: string; display?: string };

const toSelectItem = (item: OpenmrsResource): SelectItem => ({
  ...item,
  uuid: String(item.uuid ?? ''),
  display: typeof item.display === 'string' ? item.display : undefined,
});

const normalizeRoleName = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');

const UiSelectExtended: React.FC<FormFieldInputProps<string | null | undefined>> = ({
  field,
  errors,
  warnings: _warnings,
  setFieldValue,
}) => {
  const { t } = useTranslation();
  const [items, setItems] = useState<SelectItem[]>([]);
  const [isResolvingValue, setIsResolvingValue] = useState(false);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'retrying' | 'ready' | 'failed'>('loading');
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [savedRole, setSavedRole] = useState<SelectItem | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const isProcessingSelection = useRef(false);
  const [dataSource, setDataSource] = useState<DataSource<OpenmrsResource> | null>(null);
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const dataSourceDependentValue = useDataSourceDependentValue(field);
  const isSearchable = isTrue(field.questionOptions.isSearchable);
  const dataSourceName = field.questionOptions.datasource?.name;
  // The built-in encounter roles are a bounded catalog. Load it up front so
  // users can choose a role without having to guess its exact name.
  const usesRoleCatalog =
    field.questionOptions.rendering === 'encounter-role' &&
    (!dataSourceName || dataSourceName === 'encounter_role_datasource');
  const usesRemoteSearch = isSearchable && !usesRoleCatalog;
  const {
    layoutType,
    sessionMode,
    workspaceLayout,
    methods: { control, getFieldState },
  } = useFormProviderContext();

  const value = useWatch({ control, name: field.id, exact: true }) as string | null | undefined;
  const { isDirty } = getFieldState(field.id);

  const isInline = useMemo(() => {
    if (isViewMode(sessionMode) || isTrue(field.readonly)) {
      return shouldUseInlineLayout(field.inlineRendering, layoutType, workspaceLayout, sessionMode);
    }
    return false;
  }, [sessionMode, field.readonly, field.inlineRendering, layoutType, workspaceLayout]);

  const catalogItem = useMemo<SelectItem | null>(
    () => items.find((item) => item.uuid === value) ?? null,
    [items, value],
  );

  const selectedItem = catalogItem ?? (usesRoleCatalog && savedRole?.uuid === value ? savedRole : null);
  const retryCatalog = () => setCatalogAttempt((attempt) => attempt + 1);

  const debouncedSearch = useMemo(
    () =>
      debounce((nextSearchTerm: string, nextDataSource: DataSource<OpenmrsResource>) => {
        setIsSearching(true);

        void nextDataSource
          .fetchData(nextSearchTerm, config)
          .then((dataItems) => {
            if (dataItems.length) {
              const currentSelectedItem = items.find((item) => item.uuid === value);
              const newItems = dataItems.map((item) => toSelectItem(nextDataSource.toUuidAndDisplay(item)));
              if (currentSelectedItem && !newItems.some((item) => item.uuid === currentSelectedItem.uuid)) {
                newItems.unshift(currentSelectedItem);
              }
              setItems(newItems);
            }
            setIsSearching(false);
          })
          .catch((err: unknown) => {
            console.error(err);
            setIsSearching(false);
          });
      }, 300),
    [config, items, value],
  );

  const searchTermHasMatchingItem = useCallback(
    (searchValue: string): boolean => {
      return items.some((item) => item.display?.toLowerCase().includes(searchValue.toLowerCase()) ?? false);
    },
    [items],
  );

  useEffect(() => {
    setConfig(
      dataSourceName
        ? field.questionOptions.datasource?.config
        : (getControlTemplate(field.questionOptions.rendering)?.datasource?.config ?? {}),
    );
    void getRegisteredDataSource(dataSourceName ?? field.questionOptions.rendering).then((ds) => setDataSource(ds));
  }, [dataSourceName, field.questionOptions.datasource, field.questionOptions.rendering]);

  useEffect(() => {
    let ignore = false;

    if (dataSource && !usesRemoteSearch) {
      setItems([]);
      setCatalogStatus(catalogAttempt === 0 ? 'loading' : 'retrying');

      void dataSource
        .fetchData(null, { ...config, referencedValue: dataSourceDependentValue })
        .then((dataItems) => {
          if (!ignore) {
            setItems(dataItems.map((item) => toSelectItem(dataSource.toUuidAndDisplay(item))));
            setCatalogStatus('ready');
          }
        })
        .catch((err: unknown) => {
          if (!ignore) {
            console.error(err);
            setCatalogStatus('failed');
            setItems([]);
          }
        });
    }

    return (): void => {
      ignore = true;
    };
  }, [catalogAttempt, config, dataSource, dataSourceDependentValue, usesRemoteSearch]);

  useEffect(() => {
    if (dataSource && usesRemoteSearch && !isEmpty(searchTerm) && !searchTermHasMatchingItem(searchTerm)) {
      debouncedSearch(searchTerm, dataSource);
    }
  }, [dataSource, debouncedSearch, searchTerm, searchTermHasMatchingItem, usesRemoteSearch]);

  const needsValueLookup = usesRoleCatalog
    ? (catalogStatus === 'ready' || catalogStatus === 'failed') && !catalogItem
    : usesRemoteSearch && !items.length;
  const lookupUuid = !isDirty && needsValueLookup ? value : null;
  useEffect(() => {
    let ignore = false;
    if (lookupUuid && dataSource) {
      // A saved encounter role can be absent from the active catalog. Keep its
      // display label separate from the options available for a new selection.
      setIsResolvingValue(true);
      void dataSource
        .fetchSingleItem(lookupUuid)
        .then((item) => {
          if (!ignore) {
            const resolved = item ? toSelectItem(dataSource.toUuidAndDisplay(item)) : null;
            if (usesRoleCatalog) {
              setSavedRole(resolved);
            } else {
              setItems(resolved ? [resolved] : []);
            }
            setIsResolvingValue(false);
          }
        })
        .catch((error: unknown) => {
          if (!ignore) {
            console.error(error);
            setIsResolvingValue(false);
          }
        });
    }

    return (): void => {
      ignore = true;
    };
  }, [dataSource, lookupUuid, usesRoleCatalog]);

  if ((isResolvingValue && lookupUuid) || (!usesRemoteSearch && catalogStatus === 'loading')) {
    return <DropdownSkeleton />;
  }

  return isViewMode(sessionMode) || isTrue(field.readonly) ? (
    <FieldValueView
      label={t(field.label)}
      value={value ? selectedItem?.display : value}
      conceptName={field.meta?.concept?.display}
      isInline={isInline}
    />
  ) : (
    !field.isHidden && (
      <div className={styles.boldedLabel}>
        <Layer>
          <ComboBox
            id={field.id}
            titleText={<FieldLabel field={field} />}
            items={items}
            itemToString={(item?: SelectItem | null) => item?.display ?? ''}
            selectedItem={selectedItem}
            shouldFilterItem={
              usesRoleCatalog && isSearchable
                ? ({ item, inputValue }) =>
                    !inputValue ||
                    inputValue === selectedItem?.display ||
                    normalizeRoleName(item.display ?? '').includes(normalizeRoleName(inputValue))
                : undefined
            }
            placeholder={isSearchable ? t('search', 'Search') + '...' : null}
            onChange={({ selectedItem }) => {
              isProcessingSelection.current = true;
              const nextUuid = selectedItem?.uuid ?? null;
              if (!usesRoleCatalog || nextUuid !== (value ?? null)) {
                setFieldValue(nextUuid);
              }
            }}
            disabled={field.isDisabled}
            readOnly={isTrue(field.readonly)}
            invalid={errors.length > 0}
            aria-invalid={errors.length > 0 ? true : undefined}
            invalidText={errors.length && errors[0].message}
            onInputChange={(nextValue): void => {
              if (isProcessingSelection.current) {
                // Notes:
                // When the user selects a value, both the onChange and onInputChange functions are invoked sequentially.
                // Issue: onInputChange modifies the search term, unnecessarily triggering a search.
                isProcessingSelection.current = false;
                return;
              }
              if (
                usesRoleCatalog &&
                isSearchable &&
                catalogStatus === 'failed' &&
                !searchTerm &&
                nextValue.trim() &&
                nextValue !== selectedItem?.display
              ) {
                retryCatalog();
              }
              if (isSearchable) {
                setSearchTerm(nextValue);
              }
            }}
            onBlur={(event): void => {
              // Notes:
              // There is an issue with the onBlur event where the value is not persistently set to null when the user clears the input field.
              // This is a workaround to ensure that the value is set to null when the user clears the input field.
              if (!event.target.value && (!usesRoleCatalog || !value || selectedItem)) {
                setFieldValue(null);
              }
            }}
          />
          {usesRoleCatalog && catalogStatus === 'failed' && (
            <Button type="button" kind="ghost" size="sm" disabled={field.isDisabled} onClick={retryCatalog}>
              {t('retryLoadingRoles', 'Retry loading roles')}
            </Button>
          )}
          {isSearching && <InlineLoading className={styles.loader} description={t('searching', 'Searching') + '...'} />}
        </Layer>
      </div>
    )
  );
};

export default UiSelectExtended;
