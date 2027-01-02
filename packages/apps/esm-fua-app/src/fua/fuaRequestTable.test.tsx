import { openmrsFetch, showSnackbar, useSession } from '@openmrs/esm-framework';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';

import type { FuaRequest } from '../hooks/useFuaRequests';
import FuaRequestTable from './fuaRequestTable';

vi.mock('./fua-date-range-picker.component', () => ({
  FuaDateRangePicker: () => null,
}));

const request: FuaRequest = {
  id: 42,
  uuid: 'synthetic-fua',
  visitUuid: 'synthetic-visit',
  version: 2,
  activo: true,
  fuaGeneratorUuid: 'document-42',
  fuaEstado: { id: 1, nombre: 'PENDIENTE', uuid: 'pending', activo: true },
  name: 'Synthetic request',
  numeroFua: 'TEST-42',
  payload: '{}',
  fechaCreacion: Date.UTC(2026, 0, 1),
  fechaActualizacion: Date.UTC(2026, 0, 1),
};

const selectedRequest = {
  id: request.id,
  uuid: request.uuid,
  visitUuid: request.visitUuid,
  version: 2,
  estadoId: 1,
  fuaGeneratorUuid: 'document-42',
};

const emptyMessage = 'No se encontraron solicitudes FUA';
const listRequests = vi.fn<() => Promise<unknown>>();
const updateStatus = vi.fn<() => Promise<void>>();
const pdfWithSignature = '%PDF-1.4\n% synthetic document\n%%EOF';
let pdfBody: BodyInit;

function renderTable(cachedPayload?: unknown, statusFilter = 'all') {
  const cache = new Map();
  if (cachedPayload !== undefined) {
    cache.set('/ws/module/fua/list', { data: { data: cachedPayload } });
  }
  return render(
    <SWRConfig
      value={{
        provider: () => cache,
        shouldRetryOnError: false,
        revalidateOnFocus: false,
      }}
    >
      <FuaRequestTable statusFilter={statusFilter} />
    </SWRConfig>,
  );
}

async function downloadFua() {
  renderTable();
  fireEvent.click(await screen.findByRole('button', { name: 'Descargar FUA' }));
}

const digitizerPrivileges = ['app:home.fua', 'app:home.fua.editar', 'Read Fua', 'Update Fua'];

function setPrivileges(names: Array<string>) {
  vi.mocked(useSession).mockReturnValue({
    user: { roles: [], privileges: names.map((name) => ({ name })) },
  } as ReturnType<typeof useSession>);
}

beforeEach(() => {
  setPrivileges(digitizerPrivileges);
  listRequests.mockReset().mockResolvedValue([request]);
  updateStatus.mockReset().mockResolvedValue(undefined);
  pdfBody = pdfWithSignature;

  vi.mocked(openmrsFetch).mockImplementation(async (url) => {
    if (url === '/ws/module/fua/list') {
      return Object.assign(new Response(), { data: await listRequests() });
    }
    if (url === '/ws/module/fua/estado/list/') {
      return Object.assign(new Response(), {
        data: [
          { id: 3, uuid: 'approved', nombre: 'APROBADO' },
          { id: 5, uuid: 'synthetic-state', nombre: 'EMITIDO', activo: true },
        ],
      });
    }
    if (url.includes('/visit/synthetic-visit?')) {
      return Object.assign(new Response(), {
        data: { patient: { identifiers: [] } },
      });
    }
    if (url === '/ws/module/fua/solicitudes/vista') {
      return Object.assign(new Response('<h1>FUA ficticio</h1>', { headers: { 'Content-Type': 'text/html' } }), {
        data: null,
      });
    }
    if (url === '/ws/module/fua/solicitudes/pdf') {
      return Object.assign(
        new Response(pdfBody, {
          headers: { 'Content-Type': 'application/pdf' },
        }),
        { data: null },
      );
    }
    if (url === '/ws/module/fua/solicitudes/emitir') {
      await updateStatus();
      return Object.assign(new Response(null, { status: 204 }), { data: null });
    }
    throw new Error('Unexpected synthetic test request');
  });

  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:synthetic-fua');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('FUA request table', () => {
  it('rechecks the SETI-SIS catalogue on refresh and never counts an issued FUA as sent', async () => {
    const fetch = vi.mocked(openmrsFetch).getMockImplementation();
    if (!fetch) throw new Error('Missing mock for FUA endpoints');
    const sent = { id: 20, uuid: 'sent', nombre: 'Enviado a SETI-SIS', activo: true };
    const issued = { ...request, fuaEstado: { id: 5, uuid: 'issued', nombre: 'EMITIDO', activo: true } };
    let configured = false;
    listRequests.mockResolvedValue([issued]);
    vi.mocked(openmrsFetch).mockImplementation(async (url, ...args) => {
      if (configured && url === '/ws/module/fua/estado/list/') {
        return Object.assign(new Response(), { data: [sent] });
      }
      return fetch(url, ...args);
    });

    renderTable(undefined, 'ENVIADO');
    const unavailable = 'Estado de envío a SETI-SIS no disponible.';
    expect(await screen.findByText(unavailable)).toBeInTheDocument();
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
    configured = true;
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(await screen.findByText(emptyMessage)).toBeInTheDocument();
    expect(screen.queryByText(unavailable)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descargar FUA' })).not.toBeInTheDocument();
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('previews the visit in a separate window without marking it downloaded', async () => {
    const replace = vi.fn();
    const popup = {
      document: { body: { textContent: '' } },
      opener: window,
      location: { replace },
      addEventListener: vi.fn(),
    };
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    renderTable();
    fireEvent.click(await screen.findByRole('button', { name: 'Ver FUA' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('blob:synthetic-fua'));
    expect(openmrsFetch).toHaveBeenCalledWith(
      '/ws/module/fua/solicitudes/vista',
      expect.objectContaining({
        method: 'POST',
        headers: { Accept: 'text/html', 'Content-Type': 'application/json' },
        body: selectedRequest,
      }),
    );
    expect(popup.opener).toBeNull();
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it.each(['Ver FUA', 'Descargar FUA'])('reports a conflict on %s without issuing a document', async (name) => {
    const popup = { document: { body: { textContent: '' } } };
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    renderTable();
    const button = await screen.findByRole('button', { name });
    vi.mocked(openmrsFetch).mockRejectedValueOnce({
      response: new Response(null, { status: 409 }),
      responseBody: 'private detail',
    });
    fireEvent.click(button);
    const message = 'Actualice la lista. Si persiste, consulte a Seguros.';
    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error', subtitle: message })),
    );
    if (name === 'Ver FUA') expect(popup.document.body.textContent).toBe(message);
    expect(button).toBeEnabled();
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('distinguishes an unavailable list from an empty list and recovers after retry', async () => {
    listRequests.mockRejectedValueOnce(new Error('synthetic unavailable'));
    renderTable();

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las solicitudes FUA');
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('cell', { name: '42' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(listRequests).toHaveBeenCalledTimes(2);
  });

  it('keeps cached requests visible and reports a failed refresh', async () => {
    renderTable();
    expect(await screen.findByRole('cell', { name: '42' })).toBeInTheDocument();
    listRequests.mockRejectedValueOnce(new Error('synthetic refresh failure'));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron actualizar las solicitudes FUA');
    expect(screen.getByRole('cell', { name: '42' })).toBeInTheDocument();
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
  });

  it('offers a retry for a malformed response and accepts a wrapped results list', async () => {
    listRequests.mockResolvedValueOnce({ results: null }).mockResolvedValueOnce({ results: [request] });
    renderTable();

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las solicitudes FUA');
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('cell', { name: '42' })).toBeInTheDocument();
  });

  it.each([
    { kind: 'null', row: null },
    { kind: 'primitive', row: 'synthetic invalid row' },
    { kind: 'nested list', row: [] },
    { kind: 'missing request ID', row: {} },
  ])('rejects the entire response when it contains a $kind row', async ({ row }) => {
    listRequests.mockResolvedValueOnce([request, row]);
    renderTable();
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las solicitudes FUA');
    expect(screen.queryByRole('cell', { name: '42' })).not.toBeInTheDocument();
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
  });

  it('retries an invalid shared cache entry without presenting it as an earlier successful load', async () => {
    listRequests.mockRejectedValueOnce(new Error('synthetic network failure'));
    renderTable({ results: 'unexpected cached response' });
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las solicitudes FUA');
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    fireEvent.click(retry);
    expect(await screen.findByRole('cell', { name: '42' })).toBeInTheDocument();
  });

  it('keeps the request visible when its date columns are unavailable', async () => {
    listRequests.mockResolvedValueOnce([{ ...request, fechaCreacion: undefined, fechaActualizacion: 'invalid' }]);
    renderTable();
    expect(await screen.findByRole('cell', { name: '42' })).toBeInTheDocument();
    expect(screen.getAllByRole('cell', { name: 'N/A' })).toHaveLength(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('retains the last valid rows when a refresh returns an unexpected response', async () => {
    renderTable();
    expect(await screen.findByRole('cell', { name: '42' })).toBeInTheDocument();
    listRequests.mockResolvedValueOnce({ message: 'synthetic invalid response' });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron actualizar las solicitudes FUA');
    expect(screen.getByRole('cell', { name: '42' })).toBeInTheDocument();
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
  });

  it('shows the empty state after a successful empty response', async () => {
    listRequests.mockResolvedValue([]);
    renderTable();
    expect(await screen.findByText(emptyMessage)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('warns that an earlier empty list is stale after a refresh failure', async () => {
    listRequests.mockResolvedValueOnce([]);
    renderTable();
    expect(await screen.findByText(emptyMessage)).toBeInTheDocument();
    listRequests.mockRejectedValueOnce(new Error('synthetic refresh failure'));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron actualizar las solicitudes FUA');
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
  });

  it.each([
    ['header only', '%PDF-1.7'],
    ['partial response', '%PDF-1.7\n1 0 obj\n<< /Type /Page >>\nendobj\nstartxref\n100\n'],
    ['old trailer in an interrupted update', '%PDF-1.7\n%%EOF\n1 0 obj\n'],
  ])('rejects a truncated document (%s) without marking it as issued', async (_, body) => {
    pdfBody = body;
    await downloadFua();
    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' })));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('accepts a complete document followed by line breaks', async () => {
    pdfBody = pdfWithSignature + '\r\n';
    await downloadFua();
    await waitFor(() => expect(updateStatus).toHaveBeenCalledTimes(1));
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
  });

  it('reports an empty PDF without downloading or changing the FUA status', async () => {
    pdfBody = '';
    await downloadFua();

    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'El PDF está incompleto o no es válido. Vuelva a intentarlo.',
        }),
      ),
    );
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('retries the same download after a broken stream and mislabeled HTML', async () => {
    const stream = new TransformStream<Uint8Array, Uint8Array>();
    const writer = stream.writable.getWriter();
    pdfBody = stream.readable;
    renderTable();
    const download = await screen.findByRole('button', { name: 'Descargar FUA' });
    fireEvent.click(download);
    await writer.write(new TextEncoder().encode('%PDF-1.7\n'));
    expect(download).toBeDisabled();
    await writer.abort(new Error('synthetic interruption'));
    await waitFor(() => expect(download).toBeEnabled());
    expect(showSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'error', title: 'Error al descargar FUA' }),
    );

    pdfBody = '<html><body>Synthetic test message</body></html>';
    fireEvent.click(download);
    await waitFor(() => expect(download).toBeEnabled());
    expect(updateStatus).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
    expect(showSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'error',
        subtitle: 'El PDF está incompleto o no es válido. Vuelva a intentarlo.',
      }),
    );

    pdfBody = pdfWithSignature;
    fireEvent.click(download);
    await waitFor(() => expect(updateStatus).toHaveBeenCalledTimes(1));
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
  });

  it.each(['app:home.fua.editar', 'Update Fua'])(
    'downloads in read-only mode without a status update when %s is missing',
    async (missing) => {
      setPrivileges(digitizerPrivileges.filter((name) => name !== missing));
      await downloadFua();
      await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Descargar FUA' })).toBeEnabled());
      expect(updateStatus).not.toHaveBeenCalled();
    },
  );

  it('downloads the returned PDF and updates the request status', async () => {
    await downloadFua();

    await waitFor(() => expect(updateStatus).toHaveBeenCalledTimes(1));
    expect(openmrsFetch).toHaveBeenCalledWith(
      '/ws/module/fua/solicitudes/emitir',
      expect.objectContaining({
        method: 'PUT',
        body: selectedRequest,
      }),
    );
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:synthetic-fua');
  });

  it.each(['VALIDACION', 'APROBADO', 'RECHAZADO', 'EMITIDO', 'REEMBOLSADO', 'Descargado'])(
    'keeps the prior state on a %s download',
    async (nombre) => {
      listRequests.mockResolvedValue([{ ...request, fuaEstado: { id: 9, nombre, uuid: 'other' } }]);
      await downloadFua();
      await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Descargar FUA' })).toBeEnabled());
      expect(updateStatus).not.toHaveBeenCalled();
    },
  );

  it.each(['CANCELADO', ' Cancelado ', 'anulado'])('does not offer %s requests in the active inbox', async (nombre) => {
    listRequests.mockResolvedValue([{ ...request, fuaEstado: { id: 6, nombre, uuid: 'cancelled' } }]);
    renderTable();
    await screen.findByText(emptyMessage);
    expect(screen.queryByRole('button', { name: 'Descargar FUA' })).not.toBeInTheDocument();
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it.each(['uuid', 'version', 'fuaGeneratorUuid', 'fuaEstado'])(
    'fails closed without %s, including on older servers',
    async (key) => {
      listRequests.mockResolvedValue([{ ...request, [key]: undefined }]);
      await downloadFua();
      await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' })));
      expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
      expect(openmrsFetch).not.toHaveBeenCalledWith(
        expect.stringMatching(/solicitudes\/pdf|generatePDF/),
        expect.anything(),
      );
      expect(updateStatus).not.toHaveBeenCalled();
    },
  );

  it('sends the same selection and no clinical payload to the PDF and issuance routes', async () => {
    await downloadFua();
    await waitFor(() => expect(updateStatus).toHaveBeenCalledTimes(1));
    expect(openmrsFetch).toHaveBeenCalledWith(
      '/ws/module/fua/solicitudes/pdf',
      expect.objectContaining({
        body: selectedRequest,
        method: 'POST',
        redirect: 'error',
        rejectOnAuthFailure: true,
      }),
    );
    expect(openmrsFetch).toHaveBeenCalledWith(
      '/ws/module/fua/solicitudes/emitir',
      expect.objectContaining({
        body: selectedRequest,
        method: 'PUT',
        redirect: 'error',
        rejectOnAuthFailure: true,
      }),
    );
  });

  it('asks for reconciliation after a concurrent change without downloading or confirming twice', async () => {
    updateStatus.mockRejectedValue({ response: new Response(null, { status: 409 }) });
    await downloadFua();
    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', subtitle: 'Descarga iniciada. Revise el estado con Seguros.' }),
      ),
    );
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
    expect(updateStatus).toHaveBeenCalledTimes(1);
  });

  it('reports a failed status update without downloading the PDF again', async () => {
    updateStatus.mockRejectedValue(new Error('synthetic update failure'));
    await downloadFua();

    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          title: 'Error al actualizar estado FUA',
        }),
      ),
    );
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
    expect(updateStatus).toHaveBeenCalledTimes(1);
  });
});
