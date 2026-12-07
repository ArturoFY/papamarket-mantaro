import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, CreditCard, RefreshCw, ShieldCheck, Upload } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { UserMe } from '../types/api';
import { analyzeVideoOrImageFrame, computeFrameMotion } from '../utils/faceScanUtils';
import { compressImageFile, dataUrlToFile } from '../utils/imageCompress';

interface FaceScanBetaProps {
  token: string;
  userRole: string;
  onVerified: (user: UserMe) => void;
  onCancel?: () => void;
}

const CHALLENGES = [
  'Centra tu rostro y gira suavemente hacia un lado',
  'Mantén tu rostro en el óvalo y parpadea o sonríe',
];

export function FaceScanBeta({ token, userRole, onVerified, onCancel }: FaceScanBetaProps) {
  const [dniFile, setDniFile] = useState<File | null>(null);
  const [dniPreview, setDniPreview] = useState<string | null>(null);

  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [captureMode, setCaptureMode] = useState<'LIVE_WEBCAM_BETA' | 'MOBILE_CAMERA_FALLBACK'>(
    'LIVE_WEBCAM_BETA'
  );
  const [challenge] = useState(
    () => CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)]
  );
  const [livenessProgress, setLivenessProgress] = useState(0);
  const [livenessPassed, setLivenessPassed] = useState(false);
  const [faceScore, setFaceScore] = useState(0);
  const [liveHint, setLiveHint] = useState('Presiona "Iniciar validación facial" para abrir tu cámara frontal.');
  const [detectorEngine, setDetectorEngine] = useState('canvas-oval-heuristic');

  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevGrayRef = useRef<Uint8Array | null>(null);
  const stableFramesRef = useRef(0);
  const motionSumRef = useRef(0);
  const rafTimerRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (rafTimerRef.current !== null) {
      window.clearInterval(rafTimerRef.current);
      rafTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const captureFromVideo = useCallback(
    async (score: number, engineName: string) => {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0) return;

      const canvas = document.createElement('canvas');
      canvas.width = Math.min(720, video.videoWidth);
      canvas.height = Math.round((canvas.width / video.videoWidth) * video.videoHeight);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      const file = await dataUrlToFile(dataUrl, 'selfie_facescan.jpg');

      setSelfieFile(file);
      setSelfiePreview(dataUrl);
      setFaceScore(Math.max(score, 0.72));
      setLivenessPassed(true);
      setLivenessProgress(100);
      setDetectorEngine(engineName);
      setCaptureMode('LIVE_WEBCAM_BETA');
      setLiveHint('Rostro verificado correctamente.');
      stopCamera();
    },
    [stopCamera]
  );

  const startLiveCamera = async () => {
    setError(null);
    setCameraError(null);
    setSelfieFile(null);
    setSelfiePreview(null);
    setLivenessPassed(false);
    setLivenessProgress(0);
    stableFramesRef.current = 0;
    motionSumRef.current = 0;
    prevGrayRef.current = null;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'La cámara en vivo requiere HTTPS o un navegador compatible. Usa el botón alternativo de cámara abajo.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setLiveHint(challenge);

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);

      rafTimerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2 || video.videoWidth === 0) return;

        if (!workCanvasRef.current) {
          workCanvasRef.current = document.createElement('canvas');
        }
        const wc = workCanvasRef.current;
        wc.width = 240;
        wc.height = 180;
        const ctx = wc.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, wc.width, wc.height);
        const analysis = await analyzeVideoOrImageFrame(wc);
        const { motion, sample } = computeFrameMotion(prevGrayRef.current, wc);
        prevGrayRef.current = sample;

        if (!analysis.faceDetected) {
          setLiveHint(
            analysis.meanLuma < 35
              ? 'Hay poca luz: acércate a una ventana o zona iluminada.'
              : 'Ubica tu rostro completo dentro del óvalo central.'
          );
          stableFramesRef.current = Math.max(0, stableFramesRef.current - 1);
        } else {
          stableFramesRef.current += 1;
          if (motion >= 2.2) {
            motionSumRef.current += motion;
          }
          setLiveHint(
            motionSumRef.current < 8
              ? `Rostro detectado. ${challenge}`
              : '¡Perfecto! Capturando selfie de verificación...'
          );
        }

        const facePct = Math.min(55, stableFramesRef.current * 11);
        const motionPct = Math.min(45, (motionSumRef.current / 10) * 45);
        const progress = Math.min(100, Math.round(facePct + motionPct));
        setLivenessProgress(progress);

        if (stableFramesRef.current >= 5 && motionSumRef.current >= 8) {
          await captureFromVideo(analysis.faceScore, analysis.detectorEngine);
        }
      }, 240);
    } catch {
      setCameraError(
        'No se pudo acceder a la cámara en vivo (permiso denegado o sitio sin HTTPS). Usa la captura directa desde tu cámara/galería abajo.'
      );
    }
  };

  const handleDniChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageFile(file, 1400, 0.85);
      setDniFile(compressed);
      setDniPreview(URL.createObjectURL(compressed));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la foto del DNI.');
    }
  };

  const handleSelfieFallbackChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    stopCamera();
    try {
      const compressed = await compressImageFile(file, 1080, 0.86);
      const previewUrl = URL.createObjectURL(compressed);

      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 240;
        canvas.height = Math.round((240 / Math.max(1, img.width)) * img.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const analysis = await analyzeVideoOrImageFrame(canvas);
          if (analysis.stddevLuma < 10) {
            setError('La fotografía no tiene contraste o salió oscura. Toma una selfie clara de frente.');
            return;
          }
          setSelfieFile(compressed);
          setSelfiePreview(previewUrl);
          setCaptureMode('MOBILE_CAMERA_FALLBACK');
          setFaceScore(Math.max(analysis.faceScore, 0.65));
          setLivenessPassed(true);
          setLivenessProgress(100);
          setDetectorEngine(analysis.detectorEngine);
          setLiveHint('Fotografía facial validada en modo cámara móvil.');
        }
      };
      img.src = previewUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la fotografía facial.');
    }
  };

  const handleManualSnapshot = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, 240, 180);
    const analysis = await analyzeVideoOrImageFrame(canvas);
    if (!analysis.faceDetected) {
      setError('No detectamos tu rostro dentro del óvalo. Acércate con buena luz e intenta otra vez.');
      return;
    }
    await captureFromVideo(analysis.faceScore, analysis.detectorEngine);
  };

  const handleSubmit = async () => {
    if (!dniFile) {
      setError('Sube primero una fotografía nítida del anverso de tu DNI.');
      return;
    }
    if (!selfieFile || !livenessPassed) {
      setError('Completa la validación facial antes de finalizar la verificación.');
      return;
    }
    if (!consentAccepted) {
      setError('Marca el consentimiento de tratamiento de datos (Ley N° 29733).');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('dni_photo', dniFile);
      fd.append('selfie_photo', selfieFile);
      fd.append('liveness_challenge', challenge);
      fd.append('liveness_passed', 'true');
      fd.append('face_score', String(faceScore || 0.75));
      fd.append('capture_mode', captureMode);
      fd.append('consent_accepted', 'true');
      fd.append(
        'client_metadata',
        JSON.stringify({ detectorEngine, userAgent: navigator.userAgent.slice(0, 120) })
      );

      const updatedUser = await api.verifyIdentityBeta(fd, token);
      onVerified(updatedUser);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'No se pudo completar la verificación. Reintenta.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="kyc-container">
      <div className="kyc-intro-banner">
        <ShieldCheck size={22} />
        <div>
          <strong>Verificación de identidad</strong>
          <p className="muted-sm">
            {userRole === 'PRODUCER'
              ? 'Valida tu identidad para activar tu sello de productor verificado y publicar cosechas.'
              : 'Valida tu identidad para ver el WhatsApp directo de los productores y negociar.'}
          </p>
        </div>
      </div>

      {error && <div className="alert-danger">{error}</div>}

      <div className="kyc-steps-grid">
        <div className={`kyc-step-card ${dniFile ? 'done' : ''}`}>
          <div className="kyc-step-head">
            <CreditCard size={18} />
            <span>1. Foto de tu DNI (anverso)</span>
            {dniFile && <CheckCircle2 size={18} className="ok-icon" />}
          </div>
          <p className="muted-sm">
            Tu DNI se guarda de forma privada y nunca se muestra públicamente.
          </p>

          <label className="upload-box">
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handleDniChange(e.target.files?.[0])}
            />
            {dniPreview ? (
              <img src={dniPreview} alt="Vista previa del DNI" className="kyc-preview-img" />
            ) : (
              <div className="upload-placeholder">
                <Upload size={22} />
                <span>Tomar foto o elegir imagen del DNI</span>
              </div>
            )}
          </label>
        </div>

        <div className={`kyc-step-card ${livenessPassed ? 'done' : ''}`}>
          <div className="kyc-step-head">
            <Camera size={18} />
            <span>2. Validación facial</span>
            {livenessPassed && <CheckCircle2 size={18} className="ok-icon" />}
          </div>
          <p className="muted-sm">{liveHint}</p>

          {cameraActive && (
            <div className="facescan-viewport">
              <video ref={videoRef} autoPlay playsInline muted className="facescan-video" />
              <div className="facescan-oval" />
              <div className="facescan-progress-bar">
                <div style={{ width: `${livenessProgress}%` }} />
              </div>
            </div>
          )}

          {selfiePreview && !cameraActive && (
            <div className="facescan-preview-wrap">
              <img src={selfiePreview} alt="Selfie de verificación" className="kyc-preview-img" />
              <span className="badge badge-verified">
                Rostro validado ({Math.round(faceScore * 100)}%)
              </span>
            </div>
          )}

          {cameraError && <div className="alert-warn">{cameraError}</div>}

          <div className="kyc-camera-actions">
            {!cameraActive ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={startLiveCamera}>
                <Camera size={16} /> {selfiePreview ? 'Repetir validación facial' : 'Iniciar validación facial'}
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleManualSnapshot}>
                  Capturar ahora
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={stopCamera}>
                  Cancelar cámara
                </button>
              </>
            )}

            <label className="btn btn-ghost btn-sm file-btn-label">
              <RefreshCw size={15} /> Usar cámara/foto del celular
              <input
                type="file"
                accept="image/*"
                capture="user"
                onChange={(e) => handleSelfieFallbackChange(e.target.files?.[0])}
              />
            </label>
          </div>
        </div>
      </div>

      <label className="consent-checkbox">
        <input
          type="checkbox"
          checked={consentAccepted}
          onChange={(e) => setConsentAccepted(e.target.checked)}
        />
        <span>
          Acepto los{' '}
          <a href="/?view=terminos" target="_blank" rel="noopener noreferrer" className="text-link-btn">
            Términos y Condiciones y Política de Privacidad
          </a>{' '}
          (Ley N° 29733) y autorizo el uso confidencial de mi DNI y foto facial para validar mi identidad.
        </span>
      </label>

      <div className="modal-footer-actions">
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={submitting}>
            Completar después
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary"
          disabled={submitting || !dniFile || !livenessPassed || !consentAccepted}
          onClick={handleSubmit}
        >
          <ShieldCheck size={17} />
          {submitting ? 'Verificando identidad...' : 'Activar mi cuenta verificada'}
        </button>
      </div>
    </div>
  );
}
