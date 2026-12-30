import { Select, SelectItem } from '@carbon/react';
import React, { type ComponentPropsWithoutRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { OrthancConfiguration } from '../../types';

interface ImagingServerSelectProps
  extends Omit<ComponentPropsWithoutRef<typeof Select>, 'children' | 'id' | 'labelText'> {
  servers?: Array<OrthancConfiguration>;
}

/** Its value is the server id as text, or an empty text until a server is chosen. */
const ImagingServerSelect = React.forwardRef<HTMLSelectElement, ImagingServerSelectProps>(
  ({ servers, ...selectProps }, ref) => {
    const { t } = useTranslation();

    return (
      <Select {...selectProps} id="imaging-server" labelText={t('imagingServer', 'Imaging server')} ref={ref}>
        <SelectItem text={t('chooseAnOption', 'Choose an option')} value="" />
        {(servers ?? []).map(({ id, orthancBaseUrl }) => (
          <SelectItem key={id} text={orthancBaseUrl} value={String(id)} />
        ))}
      </Select>
    );
  },
);

ImagingServerSelect.displayName = 'ImagingServerSelect';

export default ImagingServerSelect;
