import { TextInput } from '@carbon/react';
import {
  getUserFacingErrorMessage,
  isDesktop,
  restBaseUrl,
  showSnackbar,
  useLayoutType,
  useSession,
} from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useEffect, useId, useState } from 'react';
import { type Control, useController, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type UserRoleScope } from '../../core/api/types/identity/UserRoleScope';
import {
  CheckboxField,
  CheckboxListField,
  ChoiceField,
  DateField,
  FieldGrid,
  type FieldOption,
  SelectField,
  WholeRow,
  withCurrent,
} from '../../core/components/form-fields/form-fields.component';
import {
  FormLoader,
  type FormNotice,
  FormSection,
  SaveButtons,
  StockForm,
  type StockFormProps,
  usePromptBeforeClosing,
} from '../../core/components/stock-form/stock-form.component';
import { StockNotice } from '../../core/components/stock-notice/stock-notice.component';
import { type PersonOption, UserPicker } from '../../core/components/user-picker/user-picker.component';
import { parseDay, toServerDay } from '../../core/utils/calendar-day';
import { translateStockLocation, translateStockOperationType } from '../../core/utils/translationUtils';
import { useStockOperationTypes, useStockTagLocations } from '../../stock-lookups/stock-lookups.resource';
import { handleMutate } from '../../utils';
import { getUserName, saveUserRoleScope, useStockRoles } from '../stock-user-role-scopes.resource';

interface ScopeFormValues {
  activeFrom: Date | null;
  activeTo: Date | null;
  enabled: boolean;
  /** For each place, whether it also counts for the places inside it. */
  includesInside: Record<string, boolean>;
  operationTypeUuids: Array<string>;
  person: PersonOption | null;
  placeUuids: Array<string>;
  role: string;
  validity: 'dates' | 'permanent';
}

type ScopeFormProps = StockFormProps & {
  /** The scope to change. Without it, the form registers a new one. */
  model?: UserRoleScope;
};

function PersonField({ control, onPersonChange }: { control: Control<ScopeFormValues>; onPersonChange: () => void }) {
  const { t } = useTranslation();
  const { user } = useSession();
  const { field, fieldState } = useController({
    control,
    name: 'person',
    rules: {
      validate: (person: PersonOption | null) => {
        if (!person) {
          return t('required', 'Required');
        }
        return person.uuid !== user?.uuid || t('ownScope', 'Only somebody else can change your own scope.');
      },
    },
  });

  return (
    <UserPicker
      invalidText={fieldState.error?.message}
      label={t('user', 'User')}
      onChange={(person) => {
        if (person?.uuid !== field.value?.uuid) {
          onPersonChange();
        }
        field.onChange(person);
      }}
      ref={field.ref}
      value={field.value}
    />
  );
}

type ScopeEditorProps = Omit<ScopeFormProps, 'formKey'> & {
  operationTypes: Array<FieldOption>;
  places: Array<FieldOption>;
};

const ScopeEditor: React.FC<ScopeEditorProps> = ({
  closeWorkspace,
  closeWorkspaceWithSavedChanges,
  model,
  operationTypes,
  places,
  promptBeforeClosing,
}) => {
  const { t } = useTranslation();
  const nameId = useId();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
    setValue,
  } = useForm<ScopeFormValues>({
    defaultValues: {
      activeFrom: parseDay(model?.activeFrom) ?? dayjs().startOf('day').toDate(),
      activeTo: parseDay(model?.activeTo),
      enabled: model?.enabled ?? true,
      includesInside: Object.fromEntries(
        places.map(({ value }) => [
          value,
          Boolean(model?.locations?.find(({ locationUuid }) => locationUuid === value)?.enableDescendants),
        ]),
      ),
      operationTypeUuids: operationTypes
        .map(({ value }) => value)
        .filter((uuid) => model?.operationTypes?.some(({ operationTypeUuid }) => operationTypeUuid === uuid)),
      person: model?.userUuid ? { name: getUserName(model), uuid: model.userUuid } : null,
      placeUuids: places
        .map(({ value }) => value)
        .filter((uuid) =>
          model ? model.locations?.some(({ locationUuid }) => locationUuid === uuid) : places.length === 1,
        ),
      role: model?.role ?? '',
      validity: model && !model.permanent ? 'dates' : 'permanent',
    },
  });
  const person = useWatch({ control, name: 'person' });
  const validity = useWatch({ control, name: 'validity' });
  const { error: rolesFailed, isLoading: isLoadingRoles, roles } = useStockRoles(person?.uuid);
  const required = t('required', 'Required');

  usePromptBeforeClosing(isDirty, promptBeforeClosing);

  useEffect(() => {
    if (!model && roles.length === 1) {
      setValue('role', roles[0], { shouldValidate: true });
    }
  }, [model, roles, setValue]);

  const getRoleHelp = () => {
    if (!person || isLoadingRoles) {
      return undefined;
    }
    if (rolesFailed) {
      return t('optionsNotLoaded', 'The options could not be loaded.');
    }
    if (!roles.length) {
      return t('noStockRole', 'This person has no inventory role yet. Ask for one to be given to them first.');
    }
    return model?.role && !roles.includes(model.role)
      ? t('roleNotHeld', 'This person no longer has the role {{role}}, so the scope has no effect.', {
          interpolation: { escapeValue: false },
          role: model.role,
        })
      : undefined;
  };

  const getRolePrompt = () => {
    if (!person) {
      return t('choosePersonFirst', 'Choose the person first');
    }
    return isLoadingRoles ? t('loading', 'Loading') : undefined;
  };

  const save = async (values: ScopeFormValues) => {
    const isPermanent = values.validity === 'permanent';

    setNotice(null);
    try {
      await saveUserRoleScope(
        {
          activeFrom: isPermanent || !values.activeFrom ? null : toServerDay(values.activeFrom),
          activeTo: isPermanent || !values.activeTo ? null : toServerDay(values.activeTo),
          enabled: values.enabled,
          locations: values.placeUuids.map((locationUuid) => ({
            enableDescendants: Boolean(values.includesInside[locationUuid]),
            locationUuid,
          })),
          operationTypes: values.operationTypeUuids.map((operationTypeUuid) => ({ operationTypeUuid })),
          permanent: isPermanent,
          role: values.role,
          ...(model ? {} : { userUuid: values.person?.uuid }),
        },
        model?.uuid,
      );
    } catch (refusal) {
      setNotice({
        reason: getUserFacingErrorMessage(refusal, t('tryAgain', 'Try again in a moment.')),
        title: t('scopeNotSaved', 'The scope could not be saved'),
      });
      return;
    }
    closeWorkspaceWithSavedChanges();
    showSnackbar({ kind: 'success', subtitle: values.person?.name, title: t('scopeSaved', 'Scope saved') });
    handleMutate(`${restBaseUrl}/stockmanagement/userrolescope`);
  };

  return (
    <StockForm
      buttons={<SaveButtons isSaving={isSubmitting} onCancel={() => closeWorkspace()} />}
      notice={notice}
      onSubmit={handleSubmit(save)}
    >
      <FormSection title={t('personAndRole', 'Person and role')}>
        <FieldGrid>
          {model ? (
            <TextInput id={nameId} labelText={t('user', 'User')} readOnly size={size} value={person?.name ?? ''} />
          ) : (
            <PersonField control={control} onPersonChange={() => setValue('role', '')} />
          )}
          <SelectField
            control={control}
            emptyText={getRolePrompt()}
            helperText={getRoleHelp()}
            label={t('role', 'Role')}
            name="role"
            options={withCurrent(
              roles.map((role) => ({ label: role, value: role })),
              model?.role ?? '',
              model?.role,
            )}
            rules={{ required: getRoleHelp() ?? required }}
          />
        </FieldGrid>
      </FormSection>
      <FormSection title={t('scopeReach', 'What they can do and where')}>
        <CheckboxListField
          allText={t('allOperations', 'All the operations')}
          control={control}
          label={t('operations', 'Operations')}
          name="operationTypeUuids"
          options={operationTypes}
          rules={{
            validate: (chosen: Array<string>) =>
              chosen.length > 0 || t('chooseAnOperation', 'Choose at least one operation'),
          }}
        />
        {places.length ? (
          <CheckboxListField
            control={control}
            label={t('stockPlaces', 'Places')}
            name="placeUuids"
            options={places}
            renderDetails={({ label: place, value }) => (
              <CheckboxField
                control={control}
                label={t('placesInsideToo', 'Also the places inside {{place}}', {
                  interpolation: { escapeValue: false },
                  place,
                })}
                name={`includesInside.${value}`}
              />
            )}
            rules={{
              validate: (chosen: Array<string>) => chosen.length > 0 || t('chooseAPlace', 'Choose at least one place'),
            }}
          />
        ) : (
          <StockNotice
            subtitle={t(
              'noStockPlacesHelp',
              'Tag a location as Main Store, Main Pharmacy or Dispensary to keep stock in it.',
            )}
            title={t('noStockPlaces', 'There are no places to keep stock')}
          />
        )}
      </FormSection>
      <FormSection title={t('validity', 'Validity')}>
        <FieldGrid>
          <WholeRow>
            <ChoiceField
              control={control}
              label={t('scopeLength', 'How long it lasts')}
              name="validity"
              options={[
                { label: t('permanent', 'Permanent'), value: 'permanent' },
                { label: t('betweenDates', 'Between two dates'), value: 'dates' },
              ]}
            />
          </WholeRow>
          {validity === 'dates' ? (
            <>
              <DateField
                control={control}
                label={t('activeFrom', 'From')}
                name="activeFrom"
                rules={{ deps: ['activeTo'], required }}
              />
              <DateField
                control={control}
                label={t('activeTo', 'Until')}
                name="activeTo"
                rules={{
                  validate: (last: Date | null, { activeFrom }: ScopeFormValues) => {
                    if (!last) {
                      return required;
                    }
                    if (activeFrom && dayjs(last).isBefore(activeFrom, 'day')) {
                      return t('endsBeforeStart', 'It cannot end before it starts');
                    }
                    return (
                      !dayjs(last).isBefore(dayjs(), 'day') || t('dateBeforeToday', 'This date has already passed')
                    );
                  },
                }}
              />
            </>
          ) : null}
          {model ? (
            <WholeRow>
              <CheckboxField
                control={control}
                helperText={t('enabledHelp', 'While it is not enabled, the person cannot use it.')}
                label={t('enabled', 'Enabled')}
                name="enabled"
              />
            </WholeRow>
          ) : null}
        </FieldGrid>
      </FormSection>
    </StockForm>
  );
};

/** Gives a person the places and operations of the stock that they can see and register, or changes them. */
const UserRoleScopeForm: React.FC<ScopeFormProps> = ({ formKey, ...props }) => {
  const { t } = useTranslation();
  const { error: placesFailed, isLoading: isLoadingPlaces, stockLocations } = useStockTagLocations();
  const { error: typesFailed, isLoading: isLoadingTypes, types } = useStockOperationTypes();
  const places = (props.model?.locations ?? []).reduce(
    (options, { locationName, locationUuid }) =>
      withCurrent(options, translateStockLocation(t, locationName), locationUuid),
    stockLocations.map(({ id, name }) => ({ label: translateStockLocation(t, name), value: id })),
  );

  return (
    <FormLoader error={placesFailed ?? typesFailed} isLoading={isLoadingPlaces || isLoadingTypes}>
      <ScopeEditor
        key={formKey}
        {...props}
        operationTypes={(types.results ?? []).map(({ name, uuid }) => ({
          label: translateStockOperationType(t, name),
          value: uuid,
        }))}
        places={places}
      />
    </FormLoader>
  );
};

export default UserRoleScopeForm;
