import { Button, InlineLoading } from '@carbon/react';
import { navigate, useConfig } from '@openmrs/esm-framework';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Config } from '../config-schema';
import { resolveFuaGeneratorEndpoint } from '../constant';
import { type FuaRequest, fetchVisitFuaHtml, isInactiveFua, useFuasByPatient } from '../hooks/useFuaRequests';
import { fuaConflictMessage, isFuaConflict } from '../utils/fua-conflict';
import { prepareSafeFuaHtml, readFuaHtml } from '../utils/safe-fua-html';

import styles from './fua-html-viewer.scss';

interface FuaHtmlViewerProps {
  request?: FuaRequest;
  fuaId?: string;
  visitUuid?: string;
  endpoint?: string;
}

interface PatientFuaViewerProps {
  patientUuid: string | undefined;
  fuaId?: string;
  visitUuid?: string;
  basePath?: string;
}

function ViewerError({ message, retry }: { message: string; retry?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={styles.errorContainer}>
      <p role="alert">{message}</p>
      {retry && (
        <>
          <Button kind="ghost" onClick={retry}>
            {t('retry', 'Reintentar')}
          </Button>
          <Button kind="ghost" onClick={() => navigate({ to: globalThis.spaBase + '/fua-request' })}>
            {t('openFuaManagement', 'Abrir gestión FUA')}
          </Button>
        </>
      )}
    </div>
  );
}

export function PatientFuaViewer({ patientUuid, fuaId, visitUuid, basePath }: PatientFuaViewerProps) {
  const { t } = useTranslation();
  const { fuaOrders, isLoading, isError, mutate } = useFuasByPatient(patientUuid, basePath);
  if (isLoading) {
    return <InlineLoading description={t('loadingFuaDocument', 'Cargando documento FUA...')} />;
  }

  const matches = fuaOrders.filter((row) => (fuaId != null ? row.uuid === fuaId : row.visitUuid === visitUuid));
  const order = matches.length === 1 ? matches[0] : undefined;
  const selected = order?.visitUuid;
  const targetVisit = selected ?? visitUuid;
  // A visit-only entry point cannot select between two different rows, even if one is hidden.
  const current = fuaOrders.filter((row) => row.visitUuid === targetVisit && !isInactiveFua(row));
  if (patientUuid && !isError && targetVisit && (current.length > 1 || (fuaId == null && matches.length > 1))) {
    return <ViewerError message={t('multipleFuaRequests', 'Hay varias solicitudes. Consulte a Seguros.')} />;
  }
  if (!isError && order && isInactiveFua(order)) {
    return <ViewerError message={fuaConflictMessage(t)} />;
  }
  if (
    !patientUuid ||
    isError ||
    typeof order?.uuid !== 'string' ||
    !order.uuid.trim() ||
    typeof selected !== 'string' ||
    !selected.trim() ||
    (visitUuid != null && selected !== visitUuid)
  ) {
    return (
      <ViewerError
        message={
          isError
            ? t('errorLoadingFuaMessage', 'No se pudo cargar el FUA. Intente nuevamente.')
            : t('noMatchingVisitFua', 'No se pudo identificar el FUA de esta consulta.')
        }
        retry={() => void mutate()}
      />
    );
  }

  return (
    <FuaHtmlViewer
      key={JSON.stringify([patientUuid, selected, order.uuid, order.version, order.fuaGeneratorUuid])}
      request={order}
    />
  );
}

const FuaHtmlViewer: React.FC<FuaHtmlViewerProps> = ({ request, fuaId, visitUuid, endpoint }) => {
  const config = useConfig<Config>();
  const { t } = useTranslation();
  const fuaEndpoint = endpoint || resolveFuaGeneratorEndpoint(config.fuaGeneratorEndpoint);
  const source = JSON.stringify([
    fuaEndpoint,
    fuaId,
    visitUuid,
    request?.uuid,
    request?.version,
    request?.fuaGeneratorUuid,
  ]);
  const [result, setResult] = useState<{ source: string; html?: string; conflict?: boolean }>();
  const current = result?.source === source ? result : undefined;
  const failed = current !== undefined && !current.html;

  useEffect(() => {
    if (failed) return;
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      try {
        let content: string;
        if (request) {
          content = await fetchVisitFuaHtml(request, signal);
        } else {
          // A standalone template can use an endpoint, but it cannot resolve clinical identifiers.
          if (fuaId || visitUuid) throw new Error('Patient context required');
          const response = await fetch(fuaEndpoint, { signal });
          content = await readFuaHtml(response);
        }
        if (!signal.aborted) setResult({ source, html: prepareSafeFuaHtml(content) });
      } catch (error) {
        if (!signal.aborted) setResult({ source, conflict: isFuaConflict(error) });
      }
    };
    void load();
    return () => controller.abort();
  }, [request, fuaId, fuaEndpoint, visitUuid, source, failed]);

  if (current?.conflict) return <ViewerError message={fuaConflictMessage(t)} />;
  if (failed) {
    return (
      <ViewerError
        message={t('errorLoadingFuaMessage', 'No se pudo cargar el FUA. Intente nuevamente.')}
        retry={() => setResult(undefined)}
      />
    );
  }
  if (!current?.html) {
    return (
      <div className={styles.loadingContainer}>
        <InlineLoading description={t('loadingFuaDocument', 'Cargando documento FUA...')} />
      </div>
    );
  }
  return (
    <div className={styles.container}>
      <iframe
        srcDoc={current.html}
        title={t('fuaDocument', 'Documento FUA')}
        className={styles.iframe}
        sandbox=""
        referrerPolicy="no-referrer"
      />
    </div>
  );
};

export default FuaHtmlViewer;
