import { useEffect, useState } from 'react';
import { Accessibility, Check, RotateCcw, X } from 'lucide-react';

type FontScale = 'normal' | 'large' | 'xlarge';

interface A11yPrefs {
  colorblind: boolean;
  highContrast: boolean;
  fontScale: FontScale;
  reduceMotion: boolean;
}

const STORAGE_KEY = 'qhatuagro_a11y_prefs';

const DEFAULT_PREFS: A11yPrefs = {
  colorblind: false,
  highContrast: false,
  fontScale: 'normal',
  reduceMotion: false,
};

function loadPrefs(): A11yPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<A11yPrefs>;
    return {
      colorblind: Boolean(parsed.colorblind),
      highContrast: Boolean(parsed.highContrast),
      fontScale:
        parsed.fontScale === 'large' || parsed.fontScale === 'xlarge'
          ? parsed.fontScale
          : 'normal',
      reduceMotion: Boolean(parsed.reduceMotion),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function AccessibilityWidget() {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<A11yPrefs>(() => loadPrefs());

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('a11y-colorblind', prefs.colorblind);
    root.classList.toggle('a11y-high-contrast', prefs.highContrast);
    root.classList.toggle('a11y-reduce-motion', prefs.reduceMotion);
    root.dataset.fontScale = prefs.fontScale;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  const activeCount =
    (prefs.colorblind ? 1 : 0) +
    (prefs.highContrast ? 1 : 0) +
    (prefs.fontScale !== 'normal' ? 1 : 0) +
    (prefs.reduceMotion ? 1 : 0);

  return (
    <div className="a11y-wrap">
      <button
        type="button"
        className={`btn btn-ghost btn-sm a11y-trigger ${activeCount > 0 ? 'a11y-active' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Opciones de accesibilidad"
        title="Accesibilidad (Daltonismo, Alto Contraste, Texto Grande)"
      >
        <Accessibility size={16} />
        <span className="install-btn-text">Accesibilidad</span>
        {activeCount > 0 && <strong className="pill-count">{activeCount}</strong>}
      </button>

      {open && (
        <div
          className="a11y-popover"
          role="dialog"
          aria-label="Panel rápido de accesibilidad"
        >
          <div className="a11y-head">
            <strong>Accesibilidad rápida</strong>
            <button
              type="button"
              className="icon-btn sm"
              onClick={() => setOpen(false)}
              aria-label="Cerrar panel de accesibilidad"
            >
              <X size={16} />
            </button>
          </div>

          <p className="muted-sm" style={{ margin: 0 }}>
            Adapta colores, contraste y tamaño de letra para una lectura cómoda.
          </p>

          <button
            type="button"
            className={`a11y-option ${prefs.colorblind ? 'active' : ''}`}
            onClick={() => setPrefs((p) => ({ ...p, colorblind: !p.colorblind }))}
          >
            <div>
              <strong>Modo Daltonismo</strong>
              <span>Paleta azul/naranja de alta distinción (sin rojo/verde)</span>
            </div>
            {prefs.colorblind && <Check size={16} />}
          </button>

          <button
            type="button"
            className={`a11y-option ${prefs.highContrast ? 'active' : ''}`}
            onClick={() => setPrefs((p) => ({ ...p, highContrast: !p.highContrast }))}
          >
            <div>
              <strong>Alto Contraste</strong>
              <span>Bordes reforzados y máximo contraste visual</span>
            </div>
            {prefs.highContrast && <Check size={16} />}
          </button>

          <div className="a11y-font-row">
            <span>Tamaño de texto</span>
            <div className="row-gap-sm">
              {(['normal', 'large', 'xlarge'] as FontScale[]).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  className={`btn btn-sm ${prefs.fontScale === sc ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setPrefs((p) => ({ ...p, fontScale: sc }))}
                >
                  {sc === 'normal' ? 'A' : sc === 'large' ? 'A+' : 'A++'}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className={`a11y-option ${prefs.reduceMotion ? 'active' : ''}`}
            onClick={() => setPrefs((p) => ({ ...p, reduceMotion: !p.reduceMotion }))}
          >
            <div>
              <strong>Reducir animaciones</strong>
              <span>Evita movimientos bruscos en pantalla</span>
            </div>
            {prefs.reduceMotion && <Check size={16} />}
          </button>

          {activeCount > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ width: '100%' }}
              onClick={() => setPrefs(DEFAULT_PREFS)}
            >
              <RotateCcw size={14} /> Restablecer valores normales
            </button>
          )}
        </div>
      )}
    </div>
  );
}
