import routes from './routes.json';

const fullWidthChartExtensions = [
  'vitals-overview-widget',
  'consulta-externa-vitals-overview-widget',
  'vitals-details-widget',
  'biometrics-overview-widget',
  'biometrics-details-widget',
];

describe('vitals and biometrics route layout contract', () => {
  it('requires observation access before mounting the patient weight in visit workspaces', () => {
    expect(routes.extensions.find(({ name }) => name === 'weight-tile')).toMatchObject({
      slot: 'visit-form-header-slot',
      privileges: 'Get Observations',
    });
  });

  it.each(fullWidthChartExtensions)('renders %s across the available dashboard width', (extensionName) => {
    expect(routes.extensions.find(({ name }) => name === extensionName)).toMatchObject({
      meta: expect.objectContaining({ fullWidth: true }),
    });
  });
});
