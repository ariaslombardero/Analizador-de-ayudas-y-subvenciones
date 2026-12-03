// La ficha mientras el modelo la escribe: cada dato aparece en cuanto llega y el que se está escribiendo
// lleva un cursor. Es solo una vista previa: las citas se comprueban y la puntuación se calcula al terminar.
import { Loader2 } from 'lucide-react';
import { leerJsonParcial } from '../lib/parcial';

type Idioma = 'castellano' | 'gallego';
const tx = (lang: Idioma, es: string, gl: string) => (lang === 'gallego' ? gl : es);

/** undefined = todavía no ha llegado; null = no consta. */
type Valor = string | null | undefined;

const dato = (d: any): Valor => {
  if (d === undefined) return undefined;
  if (!d || typeof d !== 'object') return undefined;
  if (d.estado === 'no_consta') return null;
  if (typeof d.valor === 'string' && d.valor) return d.valor;
  return d.estado ? null : undefined;
};

const lista = (xs: any, texto: (x: any) => string | undefined): Valor => {
  if (!Array.isArray(xs)) return undefined;
  const t = xs.map(texto).filter(Boolean) as string[];
  return t.length ? t.join(' · ') : null;
};

interface Fila {
  icono: string;
  es: string;
  gl: string;
  valor: (f: any) => Valor;
}

const FILAS: Fila[] = [
  { icono: '📌', es: 'Nombre', gl: 'Nome', valor: (f) => dato(f.nombre) },
  { icono: '🏛️', es: 'Organismo', gl: 'Organismo', valor: (f) => dato(f.organismo) },
  { icono: '🎯', es: 'Objeto', gl: 'Obxecto', valor: (f) => dato(f.objeto) },
  { icono: '🏷️', es: 'Fondo', gl: 'Fondo', valor: (f) => (f.fondo ? [f.fondo.categoria, dato(f.fondo.detalle)].filter(Boolean).join(' — ') || undefined : undefined) },
  { icono: '🧭', es: 'Líneas de actuación', gl: 'Liñas de actuación', valor: (f) => lista(f.actuaciones, (a) => a?.valor) },
  { icono: '📊', es: 'Reparto por líneas o tramos', gl: 'Reparto por liñas ou tramos', valor: (f) => lista(f.lineas, (l) => l?.nombre) },
  { icono: '💡', es: 'Gastos subvencionables', gl: 'Gastos subvencionables', valor: (f) => lista(f.gastos_subvencionables, (g) => g?.valor) },
  { icono: '👥', es: 'Beneficiarios', gl: 'Beneficiarios', valor: (f) => dato(f.beneficiarios?.detalle) },
  { icono: '💶', es: 'Presupuesto total', gl: 'Orzamento total', valor: (f) => dato(f.presupuesto_total?.detalle) },
  { icono: '🔝', es: 'Máximo por solicitud', gl: 'Máximo por solicitude', valor: (f) => dato(f.ayuda_maxima) },
  { icono: '💰', es: 'Cofinanciación', gl: 'Cofinanciamento', valor: (f) => dato(f.cofinanciacion?.detalle) },
  { icono: '⚖️', es: 'Criterios de valoración', gl: 'Criterios de valoración', valor: (f) => lista(f.criterios_valoracion, (k) => k?.criterio && `${k.criterio}${k.puntos_maximos != null ? ` (${k.puntos_maximos})` : ''}`) },
  { icono: '🗓️', es: 'Fin de solicitudes', gl: 'Fin de solicitudes', valor: (f) => dato(f.fechas?.fin_solicitud) },
  { icono: '📍', es: 'Ámbito', gl: 'Ámbito', valor: (f) => dato(f.ambito) },
  { icono: '📝', es: 'Procedimiento', gl: 'Procedemento', valor: (f) => (f.tramitacion ? dato(f.tramitacion.procedimiento_detalle) ?? (f.tramitacion.procedimiento ? String(f.tramitacion.procedimiento).replace(/_/g, ' ') : undefined) : undefined) },
  { icono: '⚠️', es: 'Requisitos y alertas', gl: 'Requisitos e alertas', valor: (f) => lista(f.requisitos_y_alertas, (r) => r?.valor) },
  { icono: '📊', es: 'Valoración de encaje', gl: 'Valoración de encaixe', valor: (f) => {
      const v = f.valoracion;
      if (!v) return undefined;
      const p = [v.relevancia_territorial?.puntos, v.alineacion_estrategica?.puntos, v.capacidad_tecnica?.puntos].filter((x) => typeof x === 'number');
      return p.length ? p.map((x) => `${x}/10`).join(' · ') : undefined;
    } },
];

export function FichaEnConstruccion({ texto, segundos, lang, explicacion }: { texto: string; segundos: number; lang: Idioma; explicacion: string }) {
  const ficha: any = leerJsonParcial(texto) ?? {};
  const valores = FILAS.map((r) => r.valor(ficha));
  const llegados = valores.filter((v) => v !== undefined).length;
  // El dato que se está escribiendo es el último que ha llegado
  let actual = -1;
  valores.forEach((v, i) => {
    if (v !== undefined) actual = i;
  });
  const escribiendo = texto.length > 0;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden" role="status" aria-live="polite">
      <div className="p-5 border-b border-slate-100 flex items-center gap-3">
        <Loader2 className="w-5 h-5 text-[#da291c] animate-spin shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-700">
            {escribiendo ? tx(lang, 'Construyendo la ficha…', 'Construíndo a ficha…') : tx(lang, 'Leyendo la convocatoria…', 'Lendo a convocatoria…')}{' '}
            <span className="text-slate-400 font-normal">{segundos} s</span>
          </p>
          <p className="text-xs text-slate-500">
            {escribiendo
              ? tx(lang, 'Al terminar se comprueban las citas y se calcula la puntuación.', 'Ao rematar compróbanse as citas e calcúlase a puntuación.')
              : explicacion}
          </p>
        </div>
        <span className="text-xs font-semibold text-slate-500 tabular-nums">
          {llegados}/{FILAS.length}
        </span>
      </div>
      <div className="h-1 bg-slate-100">
        <div className="h-1 bg-[#da291c] transition-all duration-500" style={{ width: `${(llegados / FILAS.length) * 100}%` }} />
      </div>
      <ul className="divide-y divide-slate-50">
        {FILAS.map((r, i) => {
          const v = valores[i];
          return (
            <li key={r.es} className={`flex gap-3 px-5 py-2.5 text-sm transition-colors duration-500 ${i === actual ? 'bg-red-50/60' : ''}`}>
              <span className="w-5 shrink-0 text-center">{r.icono}</span>
              <span className="w-44 shrink-0 font-semibold text-slate-700">{tx(lang, r.es, r.gl)}</span>
              <span className="flex-1 min-w-0">
                {v === undefined ? (
                  <span className="block h-3 mt-1 rounded bg-slate-100 animate-pulse" style={{ width: `${40 + ((i * 37) % 50)}%` }} />
                ) : v === null ? (
                  <span className="text-slate-400 italic">{tx(lang, 'No consta', 'Non consta')}</span>
                ) : (
                  <span className="text-slate-700 animate-[aparecer_.4s_ease-out]">
                    {v}
                    {i === actual && <span className="inline-block w-[2px] h-4 ml-0.5 align-middle bg-[#da291c] animate-pulse" />}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
