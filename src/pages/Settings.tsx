import { useApp } from '../app/AppContext';
import { Button, PageHead } from '../ui/components';
import { Intensity } from './MotionLab';

export function Settings() {
  const { prefs, setPrefs, motion, setMotion, resetDemo } = useApp();
  return (
    <div className="stack">
      <PageHead title="Ajustes" />
      <fieldset className="stack">
        <legend className="field-title">Movimiento</legend>
        <Intensity value={motion.intensity} onChange={(i) => setMotion({ ...motion, intensity: i })} />
      </fieldset>
      <fieldset className="choices">
        <legend className="field-title">Demo</legend>
        <label className="checkbox-row">
          <input type="checkbox" checked={prefs.persistSynthetic} onChange={(e) => setPrefs({ persistSynthetic: e.target.checked })} />
          Recordar la demo en este navegador
        </label>
        <label className="checkbox-row">
          <input type="checkbox" checked={prefs.simulateNetworkFailure} onChange={(e) => setPrefs({ simulateNetworkFailure: e.target.checked })} />
          Simular que se pierde la respuesta al enviar
        </label>
      </fieldset>
      <div>
        <Button kind="danger" onClick={resetDemo}>
          Reiniciar demo
        </Button>
      </div>
    </div>
  );
}
