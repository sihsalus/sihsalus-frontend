import { Button, InlineLoading } from '@carbon/react';
import { navigate, useConfig } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Config } from '../config-schema';
import { fuaReadPrivilege, resolveFuaGeneratorEndpoint } from '../constant';
import { prepareSafeFuaHtml, readFuaHtml } from '../utils/safe-fua-html';

import styles from './fua-viewer-page.scss';

const FuaViewerPageContent: React.FC = () => {
  const config = useConfig<Config>();
  const { t } = useTranslation();
  const endpoint = resolveFuaGeneratorEndpoint(config.fuaGeneratorEndpoint);
  const [htmlContent, setHtmlContent] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abortController = new AbortController();

    const fetchHtml = async () => {
      try {
        setIsLoading(true);
        setFailed(false);

        const response = await fetch(endpoint, { signal: abortController.signal });

        const html = await readFuaHtml(response);
        if (!abortController.signal.aborted) setHtmlContent(html);
      } catch {
        if (!abortController.signal.aborted) setFailed(true);
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchHtml();

    return () => abortController.abort();
  }, [endpoint]);

  if (isLoading) {
    return (
      <div className={styles.loadingContainer}>
        <InlineLoading description={t('loadingFuaViewer', 'Loading FUA viewer...')} />
      </div>
    );
  }

  if (failed) {
    return (
      <div className={styles.errorContainer}>
        <h3 role="alert">{t('errorLoadingFuaViewer', 'Error al cargar el visor de FUA')}</h3>
        <Button kind="ghost" onClick={() => navigate({ to: globalThis.spaBase + '/fua-request' })}>
          {t('openFuaManagement', 'Abrir gestión FUA')}
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.pageContainer}>
      <iframe
        srcDoc={prepareSafeFuaHtml(htmlContent)}
        title={t('fuaViewer', 'FUA Viewer')}
        className={styles.fullIframe}
        sandbox=""
        referrerPolicy="no-referrer"
      />
    </div>
  );
};

const FuaViewerPage: React.FC = () => (
  <RequirePrivilege privilege={fuaReadPrivilege}>
    <FuaViewerPageContent />
  </RequirePrivilege>
);

export default FuaViewerPage;
