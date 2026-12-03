import { useEffect, useState } from 'react';
import Campo from './Campo.jsx';
import { Aviso, Cargando, MensajeError } from './Estados.jsx';
import { useDatos } from '../hooks/useDatos.js';
import { useEnvio } from '../hooks/useEnvio.js';
import { api } from '../services/api.js';

export default function PoliticaNotas() {
  const recurso = useDatos('/institution/grade-settings');
  const envio = useEnvio();
  const [form, setForm] = useState(null);
  const [guardado, setGuardado] = useState(false);
  useEffect(() => { if (recurso.datos) setForm(recurso.datos); }, [recurso.datos]);
  if (recurso.cargando && !form) return <Cargando texto="Cargando la política de notas…" />;
  if (recurso.error) return <MensajeError error={recurso.error} />;
  if (!form) return null;

  async function guardar(evento) {
    evento.preventDefault();
    const result = await envio.ejecutar(() => api.put('/institution/grade-settings', {
      scale: Number(form.scale), rounding: form.rounding, passingPct: Number(form.passingPct),
    }));
    if (result) { setForm(result.data); setGuardado(true); }
  }
  const cambiar = (campo) => (valor) => { setGuardado(false); setForm((previo) => ({ ...previo, [campo]: valor })); };
  return (
    <section className="tarjeta" aria-labelledby="politica-notas">
      <h2 id="politica-notas">Calificaciones de la institución</h2>
      <p>La regla se aplica a cursos abiertos. Las notas cerradas conservan la política con que se cerraron.</p>
      <form onSubmit={guardar}>
        <Campo etiqueta="Escala de la nota final" tipo="select" valor={form.scale} alCambiar={cambiar('scale')}
          opciones={[{ valor: 10, texto: 'De 0 a 10' }, { valor: 100, texto: 'De 0 a 100' }]} />
        <Campo etiqueta="Redondeo final" tipo="select" valor={form.rounding} alCambiar={cambiar('rounding')}
          opciones={[{ valor: 'unit', texto: 'Al porcentaje entero más cercano' }, { valor: 'half', texto: 'A la media unidad más cercana de la escala' }]}
          ayuda="Las mitades suben. Se aplica después de sumar el bono." />
        <Campo etiqueta="Mínimo para aprobar (%)" tipo="number" min={0} max={100} step={0.01} valor={form.passingPct} alCambiar={cambiar('passingPct')} required />
        <button className="boton" type="submit" disabled={envio.enviando}>{envio.enviando ? 'Guardando…' : 'Guardar política'}</button>
        {guardado && <Aviso tipo="exito">Política guardada.</Aviso>}
        <MensajeError error={envio.error} />
      </form>
    </section>
  );
}
