import { useLayoutType } from '@openmrs/esm-framework';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Field, Form, Formik } from 'formik';

import { RegistrationLayout } from './registration-layout.component';
import { PendingFieldsSummary, RegistrationProgressProvider } from './registration-progress.component';

const requiredFields = ['givenName', 'familyName'];

function validate(values: Record<string, string>) {
  return Object.fromEntries(requiredFields.filter((name) => !values[name]).map((name) => [name, 'required']));
}

function renderForm({ isActive = true } = {}) {
  render(
    <Formik initialValues={{ givenName: '', familyName: '', religion: '' }} validate={validate} onSubmit={vi.fn()}>
      <Form>
        <RegistrationProgressProvider isActive={isActive}>
          <RegistrationLayout
            title="Create new patient"
            sections={[
              { id: 'demographics', label: 'Basic information' },
              { id: 'filiation', label: 'Filiation' },
            ]}
            onSectionSelect={vi.fn()}
            actions={<PendingFieldsSummary canSubmit />}
          >
            <section data-registration-section id="demographics">
              <Field aria-label="First name" aria-required="true" name="givenName" />
              <Field aria-label="Family name" aria-required="true" name="familyName" />
            </section>
            <section data-registration-section id="filiation">
              <Field aria-label="Religion" name="religion" />
            </section>
          </RegistrationLayout>
        </RegistrationProgressProvider>
      </Form>
    </Formik>,
  );
}

describe('registration progress', () => {
  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
  });

  it('tells what is missing in each section and takes the person there', async () => {
    const user = userEvent.setup();
    renderForm();

    const pendingButton = await screen.findByRole('button', { name: '2 fields missing' });
    expect(screen.getByRole('link', { name: 'Basic information 2 fields missing' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Filiation Optional' })).toBeInTheDocument();

    await user.click(pendingButton);
    expect(screen.getByRole('textbox', { name: 'First name' })).toHaveFocus();
  });

  it('confirms when there is nothing left to fill in', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByRole('textbox', { name: 'First name' }), 'Rosa');
    await user.type(screen.getByRole('textbox', { name: 'Family name' }), 'Quispe');

    expect(await screen.findByText('Ready to register')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Basic information Complete' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /missing/ })).not.toBeInTheDocument();
  });

  it('stays quiet while editing a patient', async () => {
    renderForm({ isActive: false });

    await waitFor(() => expect(screen.getByRole('link', { name: 'Basic information' })).toBeInTheDocument());
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.queryByText(/missing|Optional/)).not.toBeInTheDocument();
  });
});
