import { render, screen, within } from '@testing-library/react';
import { ClinicalReport, type ClinicalReportProps, ReportDetails } from './clinical-report.component';

vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  getCoreTranslation: (key: string) => `core ${key}`,
}));

const medicalRecordTypeUuid = 'medical-record-type';

const report: ClinicalReportProps = {
  title: 'Imaging report',
  facilityName: 'Test Hospital',
  medicalRecordTypeUuid,
  issuedOn: '2026-12-23T15:04:00.000-0500',
  patient: {
    display: '100248 - Test Patient',
    identifiers: [
      { identifier: 'OLD', voided: true, identifierType: { uuid: medicalRecordTypeUuid, display: 'HC' } },
      { identifier: '100248', identifierType: { uuid: medicalRecordTypeUuid, display: 'HC' } },
      { identifier: '00000001', preferred: true, identifierType: { uuid: 'identity-document', display: 'DNI' } },
    ],
    person: { display: 'Test Patient', birthdate: '1990-01-01', gender: 'F' },
  },
  professional: { name: 'Test Radiologist', professionalRegistration: 'CMP 12345' },
  children: <p>Findings</p>,
};

function detail(term: string) {
  return screen.getByText(term).nextElementSibling;
}

describe('ClinicalReport', () => {
  beforeAll(() => {
    vi.stubGlobal('i18next', { language: 'en' });
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('says who the patient is, when it was issued and who signs it', () => {
    render(<ClinicalReport {...report} />);

    expect(screen.getByRole('heading', { name: 'Imaging report' })).toBeInTheDocument();
    expect(screen.getByText('Test Hospital')).toBeInTheDocument();
    expect(detail('Patient')).toHaveTextContent('Test Patient');
    expect(detail('Medical record no.')).toHaveTextContent('100248');
    expect(detail('DNI')).toHaveTextContent('00000001');
    expect(detail('Age')).toHaveTextContent(/^\d+ years/);
    expect(detail('Sex')).toHaveTextContent('core female');
    expect(detail('Issued on')).toHaveTextContent('2026');
    expect(screen.getByText('Findings')).toBeInTheDocument();
    expect(screen.getByText('Test Radiologist')).toBeInTheDocument();
    expect(screen.getByText('Registration no. CMP 12345')).toBeInTheDocument();
    expect(screen.getByText('Signature and seal')).toBeInTheDocument();
  });

  it('leaves the line to fill in by hand when the professional has no registration number', () => {
    render(<ClinicalReport {...report} professional={{ name: 'Test Assistant' }} />);

    expect(screen.queryByText('Test Assistant')).not.toBeInTheDocument();
    expect(screen.getByText('Name, signature, seal and registration no.')).toBeInTheDocument();
  });

  it('shows a dash for each missing data', () => {
    render(<ClinicalReport {...report} issuedOn={null} patient={{ display: 'Test Patient' }} />);

    expect(detail('Patient')).toHaveTextContent('Test Patient');
    for (const term of ['Medical record no.', 'Age', 'Sex', 'Issued on']) {
      expect(detail(term)).toHaveTextContent('—');
    }
  });
});

describe('ReportDetails', () => {
  it('pairs each term with its value', () => {
    const { container } = render(<ReportDetails items={[{ term: 'Service', value: 'Emergency' }]} />);

    expect(within(container).getByRole('term')).toHaveTextContent('Service');
    expect(within(container).getByRole('definition')).toHaveTextContent('Emergency');
  });
});
