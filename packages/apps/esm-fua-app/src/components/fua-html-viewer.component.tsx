import { Button, InlineLoading } from '@carbon/react';
import { navigate, useConfig } from '@openmrs/esm-framework';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Config } from '../config-schema';
import { resolveFuaGeneratorEndpoint } from '../constant';
import { fetchVisitFuaHtml, useFuasByPatient } from '../hooks/useFuaRequests';
import { prepareSafeFuaHtml, readFuaHtml } from '../utils/safe-fua-html';

import styles from './fua-html-viewer.scss';

interface FuaHtmlViewerProps {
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

function ViewerError({ message, retry }: { message: string; retry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={styles.errorContainer}>
      <p role="alert">{message}</p>
      <Button kind="ghost" onClick={retry}>
        {t('retry', 'Reintentar')}
      </Button>
      <Button kind="ghost" onClick={() => navigate({ to: globalThis.spaBase + '/fua-request' })}>
        {t('openFuaManagement', 'Abrir gestión FUA')}
      </Button>
    </div>
  );
}

export function PatientFuaViewer({ patientUuid, fuaId, visitUuid, basePath }: PatientFuaViewerProps) {
  const { t } = useTranslation();
  const { fuaOrders, isLoading, isError, mutate } = useFuasByPatient(patientUuid, basePath);
  if (isLoading) {
    return <InlineLoading description={t('loadingFuaDocument', 'Cargando documento FUA...')} />;
  }

  // The OMOD renders the most recently updated FUA by visit. Never substitute a different row.
  const matches = fuaOrders.filter((row) => (fuaId != null ? row.uuid === fuaId : row.visitUuid === visitUuid));
  const order = matches.length === 1 ? matches[0] : undefined;
  const selected = order?.visitUuid;
  if (
    !patientUuid ||
    isError ||
    typeof order?.uuid !== 'string' ||
    !order.uuid.trim() ||
    typeof selected !== 'string' ||
    !selected.trim() ||
    (visitUuid != null && selected !== visitUuid) ||
    fuaOrders.filter((row) => row.visitUuid === selected).length !== 1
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

  return <FuaHtmlViewer key={JSON.stringify([patientUuid, selected, order.uuid])} visitUuid={selected} />;
}

const FuaHtmlViewer: React.FC<FuaHtmlViewerProps> = ({ fuaId, visitUuid, endpoint }) => {
  const config = useConfig<Config>();
  const { t } = useTranslation();
  const fuaEndpoint = endpoint || resolveFuaGeneratorEndpoint(config.fuaGeneratorEndpoint);
  const source = JSON.stringify([fuaEndpoint, fuaId, visitUuid]);
  const [result, setResult] = useState<{ source: string; html?: string }>();
  const current = result?.source === source ? result : undefined;
  const failed = current !== undefined && !current.html;

  useEffect(() => {
    if (failed) return;
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      try {
        let content: string;
        if (visitUuid) {
          content = await fetchVisitFuaHtml(visitUuid, signal);
        } else {
          // A standalone template can use an endpoint, but it cannot resolve clinical identifiers.
          if (fuaId) throw new Error('Patient context required');
          const response = await fetch(fuaEndpoint, { signal });
          content = await readFuaHtml(response);
        }
        if (!signal.aborted) setResult({ source, html: prepareSafeFuaHtml(content) });
      } catch {
        if (!signal.aborted) setResult({ source });
      }
    };
    void load();
    return () => controller.abort();
  }, [fuaId, fuaEndpoint, visitUuid, source, failed]);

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
