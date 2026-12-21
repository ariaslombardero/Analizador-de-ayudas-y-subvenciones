// Registro permanente con su panel: cifras por estado, plazos de los próximos 30 días, convocatorias en marcha con
// el plazo cerrado, importes, y la lista editable (estado, importes, motivo y notas). Copia de seguridad y CSV.
import { AlertTriangle, CalendarClock, Download, FolderOpen, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Analisis } from '../lib/analisis';
import { ETIQUETA_RECOMENDACION, COLOR_RECOMENDACION, fechaLarga } from '../lib/ficha';
import {
  ESTADOS,
  NOMBRE_ESTADO,
  actualizarEntrada,
  borrarEntrada,
  copiaRegistro,
  importarCopia,
  leerCopia,
  listarRegistro,
  registroCsv,
  resumenPanel,
  type EntradaRegistro,
  type EstadoRegistro,
} from '../lib/registro';

type Idioma = 'castellano' | 'gallego';
const tx = (lang: Idioma, es: string, gl: string) => (lang === 'gallego' ? gl : es);
const euros = (n: number) => `${n.toLocaleString('es-ES', { maximumFractionDigits: 0 })} €`;

const COLOR_ESTADO: Record<EstadoRegistro, string> = {
  estudiando: 'bg-slate-100 text-slate-700',
  se_presenta: 'bg-blue-50 text-blue-700',
  descartada: 'bg-slate-50 text-slate-400',
  presentada: 'bg-amber-50 text-amber-800',
  concedida: 'bg-green-50 text-green-700',
  denegada: 'bg-red-50 text-red-700',
};

function bajar(contenido: string, nombre: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const numero = (s: string): number | null => {
  const limpio = s.replace(/\s|€/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (!limpio) return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
};

export function RegistroPanel({ lang, hoy, onAbrir, onCerrar }: { lang: Idioma; hoy: string; onAbrir: (a: Analisis) => void; onCerrar: () => void }) {
  const [entradas, setEntradas] = useState<EntradaRegistro[] | null>(null);
  const [filtro, setFiltro] = useState<EstadoRegistro | 'todas'>('todas');
  const [aviso, setAviso] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  const cargar = () =>
    listarRegistro()
      .then(setEntradas)
      .catch((e) => {
        setEntradas([]);
        setAviso(String(e?.message ?? e));
      });
  useEffect(() => {
    cargar();
  }, []);

  const resumen = useMemo(() => resumenPanel(entradas ?? [], hoy), [entradas, hoy]);
  const visibles = (entradas ?? []).filter((e) => filtro === 'todas' || e.estado === filtro);

  const cambiar = async (e: EntradaRegistro, cambios: Parameters<typeof actualizarEntrada>[1]) => {
    const nueva = await actualizarEntrada(e.clave, cambios);
    if (nueva) setEntradas((l) => (l ?? []).map((x) => (x.clave === e.clave ? nueva : x)));
  };

  const fecha = (e: EntradaRegistro) => (e.finSolicitud ? fechaLarga(e.finSolicitud, lang) : e.plazoTexto ? e.plazoTexto : tx(lang, 'No consta', 'Non consta'));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-center overflow-y-auto p-3 sm:p-6" onClick={onCerrar}>
      <div className="bg-slate-50 rounded-2xl shadow-2xl w-full max-w-6xl h-fit" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={tx(lang, 'Registro de convocatorias', 'Rexistro de convocatorias')}>
        {/* Cabecera */}
        <div className="flex items-center gap-3 px-5 py-4 bg-white border-b border-slate-200 rounded-t-2xl">
          <FolderOpen className="w-5 h-5 text-marca" />
          <div className="flex-1">
            <h2 className="font-bold text-slate-900">{tx(lang, 'Registro de convocatorias', 'Rexistro de convocatorias')}</h2>
            <p className="text-xs text-slate-500">
              {tx(
                lang,
                'Cada convocatoria analizada, con lo que decidiste. Se guarda en este navegador: haz copias de seguridad.',
                'Cada convocatoria analizada, co que decidiches. Gárdase neste navegador: fai copias de seguridade.'
              )}
            </p>
          </div>
          <button onClick={onCerrar} className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer" aria-label={tx(lang, 'Cerrar', 'Pechar')}>
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Panel */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Cifra titulo={tx(lang, 'Convocatorias', 'Convocatorias')} valor={String(resumen.total)} />
            <Cifra titulo={tx(lang, 'En estudio o para presentar', 'En estudo ou para presentar')} valor={String(resumen.porEstado.estudiando + resumen.porEstado.se_presenta)} />
            <Cifra titulo={tx(lang, 'Importe solicitado', 'Importe solicitado')} valor={euros(resumen.solicitado)} />
            <Cifra titulo={tx(lang, 'Importe concedido', 'Importe concedido')} valor={euros(resumen.concedido)} destacado />
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <button onClick={() => setFiltro('todas')} className={`px-2.5 py-1 rounded-full border cursor-pointer ${filtro === 'todas' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200 text-slate-600'}`}>
              {tx(lang, 'Todas', 'Todas')} {resumen.total}
            </button>
            {ESTADOS.map((e) => (
              <button key={e} onClick={() => setFiltro(e)} className={`px-2.5 py-1 rounded-full border cursor-pointer ${filtro === e ? 'bg-slate-900 text-white border-slate-900' : `${COLOR_ESTADO[e]} border-transparent`}`}>
                {tx(lang, ...NOMBRE_ESTADO[e])} {resumen.porEstado[e]}
              </button>
            ))}
          </div>

          {(resumen.proximas.length > 0 || resumen.cerradasEnMarcha.length > 0) && (
            <div className="grid md:grid-cols-2 gap-3">
              {resumen.proximas.length > 0 && (
                <div className="bg-white border border-amber-200 rounded-xl p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-amber-800 mb-2">
                    <CalendarClock className="w-4 h-4" /> {tx(lang, 'Cierran en los próximos 30 días', 'Pechan nos próximos 30 días')}
                  </p>
                  <ul className="space-y-1 text-xs">
                    {resumen.proximas.map((e) => (
                      <li key={e.clave} className="flex gap-2">
                        <span className="font-semibold text-slate-700 shrink-0 tabular-nums">{fechaLarga(e.finSolicitud!, lang)}</span>
                        <button onClick={() => onAbrir(e.analisis)} className="text-left text-slate-600 hover:text-marca-oscuro hover:underline line-clamp-1 cursor-pointer">
                          {e.titulo}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {resumen.cerradasEnMarcha.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-700 mb-2">
                    <AlertTriangle className="w-4 h-4 text-slate-500" /> {tx(lang, 'En marcha, pero con el plazo cerrado', 'En marcha, pero co prazo pechado')}
                  </p>
                  <p className="text-xs text-slate-500 mb-1">{tx(lang, 'Actualiza su estado (presentada, descartada…).', 'Actualiza o seu estado (presentada, descartada…).')}</p>
                  <ul className="space-y-1 text-xs">
                    {resumen.cerradasEnMarcha.map((e) => (
                      <li key={e.clave}>
                        <button onClick={() => onAbrir(e.analisis)} className="text-left text-slate-600 hover:text-marca-oscuro hover:underline line-clamp-1 cursor-pointer">
                          {e.titulo}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Lista */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            {entradas == null ? (
              <p className="p-6 text-sm text-slate-500">{tx(lang, 'Cargando…', 'Cargando…')}</p>
            ) : visibles.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                {entradas.length === 0
                  ? tx(lang, 'Todavía no hay nada. Cada convocatoria que analices se añade aquí sola.', 'Aínda non hai nada. Cada convocatoria que analices engádese aquí soa.')
                  : tx(lang, 'Ninguna convocatoria en este estado.', 'Ningunha convocatoria neste estado.')}
              </p>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 text-left">
                  <tr>
                    <th className="px-3 py-2 font-semibold">{tx(lang, 'Convocatoria', 'Convocatoria')}</th>
                    <th className="px-3 py-2 font-semibold">{tx(lang, 'Cierre', 'Peche')}</th>
                    <th className="px-3 py-2 font-semibold">{tx(lang, 'Encaje', 'Encaixe')}</th>
                    <th className="px-3 py-2 font-semibold">{tx(lang, 'Estado', 'Estado')}</th>
                    <th className="px-3 py-2 font-semibold">{tx(lang, 'Solicitado / concedido (€)', 'Solicitado / concedido (€)')}</th>
                    <th className="px-3 py-2 font-semibold">{tx(lang, 'Motivo y notas', 'Motivo e notas')}</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibles.map((e) => (
                    <tr key={e.clave} className="align-top">
                      <td className="px-3 py-2 min-w-[16rem] max-w-sm">
                        <button onClick={() => onAbrir(e.analisis)} className="text-left font-semibold text-slate-800 hover:text-marca-oscuro hover:underline line-clamp-3 cursor-pointer" title={tx(lang, 'Abrir el análisis', 'Abrir a análise')}>
                          {e.titulo}
                        </button>
                        <p className="text-slate-400 mt-0.5">
                          {e.codigoBdns ? `BDNS ${e.codigoBdns} · ` : ''}
                          {e.organismo ?? ''}
                        </p>
                      </td>
                      <td className={`px-3 py-2 min-w-[7rem] ${e.finSolicitud && e.finSolicitud < hoy ? 'text-slate-400' : 'text-slate-700'}`}>{fecha(e)}</td>
                      <td className="px-3 py-2 w-28">
                        <span className="font-bold tabular-nums" style={{ color: COLOR_RECOMENDACION[e.recomendacion] }}>
                          {e.puntuacion.toFixed(1)}
                        </span>
                        <p className="text-[10px] text-slate-500">{ETIQUETA_RECOMENDACION[e.recomendacion][lang === 'gallego' ? 1 : 0]}</p>
                      </td>
                      <td className="px-3 py-2 min-w-[9rem]">
                        <select
                          value={e.estado}
                          onChange={(ev) => cambiar(e, { estado: ev.target.value as EstadoRegistro })}
                          className={`w-full rounded-md px-2 py-1 border border-slate-200 font-semibold cursor-pointer ${COLOR_ESTADO[e.estado]}`}
                          aria-label={tx(lang, 'Estado', 'Estado')}
                        >
                          {ESTADOS.map((s) => (
                            <option key={s} value={s}>
                              {tx(lang, ...NOMBRE_ESTADO[s])}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 min-w-[8.5rem] space-y-1">
                        <CampoNumero valor={e.importeSolicitado} etiqueta={tx(lang, 'Solicitado', 'Solicitado')} onCambio={(n) => cambiar(e, { importeSolicitado: n })} />
                        <CampoNumero valor={e.importeConcedido} etiqueta={tx(lang, 'Concedido', 'Concedido')} onCambio={(n) => cambiar(e, { importeConcedido: n })} />
                      </td>
                      <td className="px-3 py-2 min-w-48 space-y-1">
                        {e.estado === 'descartada' && <CampoTexto valor={e.motivo} etiqueta={tx(lang, 'Por qué se descarta', 'Por que se descarta')} onCambio={(s) => cambiar(e, { motivo: s })} />}
                        <CampoTexto valor={e.notas} etiqueta={tx(lang, 'Notas', 'Notas')} onCambio={(s) => cambiar(e, { notas: s })} />
                      </td>
                      <td className="px-2 py-2">
                        <button
                          onClick={async () => {
                            if (!window.confirm(tx(lang, `¿Quitar «${e.titulo.slice(0, 80)}» del registro? No se puede deshacer.`, `Quitar «${e.titulo.slice(0, 80)}» do rexistro? Non se pode desfacer.`))) return;
                            await borrarEntrada(e.clave);
                            setEntradas((l) => (l ?? []).filter((x) => x.clave !== e.clave));
                          }}
                          className="p-1.5 rounded text-slate-300 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          aria-label={tx(lang, 'Quitar del registro', 'Quitar do rexistro')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Copias y CSV */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button onClick={() => bajar(registroCsv(entradas ?? [], lang), `registro_convocatorias_${hoy}.csv`, 'text/csv;charset=utf-8')} disabled={!entradas?.length} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer">
              <Download className="w-3.5 h-3.5" /> CSV <span className="font-normal text-slate-400">{tx(lang, '(Excel)', '(Excel)')}</span>
            </button>
            <button onClick={() => bajar(copiaRegistro(entradas ?? []), `copia_registro_${hoy}.json`, 'application/json')} disabled={!entradas?.length} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer">
              <Download className="w-3.5 h-3.5" /> {tx(lang, 'Copia de seguridad', 'Copia de seguridade')}
            </button>
            <button onClick={() => archivo.current?.click()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> {tx(lang, 'Recuperar una copia', 'Recuperar unha copia')}
            </button>
            <input
              ref={archivo}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (ev) => {
                const f = ev.target.files?.[0];
                ev.target.value = '';
                if (!f) return;
                try {
                  const r = await importarCopia(leerCopia(await f.text()));
                  setAviso(tx(lang, `Copia recuperada: ${r.nuevas} nuevas, ${r.actualizadas} actualizadas y ${r.sinCambios} sin cambios.`, `Copia recuperada: ${r.nuevas} novas, ${r.actualizadas} actualizadas e ${r.sinCambios} sen cambios.`));
                  cargar();
                } catch (e) {
                  setAviso(e instanceof Error ? e.message : String(e));
                }
              }}
            />
            <span className="text-slate-400">{tx(lang, 'Recuperar una copia no borra nada: añade lo que falta y actualiza lo más antiguo.', 'Recuperar unha copia non borra nada: engade o que falta e actualiza o máis antigo.')}</span>
          </div>
          {aviso && <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2">{aviso}</p>}
        </div>
      </div>
    </div>
  );
}

function Cifra({ titulo, valor, destacado }: { titulo: string; valor: string; destacado?: boolean }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3">
      <p className="text-[11px] text-slate-500">{titulo}</p>
      <p className={`text-lg font-bold tabular-nums ${destacado ? 'text-green-700' : 'text-slate-900'}`}>{valor}</p>
    </div>
  );
}

function CampoNumero({ valor, etiqueta, onCambio }: { valor: number | null; etiqueta: string; onCambio: (n: number | null) => void }) {
  const [texto, setTexto] = useState(valor == null ? '' : valor.toLocaleString('es-ES'));
  useEffect(() => setTexto(valor == null ? '' : valor.toLocaleString('es-ES')), [valor]);
  return (
    <input
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => {
        const n = numero(texto);
        if (n !== valor) onCambio(n);
      }}
      placeholder={etiqueta}
      aria-label={etiqueta}
      inputMode="decimal"
      className="w-full px-2 py-1 border border-slate-200 rounded-md text-right tabular-nums"
    />
  );
}

function CampoTexto({ valor, etiqueta, onCambio }: { valor: string; etiqueta: string; onCambio: (s: string) => void }) {
  const [texto, setTexto] = useState(valor);
  useEffect(() => setTexto(valor), [valor]);
  return (
    <textarea
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => texto !== valor && onCambio(texto)}
      placeholder={etiqueta}
      aria-label={etiqueta}
      rows={1}
      className="w-full px-2 py-1 border border-slate-200 rounded-md resize-y"
    />
  );
}
