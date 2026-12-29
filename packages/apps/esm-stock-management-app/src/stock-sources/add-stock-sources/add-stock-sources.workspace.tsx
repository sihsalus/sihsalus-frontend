import { getUserFacingErrorMessage, showSnackbar, useConfig } from '@openmrs/esm-framework';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type ConfigObject } from '../../config-schema';
import { type StockSource } from '../../core/api/types/stockOperation/StockSource';
import {
  FieldGrid,
  SelectField,
  TextField,
  withCurrent,
} from '../../core/components/form-fields/form-fields.component';
import {
  type FormNotice,
  SaveButtons,
  StockForm,
  type StockFormProps,
  usePromptBeforeClosing,
} from '../../core/components/stock-form/stock-form.component';
import { useConcept } from '../../stock-lookups/stock-lookups.resource';
import { refreshStock } from '../../utils';
import { saveStockSource } from '../stock-sources.resource';

interface SourceFormValues {
  acronym: string;
  name: string;
  typeUuid: string;
}

type SourceFormProps = StockFormProps & {
  /** The source to change. Without it, the form registers a new one. */
  model?: StockSource;
};

const SourceEditor: React.FC<Omit<SourceFormProps, 'formKey'>> = ({
  closeWorkspace,
  closeWorkspaceWithSavedChanges,
  model,
  promptBeforeClosing,
}) => {
  const { t } = useTranslation();
  const { stockSourceTypeUUID } = useConfig<ConfigObject>();
  const { error: hasFailed, isLoading, items } = useConcept(stockSourceTypeUUID);
  const types = (items.answers ?? []).map(({ display, uuid }) => ({ label: display, value: uuid }));
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
  } = useForm<SourceFormValues>({
    defaultValues: {
      acronym: model?.acronym ?? '',
      name: model?.name ?? '',
      typeUuid: model?.sourceType?.uuid ?? '',
    },
  });
  const required = t('required', 'Required');

  usePromptBeforeClosing(isDirty, promptBeforeClosing);

  const save = async ({ acronym, name, typeUuid }: SourceFormValues) => {
    setNotice(null);
    try {
      await saveStockSource({ acronym: acronym.trim(), name: name.trim(), sourceType: typeUuid }, model?.uuid);
    } catch (refusal) {
      setNotice({
        reason: getUserFacingErrorMessage(refusal, t('tryAgain', 'Try again in a moment.')),
        title: t('sourceNotSaved', 'The source could not be saved'),
      });
      return;
    }
    closeWorkspaceWithSavedChanges();
    showSnackbar({ kind: 'success', subtitle: name.trim(), title: t('sourceSaved', 'Source saved') });
    refreshStock();
  };

  return (
    <StockForm
      buttons={<SaveButtons isSaving={isSubmitting} onCancel={() => closeWorkspace()} />}
      notice={notice}
      onSubmit={handleSubmit(save)}
    >
      <FieldGrid>
        <TextField
          control={control}
          label={t('fullName', 'Full name')}
          maxLength={255}
          name="name"
          rules={{ validate: (name: string) => Boolean(name.trim()) || required }}
        />
        <TextField
          control={control}
          helperText={t('acronymHelp', 'For example, CENARES')}
          label={t('acronymOrCode', 'Acronym or code (optional)')}
          maxLength={255}
          name="acronym"
        />
        <SelectField
          control={control}
          emptyText={isLoading ? t('loading', 'Loading') : undefined}
          helperText={hasFailed ? t('optionsNotLoaded', 'The options could not be loaded.') : undefined}
          label={t('sourceType', 'Source type')}
          name="typeUuid"
          options={withCurrent(types, model?.sourceType?.display ?? '', model?.sourceType?.uuid)}
          rules={{ required }}
        />
      </FieldGrid>
    </StockForm>
  );
};

/** Registers where the stock comes from or goes to outside the establishment, or changes it. */
const StockSourceForm: React.FC<SourceFormProps> = ({ formKey, ...props }) => <SourceEditor key={formKey} {...props} />;

export default StockSourceForm;
