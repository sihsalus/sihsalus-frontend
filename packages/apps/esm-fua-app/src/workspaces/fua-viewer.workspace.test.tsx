import { openmrsFetch } from '@openmrs/esm-framework';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SWRConfig } from 'swr';

import FuaViewerPage from '../fua-viewer-page/fua-viewer-page.component';
import FuaEncounterWorkspace from './fua-encounter.workspace';
import FuaViewerWorkspace from './fua-viewer.workspace';

const auth = vi.hoisted(() => ({ canRead: true }));
vi.mock('@sihsalus/esm-rbac', () => ({
  RequirePrivilege: ({ privilege, children }: { privilege: string; children: ReactNode }) =>
    auth.canRead && privilege === 'app:home.fua' ? children : null,
}));
vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  openmrsFetch: vi.fn(),
  useConfig: () => ({ fuaApiBasePath: '/ws/module/fua' }),
  Workspace2: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  useVisitOrOfflineVisit: () => ({ currentVisit: { uuid: 'different-visit' }, isLoading: false }),
}));
vi.mock('react-i18next', async () => {
  const { default: messages } = await import('../../translations/es.json');
  const t = (key: keyof typeof messages, fallback: string) => messages[key] ?? fallback;
  return { useTranslation: () => ({ t }) };
});

const pending = { version: 1, activo: true, fuaEstado: { id: 1, nombre: 'PENDIENTE' } };
const first = { ...pending, fuaGeneratorUuid: 'document-one', id: 1, uuid: 'fua-one', visitUuid: 'visit/one' };
const second = { ...pending, fuaGeneratorUuid: 'document-two', id: 2, uuid: 'fua-two', visitUuid: 'visit-two' };
const renderPath = '/ws/module/fua/solicitudes/vista';
const renderDocument = vi.fn<(path: string) => Promise<Response>>();
const response = (html: string) => new Response(html, { headers: { 'Content-Type': 'text/html;charset=UTF-8' } });
const selection = (patientUuid = 'patient-one') => ({
  workspaceName: 'fua-viewer-workspace',
  windowName: 'patient-chart-fua',
  isRootWorkspace: true,
  showActionMenu: true,
  windowProps: null,
  launchChildWorkspace: vi.fn(),
  closeWorkspace: vi.fn(),
  groupProps: { patientUuid, patient: null, visitContext: null, mutateVisitContext: null },
});

function viewer(ids: { fuaId?: string; visitUuid?: string }, patientUuid?: string) {
  return <FuaViewerWorkspace {...selection(patientUuid)} workspaceProps={ids} />;
}

function mount(element: ReactNode) {
  const cache = new Map();
  return render(element, {
    wrapper: ({ children }) => (
      <SWRConfig value={{ provider: () => cache, shouldRetryOnError: false, revalidateOnFocus: false }}>
        {children}
      </SWRConfig>
    ),
  });
}

let rows: Array<typeof first>;
beforeEach(() => {
  auth.canRead = true;
  rows = [second, first];
  renderDocument.mockReset().mockImplementation(async () => response('<table><tr><td>FUA ficticio</td></tr></table>'));
  vi.mocked(openmrsFetch)
    .mockReset()
    .mockImplementation(async (url) => {
      if (url === '/ws/module/fua/patient/patient-one') return Object.assign(new Response(), { data: rows });
      if (url === '/ws/module/fua/patient/patient-two') return Object.assign(new Response(), { data: [second] });
      if (url.startsWith(renderPath)) return Object.assign(await renderDocument(url), { data: null });
      throw new Error('Unexpected synthetic request');
    });
  vi.spyOn(window, 'fetch').mockResolvedValue(response('¡Servidor Express en funcionamiento!'));
});

afterEach(() => {
  vi.restoreAllMocks();
});

it('opens the selected chart row via OpenMRS without sending its identifier to the gateway root', async () => {
  mount(viewer({ fuaId: first.uuid }));
  const iframe = await screen.findByTitle('Documento FUA');
  expect(iframe.getAttribute('srcdoc')).toContain('FUA ficticio');
  expect(iframe).toHaveAttribute('sandbox', '');
  expect(iframe).toHaveAttribute('referrerpolicy', 'no-referrer');
  expect(openmrsFetch).toHaveBeenCalledWith(
    renderPath,
    expect.objectContaining({
      method: 'POST',
      headers: { Accept: 'text/html', 'Content-Type': 'application/json' },
      body: {
        id: 1,
        uuid: first.uuid,
        visitUuid: first.visitUuid,
        version: 1,
        estadoId: 1,
        fuaGeneratorUuid: 'document-one',
      },
      rejectOnAuthFailure: true,
    }),
  );
  expect(window.fetch).not.toHaveBeenCalled();
});

it('uses the requested visit instead of a different current visit in the encounter workspace', async () => {
  mount(<FuaEncounterWorkspace {...selection()} workspaceProps={{ visitUuid: second.visitUuid }} />);
  expect((await screen.findByTitle('Documento FUA')).getAttribute('srcdoc')).toContain('FUA ficticio');
  expect(openmrsFetch).toHaveBeenCalledWith(
    renderPath,
    expect.objectContaining({ body: expect.objectContaining({ uuid: second.uuid, visitUuid: second.visitUuid }) }),
  );
  expect(window.fetch).not.toHaveBeenCalled();
});

it('never treats the encounter identifier as an alternative form for a different visit', async () => {
  mount(<FuaEncounterWorkspace {...selection()} workspaceProps={{ encounterUuid: first.uuid }} />);
  await screen.findByRole('alert');
  expect(renderDocument).not.toHaveBeenCalled();
  expect(window.fetch).not.toHaveBeenCalled();
});

it('can retry a failed patient list before requesting the document', async () => {
  vi.mocked(openmrsFetch).mockRejectedValueOnce(new Error('synthetic offline error'));
  mount(viewer({ fuaId: first.uuid }));
  expect(await screen.findByRole('alert')).not.toHaveTextContent('synthetic offline error');
  expect(renderDocument).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await screen.findByTitle('Documento FUA');
  expect(renderDocument).toHaveBeenCalledTimes(1);
});

it('does not request patient data without read access', () => {
  auth.canRead = false;
  mount(viewer({ fuaId: first.uuid }));
  expect(openmrsFetch).not.toHaveBeenCalled();
  expect(window.fetch).not.toHaveBeenCalled();
});

it.each([
  ['no selection', {}, [first, second]],
  ['other patient', { fuaId: 'other-fua' }, [first]],
  ['mismatched visit', { fuaId: first.uuid, visitUuid: second.visitUuid }, [first, second]],
  ['duplicate form', { fuaId: first.uuid }, [first, { ...second, uuid: first.uuid }]],
  ['empty identifier', { visitUuid: first.visitUuid }, [{ ...first, uuid: '' }]],
  ['missing visit', { fuaId: first.uuid }, [{ ...first, visitUuid: '' }]],
  ['same visit twice', { fuaId: first.uuid }, [first, { ...second, visitUuid: first.visitUuid }]],
] as const)('does not render an ambiguous visit (%s)', async (_, ids, orders) => {
  rows = [...orders];
  mount(viewer(ids));
  await screen.findByRole('alert');
  expect(renderDocument).not.toHaveBeenCalled();
  expect(window.fetch).not.toHaveBeenCalled();
  expect(screen.queryByTitle('Documento FUA')).toBeNull();
});

it.each(['visit', 'request'])('directs a known duplicate to the insurance team when selected by %s', async (source) => {
  rows = [first, { ...second, visitUuid: first.visitUuid }];
  mount(viewer(source === 'visit' ? { visitUuid: first.visitUuid } : { fuaId: first.uuid }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Hay varias solicitudes. Consulte a Seguros.');
  expect(screen.queryByRole('button', { name: 'Abrir gestión FUA' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  expect(renderDocument).not.toHaveBeenCalled();
});

it('stops on a conflict discovered after fetching the patient list', async () => {
  renderDocument.mockRejectedValueOnce({
    response: new Response(null, { status: 409 }),
    responseBody: 'private detail',
  });
  mount(viewer({ visitUuid: first.visitUuid }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Actualice la lista. Si persiste, consulte a Seguros.');
  expect(alert).not.toHaveTextContent('private detail');
  expect(screen.queryByRole('button', { name: 'Abrir gestión FUA' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  expect(screen.queryByTitle('Documento FUA')).toBeNull();
});

it('discards delayed responses after selecting another FUA and clears the preview on a patient change', async () => {
  let finish: (value: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  renderDocument.mockReturnValueOnce(pending);
  const { rerender } = mount(viewer({ fuaId: first.uuid }));
  await waitFor(() => expect(renderDocument).toHaveBeenCalledTimes(1));
  rerender(viewer({ fuaId: second.uuid }));
  const current = await screen.findByTitle('Documento FUA');
  await act(async () => finish(response('<h1>FUA anterior</h1>')));
  expect(current.getAttribute('srcdoc')).toContain('FUA ficticio');
  expect(current.getAttribute('srcdoc')).not.toContain('FUA anterior');
  rerender(viewer({ fuaId: first.uuid }, 'patient-two'));
  expect(screen.queryByTitle('Documento FUA')).toBeNull();
  await screen.findByRole('alert');
  expect(renderDocument).toHaveBeenCalledTimes(2);
});

it.each([401, 403, 503])('offers a safe retry after HTTP %s without exposing the response', async (status) => {
  renderDocument.mockRejectedValueOnce(Object.assign(new Error('private detail'), { status }));
  mount(viewer({ visitUuid: first.visitUuid }));
  const error = await screen.findByRole('alert');
  expect(error).not.toHaveTextContent('private detail');
  expect(screen.queryByTitle('Documento FUA')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await screen.findByTitle('Documento FUA');
  expect(renderDocument).toHaveBeenCalledTimes(2);
});

it.each([
  ['plain text', new Response('ok')],
  ['service status', response('¡Servidor Express en funcionamiento!')],
  ['empty document', response('  ')],
  ['login redirect', Object.defineProperty(response('<html>Login</html>'), 'redirected', { value: true })],
])('rejects %s instead of showing it as a document', async (_, invalid) => {
  renderDocument.mockResolvedValueOnce(invalid);
  mount(viewer({ fuaId: first.uuid }));
  await screen.findByRole('alert');
  expect(screen.queryByTitle('Documento FUA')).toBeNull();
});

it('keeps the standalone template viewer but never displays the generator status as a form', async () => {
  mount(<FuaViewerPage />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Error al cargar el visor de FUA');
  expect(screen.getByRole('button', { name: 'Abrir gestión FUA' })).toBeInTheDocument();
  expect(document.querySelector('iframe')).toBeNull();
  expect(openmrsFetch).not.toHaveBeenCalled();
});

it('shows a standalone HTML template without sending any patient identifier', async () => {
  vi.mocked(window.fetch).mockResolvedValueOnce(response('<h1>Plantilla ficticia</h1>'));
  mount(<FuaViewerPage />);
  await waitFor(() => expect(document.querySelector('iframe')?.srcdoc).toContain('Plantilla ficticia'));
  expect(window.fetch).toHaveBeenCalledWith(
    '/services/fua-generator',
    expect.objectContaining({ signal: expect.anything() }),
  );
  expect(openmrsFetch).not.toHaveBeenCalled();
});

it('only opens the selected current row when another request is cancelled', async () => {
  rows = [{ ...second, visitUuid: first.visitUuid, fuaEstado: { id: 6, nombre: 'CANCELADO' } }, first];
  mount(viewer({ fuaId: first.uuid }));
  await screen.findByTitle('Documento FUA');
  expect(openmrsFetch).toHaveBeenCalledWith(
    renderPath,
    expect.objectContaining({ body: expect.objectContaining({ uuid: first.uuid }) }),
  );
  expect(renderDocument).toHaveBeenCalledTimes(1);
});

it.each(['cancelled', 'just a visit'])('never substitutes a different request for a %s selection', async (kind) => {
  rows = [{ ...second, visitUuid: first.visitUuid, fuaEstado: { id: 6, nombre: 'Cancelado' } }, first];
  mount(viewer(kind === 'cancelled' ? { fuaId: second.uuid } : { visitUuid: first.visitUuid }));
  await screen.findByRole('alert');
  expect(renderDocument).not.toHaveBeenCalled();
  expect(window.fetch).not.toHaveBeenCalled();
});
