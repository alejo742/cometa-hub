import { useApp } from '../app/AppContext';
import { Button, Callout, PageHead } from '../ui/components';
import { Intensity } from './MotionLab';

export function Settings() {
  const { prefs, setPrefs, motion, setMotion, resetDemo } = useApp();
  return (
    <div className="stack-lg">
      <PageHead eyebrow="Ajustes" title="Ajustes del prototipo" lede="Visibilidad, movimiento y controles de demostración." />
      <section className="card stack" aria-labelledby="motion">
        <h2 id="motion" className="section-title">
          Movimiento
        </h2>
        <Intensity value={motion.intensity} onChange={(i) => setMotion({ ...motion, intensity: i })} />
        <p className="small muted">«Reducida» quita animaciones; todas las tareas funcionan igual. «Según el sistema» respeta la preferencia de tu dispositivo.</p>
      </section>

      <section className="card stack" aria-labelledby="cal">
        <h2 id="cal" className="section-title">
          Calendarios
        </h2>
        <div className="connect-disabled">
          <p>Conectar calendarios no está disponible en este prototipo. En un piloto sería voluntario, por cuenta y revocable, y solo compartiría libre/ocupado para reuniones específicas.</p>
        </div>
      </section>

      <section className="card stack" aria-labelledby="demo">
        <h2 id="demo" className="section-title">
          Controles de demostración
        </h2>
        <label className="checkbox-row">
          <input type="checkbox" checked={prefs.persistSynthetic} onChange={(e) => setPrefs({ persistSynthetic: e.target.checked })} />
          Recordar el estado sintético de la demo en este navegador
        </label>
        <p className="small muted">
          Apagado por defecto. Si lo activas, se guarda solo el estado de los datos ficticios; los nombres de archivos que elijas se reemplazan y los archivos nunca se guardan. Usa solo datos inventados.
        </p>
        <label className="checkbox-row">
          <input type="checkbox" checked={prefs.simulateNetworkFailure} onChange={(e) => setPrefs({ simulateNetworkFailure: e.target.checked })} />
          Simular que se pierde la respuesta al enviar un comprobante
        </label>
        <p className="small muted">Sirve para probar «revisar estado» y reintentos sin duplicar el envío.</p>
        <Callout tone="warn">El selector Miembro/Staff solo cambia la vista. No es autenticación ni separa permisos.</Callout>
        <div>
          <Button kind="danger" onClick={resetDemo}>
            Reiniciar demo
          </Button>
        </div>
      </section>
    </div>
  );
}
