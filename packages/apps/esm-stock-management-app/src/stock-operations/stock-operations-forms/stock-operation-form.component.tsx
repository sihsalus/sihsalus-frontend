import { Button, Form, InlineLoading, Layer, TextInputSkeleton } from '@carbon/react';
import {
  type DefaultWorkspaceProps,
  getUserFacingErrorMessage,
  isDesktop,
  showSnackbar,
  useConfig,
  useLayoutType,
  useSession,
} from '@openmrs/esm-framework';
import React, { useEffect, useId, useRef, useState } from 'react';
import { FormProvider, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type ConfigObject } from '../../config-schema';
import { type StockOperationDTO } from '../../core/api/types/stockOperation/StockOperationDTO';
import { type StockOperationType } from '../../core/api/types/stockOperation/StockOperationType';
import { StockNotice } from '../../core/components/stock-notice/stock-notice.component';
import { inOneLine } from '../../core/utils/one-line';
import { translateStockOperationStatus, translateStockOperationType } from '../../core/utils/translationUtils';
import { useOptionNames } from '../../stock-lookups/stock-lookups.resource';
import { refreshStock } from '../../utils';
import { getEditTitle, getOperationActionName, nextStatuses, type OperationAction } from '../stock-operation.utils';
import StockOperationDetails from '../stock-operation-details.component';
import { describeRefusal } from '../stock-operation-refusal';
import { getStockOperation, useStockOperationAndItems } from '../stock-operations.resource';
import useOperationTypePermisions from './hooks/useOperationTypePermisions';
import { OperationDetailsSection, OperationFinishField } from './operation-details-section.component';
import { OperationItemLine } from './operation-item-line.component';
import { StockItemSearch } from './stock-item-search.component';
import {
  createLine,
  getInitialValues,
  type OperationFormValues,
  type OperationPlaces,
  saveOperation,
  useOperationPlaces,
} from './stock-operation-form.resource';
import styles from './stock-operation-form.scss';

type StockOperationFormProps = DefaultWorkspaceProps & {
  /** Changes every time the form is opened, because the panel may keep the component of the previous one. */
  formKey?: number;
  /** The operation to change. Without it, the form registers a new one. */
  stockOperation?: StockOperationDTO;
  stockOperationType: StockOperationType;
  /** The requisition that an issue attends. */
  stockRequisitionUuid?: string;
};

type OperationEditorProps = Omit<StockOperationFormProps, 'formKey' | 'stockRequisitionUuid'> & {
  places: OperationPlaces;
  requisition?: StockOperationDTO;
};

const OperationEditor: React.FC<OperationEditorProps> = ({
  closeWorkspaceWithSavedChanges,
  places,
  promptBeforeClosing,
  requisition,
  setTitle,
  stockOperation,
  stockOperationType,
}) => {
  const { t } = useTranslation();
  const itemsTitleId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const fieldsAreGray = isDesktop(useLayoutType());
  const { autoPopulateResponsiblePerson } = useConfig<ConfigObject>();
  const { user } = useSession();
  const getOptionName = useOptionNames();
  const rules = useOperationTypePermisions(stockOperationType);

  const getValuesOf = (current?: StockOperationDTO) =>
    getInitialValues({
      me:
        autoPopulateResponsiblePerson && user
          ? { name: inOneLine(user.person?.display || user.display), uuid: user.uuid }
          : null,
      operation: current,
      otherPersonName: t('otherPerson', 'Another person'),
      places,
      requisition,
    });

  // The operation as the server has it, which changes when only part of what was asked for could be done.
  const [operation, setOperation] = useState(stockOperation);
  const [notice, setNotice] = useState<{ reason: string; title: string } | null>(null);
  const [pressed, setPressed] = useState<OperationAction | 'draft' | null>(null);
  const [initialValues] = useState(() => getValuesOf(stockOperation));
  const form = useForm<OperationFormValues>({ defaultValues: initialValues });
  const { control, formState, handleSubmit, reset } = form;
  const { isDirty, isSubmitted, isSubmitting } = formState;
  const { append, fields, remove } = useFieldArray({ control, keyName: 'key', name: 'lines' });
  const finish = useWatch({ control, name: 'finish' });
  const lastAction: OperationAction =
    finish === 'review' ? 'SUBMIT' : rules.requiresDispatchAcknowledgement ? 'DISPATCH' : 'COMPLETE';
  const lastActionName =
    finish === 'review' ? t('sendToReview', 'Send to review') : getOperationActionName(t, lastAction);

  useEffect(() => {
    promptBeforeClosing(() => isDirty);
  }, [isDirty, promptBeforeClosing]);

  const save = async (values: OperationFormValues, action?: OperationAction) => {
    if (!values.lines.length) {
      searchRef.current?.focus();
      return;
    }

    setNotice(null);
    const result = await saveOperation({
      action,
      operation,
      operationType: stockOperationType,
      requisitionUuid: requisition?.uuid,
      rules,
      values,
    });

    if (result.outcome === 'refused') {
      setOperation(result.operation);
      setNotice({
        reason: describeRefusal(t, result.refusal, getOptionName),
        title: t('operationNotSaved', 'The operation could not be saved'),
      });
      return;
    }

    if (result.outcome === 'saved') {
      const title = t('savedButStopped', 'It was saved, but it could not go on');
      try {
        const { data: saved } = await getStockOperation(result.uuid);
        setOperation(saved);
        reset(getValuesOf(saved));
        setTitle(getEditTitle(t, saved));
        setNotice({ reason: describeRefusal(t, result.refusal, getOptionName), title });
      } catch {
        closeWorkspaceWithSavedChanges();
        showSnackbar({
          kind: 'warning',
          subtitle: t('continueFromList', 'Open it from the list of operations to continue.'),
          title,
        });
      }
    } else {
      closeWorkspaceWithSavedChanges();
      showSnackbar({
        kind: 'success',
        subtitle: [result.number, action && translateStockOperationStatus(t, nextStatuses[action])]
          .filter(Boolean)
          .join(': '),
        title: action ? t('operationRegistered', 'Operation registered') : t('draftSaved', 'Draft saved'),
      });
    }
    refreshStock();
  };

  const press = (action?: OperationAction) => {
    setPressed(action ?? 'draft');
    return handleSubmit((values) => save(values, action))();
  };

  const draftName = t('saveDraft', 'Save draft');

  return (
    // The workspace is white on a computer and gray on a tablet or a phone, and a field has to stand out in both.
    <Layer className={styles.layer} level={fieldsAreGray ? 0 : 1}>
      <FormProvider {...form}>
        {/* Enter, which a barcode reader also sends, must not register the operation. */}
        <Form className={styles.form} noValidate onSubmit={(event: React.FormEvent) => event.preventDefault()}>
          <div className={styles.sections}>
            {operation?.status === 'RETURNED' ? (
              <StockNotice
                subtitle={operation.returnReason ?? undefined}
                title={t('operationReturned', 'This operation was returned to be corrected')}
              />
            ) : null}
            {requisition ? (
              <p className={styles.context}>
                {t('attendsRequisition', 'Attends the requisition {{number}}', {
                  number: requisition.operationNumber,
                })}
              </p>
            ) : null}
            <OperationDetailsSection
              operation={operation}
              operationType={stockOperationType}
              places={places}
              requisition={requisition}
              rules={rules}
            />
            <section aria-labelledby={itemsTitleId} className={styles.section}>
              <h3 className={styles.sectionTitle} id={itemsTitleId}>
                {t('operationItems', 'Items ({{total}})', { total: fields.length })}
              </h3>
              {fields.length ? (
                <ol className={styles.lines}>
                  {fields.map(({ key, ...line }, index) => (
                    <OperationItemLine
                      index={index}
                      key={key}
                      line={line}
                      onRemove={() => {
                        remove(index);
                        searchRef.current?.focus();
                      }}
                      operationType={stockOperationType}
                      rules={rules}
                    />
                  ))}
                </ol>
              ) : null}
              <StockItemSearch
                invalidText={
                  isSubmitted && !fields.length
                    ? t('mustAddAtLeastOneItem', 'You must add at least one item')
                    : undefined
                }
                onChoose={(item) => append(createLine(item))}
                ref={searchRef}
              />
            </section>
            <OperationFinishField operationType={stockOperationType} rules={rules} />
          </div>
          <div className={styles.footer}>
            {notice ? <StockNotice kind="error" subtitle={notice.reason} title={notice.title} /> : null}
            <div className={styles.buttonSet}>
              <Button className={styles.button} disabled={isSubmitting} kind="secondary" onClick={() => press()}>
                {isSubmitting && pressed === 'draft' ? <InlineLoading description={draftName} /> : draftName}
              </Button>
              <Button className={styles.button} disabled={isSubmitting} onClick={() => press(lastAction)}>
                {isSubmitting && pressed !== 'draft' ? <InlineLoading description={lastActionName} /> : lastActionName}
              </Button>
            </div>
          </div>
        </Form>
      </FormProvider>
    </Layer>
  );
};

/** Waits for what the form needs to know before anything can be typed in it. */
const OperationLoader: React.FC<Omit<StockOperationFormProps, 'formKey'>> = ({ stockRequisitionUuid, ...props }) => {
  const { t } = useTranslation();
  const {
    destinations,
    error: placesError,
    isLoading: isLoadingPlaces,
    sources,
  } = useOperationPlaces(props.stockOperationType);
  const {
    error: requisitionError,
    isLoading: isLoadingRequisition,
    items: requisition,
  } = useStockOperationAndItems(stockRequisitionUuid);
  const failure = placesError ?? requisitionError;

  if (failure) {
    return (
      <div className={styles.sections}>
        <StockNotice
          kind="error"
          subtitle={getUserFacingErrorMessage(failure, t('tryAgain', 'Try again in a moment.'))}
          title={t('formNotLoaded', 'The form could not be loaded')}
        />
      </div>
    );
  }

  if (isLoadingPlaces || isLoadingRequisition) {
    return (
      <div aria-busy="true" className={styles.sections}>
        <div className={styles.fields}>
          <TextInputSkeleton />
          <TextInputSkeleton />
          <TextInputSkeleton />
          <TextInputSkeleton />
        </div>
      </div>
    );
  }

  return <OperationEditor {...props} places={{ destinations, sources }} requisition={requisition} />;
};

/** An operation that can no longer be changed, with what can still be done with it. */
const FinishedOperation: React.FC<{ operation: StockOperationDTO } & Pick<DefaultWorkspaceProps, 'setTitle'>> = ({
  operation,
  setTitle,
}) => {
  const { t } = useTranslation();
  const { items: current = operation } = useStockOperationAndItems(operation.uuid);
  const title = [translateStockOperationType(t, operation.operationTypeName), operation.operationNumber]
    .filter(Boolean)
    .join(' ');

  useEffect(() => setTitle(title), [setTitle, title]);

  return (
    <div className={styles.sections}>
      <StockOperationDetails operation={current} />
    </div>
  );
};

const StockOperationForm: React.FC<StockOperationFormProps> = ({ formKey, ...props }) => {
  const { setTitle, stockOperation } = props;

  return stockOperation && !stockOperation.permission?.canEdit ? (
    <FinishedOperation key={formKey} operation={stockOperation} setTitle={setTitle} />
  ) : (
    <OperationLoader key={formKey} {...props} />
  );
};

export default StockOperationForm;
