import { Button, InlineLoading, InlineNotification } from '@carbon/react';
import { Camera, Renew } from '@carbon/react/icons';
import { type UploadedFile } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { moduleName } from '../constants';
import styles from './camera.scss';
import CameraMediaUploaderContext from './camera-media-uploader-context.resources';
import { createPhotoFile } from './prepare-photo';
import { useFileSelection } from './useFileSelection';

type CameraProblem = 'busy' | 'denied' | 'insecure' | 'notFound' | 'unknown';

function getCameraProblem(error: unknown): CameraProblem {
  switch ((error as Error | undefined)?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'notFound';
    case 'AbortError':
    case 'NotReadableError':
      return 'busy';
    default:
      return 'unknown';
  }
}

function stopCamera(stream?: MediaStream) {
  stream?.getTracks().forEach((track) => {
    track.stop();
  });
}

const CameraComponent: React.FC = () => {
  const { t } = useTranslation(moduleName);
  const { allowedExtensions = [], setFilesToUpload } = useContext(CameraMediaUploaderContext);
  const videoRef = useRef<HTMLVideoElement>(null);
  const deviceCameraRef = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<{ deviceId?: string }>({});
  const [otherCameraId, setOtherCameraId] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [cameraProblem, setCameraProblem] = useState<CameraProblem | null>(null);

  const reviewPhoto = useCallback(
    (files: Array<UploadedFile>) => setFilesToUpload?.(files.map((file) => ({ ...file, capturedFromWebcam: true }))),
    [setFilesToUpload],
  );
  const { dismissMessage, isReading, message, selectFiles } = useFileSelection(reviewPhoto);

  useEffect(() => {
    let isCurrent = true;
    let stream: MediaStream | undefined;

    const startCamera = async () => {
      setIsReady(false);
      setCameraProblem(null);
      // Browsers only offer the camera on https pages.
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraProblem('insecure');
        return;
      }

      try {
        const newStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            ...(camera.deviceId ? { deviceId: { exact: camera.deviceId } } : { facingMode: { ideal: 'environment' } }),
            height: { ideal: 1080 },
            width: { ideal: 1920 },
          },
        });
        if (!isCurrent) {
          stopCamera(newStream);
          return;
        }

        stream = newStream;
        const [track] = newStream.getVideoTracks();
        track?.addEventListener('ended', () => {
          if (isCurrent) {
            setCameraProblem('busy');
          }
        });
        if (videoRef.current) {
          videoRef.current.srcObject = newStream;
        }

        const devices = await navigator.mediaDevices.enumerateDevices();
        if (isCurrent) {
          const cameraIds = devices.filter(({ kind }) => kind === 'videoinput').map(({ deviceId }) => deviceId);
          const nextIndex = (cameraIds.indexOf(track?.getSettings().deviceId ?? '') + 1) % cameraIds.length;
          setOtherCameraId(cameraIds.length > 1 ? cameraIds[nextIndex] : null);
        }
      } catch (error) {
        if (isCurrent) {
          setCameraProblem(getCameraProblem(error));
        }
      }
    };

    startCamera();

    return () => {
      isCurrent = false;
      stopCamera(stream);
    };
  }, [camera]);

  const takePhoto = useCallback(async () => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    try {
      const name = `${t('photo', 'Photo')} ${dayjs().format('YYYY-MM-DD HH-mm')}`;
      const size = { width: video.videoWidth, height: video.videoHeight };
      await selectFiles([await createPhotoFile(video, size, name, allowedExtensions)]);
    } catch {
      setCameraProblem('unknown');
    }
  }, [allowedExtensions, selectFiles, t]);

  const getProblemText = (kind: CameraProblem) => {
    switch (kind) {
      case 'insecure':
        return t(
          'cameraNeedsHttps',
          'The browser does not open the camera on this address because it is not secure (https). Use the button below.',
        );
      case 'denied':
        return t(
          'cameraAccessErrorMessage',
          'Allow this site to use the camera from the icon next to the address, then try again.',
        );
      case 'notFound':
        return t('cameraNotFound', 'No camera was found. Connect one and try again.');
      case 'busy':
        return t('cameraIsBusy', 'The camera does not respond. Close other programs that use it and try again.');
      default:
        return t('cameraFailed', 'The camera could not be opened. Try again.');
    }
  };

  return (
    <div className={styles.camera}>
      {cameraProblem && (
        <InlineNotification
          hideCloseButton
          kind="warning"
          lowContrast
          subtitle={getProblemText(cameraProblem)}
          title={t('cameraError', 'The camera is not available')}
        />
      )}
      {message && (
        <InlineNotification
          kind="error"
          lowContrast
          onClose={dismissMessage}
          subtitle={message.subtitle}
          title={message.title}
        />
      )}
      {!cameraProblem && !isReady && <InlineLoading description={t('cameraStarting', 'Opening the camera')} />}
      <video
        aria-label={t('webcamPreview', 'Camera preview')}
        autoPlay
        className={styles.video}
        hidden={Boolean(cameraProblem)}
        muted
        onLoadedMetadata={() => setIsReady(true)}
        playsInline
        ref={videoRef}
      />
      <div className={styles.actions}>
        {cameraProblem ? (
          <>
            {cameraProblem !== 'insecure' && (
              <Button kind="tertiary" onClick={() => setCamera({})} renderIcon={Renew}>
                {t('tryAgain', 'Try again')}
              </Button>
            )}
            {/* Phones and tablets open their own camera from this input, also without https. */}
            <input
              accept="image/*"
              capture="environment"
              hidden
              onChange={(event) => {
                selectFiles(Array.from(event.target.files ?? []));
                event.target.value = '';
              }}
              ref={deviceCameraRef}
              type="file"
            />
            <Button disabled={isReading} onClick={() => deviceCameraRef.current?.click()} renderIcon={Camera}>
              {t('takeOrChoosePhoto', 'Take or choose a photo')}
            </Button>
          </>
        ) : (
          <>
            {otherCameraId && (
              <Button kind="tertiary" onClick={() => setCamera({ deviceId: otherCameraId })} renderIcon={Renew}>
                {t('switchCamera', 'Switch camera')}
              </Button>
            )}
            <Button disabled={!isReady || isReading} onClick={takePhoto} renderIcon={Camera}>
              {t('takePhoto', 'Take photo')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

export default CameraComponent;
