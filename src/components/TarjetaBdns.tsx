// Resumen de la convocatoria tal como la publica la BDNS y elección de los documentos para analizarlos: los de la
// propia BDNS (convocatoria y, si ya se resolvió, las resoluciones), las bases reguladoras y el extracto del boletín.
import { ExternalLink, FileText, Loader2, X } from 'lucide-react';
import { documentosOficiales, estadoBdns, urls, urlFichaBdns, type DocOficial, type FichaBdns } from '../lib/bdns';
import { fechaLarga } from '../lib/ficha';

type Idioma = 'castellano' | 'gallego';
const tx = (lang: Idioma, es: string, gl: string) => (lang === 'gallego' ? gl : es);
const kb = (n: number | null) => (n == null ? '' : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
const frase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

interface Props {
  bdns: FichaBdns;
  hoy: string;
  lang: Idioma;
  /** Claves de los documentos marcados (DocOficial.clave). */
  seleccion: Set<string>;
  /** Nombres de los documentos que ya están añadidos. */
  yaAnadidos: Set<string>;
  anadiendo: boolean;
  abriendoFicha: boolean;
  onSeleccion: (s: Set<string>) => void;
  onAnadir: () => void;
  onQuitar: () => void;
  onVerFichaPdf: () => void;
}

const GRUPOS: Array<{ grupo: DocOficial['grupo']; es: string; gl: string; nota?: [string, string] }> = [
  { grupo: 'convocatoria', es: 'Convocatoria', gl: 'Convocatoria' },
  { grupo: 'bases', es: 'Bases reguladoras', gl: 'Bases reguladoras', nota: ['Dicen qué se financia, qué gastos valen y cómo se puntúa.', 'Din que se financia, que gastos valen e como se puntúa.'] },
  { grupo: 'extracto', es: 'Extracto en el boletín', gl: 'Extracto no boletín', nota: ['Su fecha de publicación es la que abre el plazo.', 'A súa data de publicación é a que abre o prazo.'] },
  { grupo: 'resolucion', es: 'Resoluciones', gl: 'Resolucións', nota: ['De la convocatoria ya tramitada (a quién se concedió): no sirven para la ficha.', 'Da convocatoria xa tramitada (a quen se concedeu): non serven para a ficha.'] },
];

/** Si el documento ya está entre los añadidos (un extracto sin PDF se añade como texto). */
export const yaEsta = (d: DocOficial, yaAnadidos: Set<string>) => yaAnadidos.has(d.nombre) || yaAnadidos.has(d.nombre.replace(/\.pdf$/i, '.txt'));

export function TarjetaBdns({ bdns, hoy, lang, seleccion, yaAnadidos, anadiendo, abriendoFicha, onSeleccion, onAnadir, onQuitar, onVerFichaPdf }: Props) {
  const estado = estadoBdns(bdns, hoy);
  const colorEstado = { abierta: 'bg-green-50 text-green-700 border-green-200', proxima: 'bg-blue-50 text-blue-700 border-blue-200', cerrada: 'bg-slate-100 text-slate-600 border-slate-200', desconocido: 'bg-slate-50 text-slate-500 border-slate-200' }[estado];
  const nombreEstado = { abierta: tx(lang, 'Abierta', 'Aberta'), proxima: tx(lang, 'Aún no abierta', 'Aínda non aberta'), cerrada: tx(lang, 'Cerrada', 'Pechada'), desconocido: tx(lang, 'Sin estado', 'Sen estado') }[estado];
  const plazo =
    bdns.fechaInicio || bdns.fechaFin
      ? `${bdns.fechaInicio ? fechaLarga(bdns.fechaInicio, lang) : '…'} – ${bdns.fechaFin ? fechaLarga(bdns.fechaFin, lang) : '…'}`
      : [bdns.textoInicio, bdns.textoFin].filter(Boolean).join(' · ') || tx(lang, 'No consta', 'Non consta');
  const docs = documentosOficiales(bdns);
  const pendientes = docs.filter((d) => seleccion.has(d.clave) && !yaEsta(d, yaAnadidos));
  const titulo = lang === 'gallego' && bdns.tituloCooficial ? bdns.tituloCooficial : bdns.titulo;
  // La sede a veces es una frase con la dirección dentro
  const sedeUrl = bdns.sede ?? urls(bdns.sedeTexto ?? '')[0] ?? null;
  const sedeTexto = bdns.sedeTexto && !/^https?:\/\/\S+$/.test(bdns.sedeTexto) ? bdns.sedeTexto.replace(/\(?https?:\/\/\S+\)?/g, '').trim() : null;
  const extracto = bdns.anuncios[0];

  return (
    <div className="border border-slate-200 rounded-xl bg-slate-50/60 p-4 space-y-3 text-sm">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-xs mb-1">
            <span className="font-bold text-slate-500">BDNS {bdns.codigo}</span>
            <span className={`border px-2 py-0.5 rounded-full font-semibold ${colorEstado}`}>{nombreEstado}</span>
            <a href={urlFichaBdns(bdns.codigo)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-marca-oscuro hover:underline">
              {tx(lang, 'Ver en la BDNS', 'Ver na BDNS')} <ExternalLink className="w-3 h-3" />
            </a>
            {bdns.idInterno ? (
              <button onClick={onVerFichaPdf} disabled={abriendoFicha} className="inline-flex items-center gap-1 text-marca-oscuro hover:underline cursor-pointer disabled:opacity-60">
                {abriendoFicha ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileText className="w-3 h-3" />}
                {tx(lang, 'Ficha PDF de la BDNS', 'Ficha PDF da BDNS')}
              </button>
            ) : null}
          </div>
          <p className="font-semibold text-slate-800 line-clamp-3">{titulo}</p>
          <p className="text-xs text-slate-500 mt-0.5">{bdns.organo}</p>
        </div>
        <button onClick={onQuitar} className="p-1 rounded hover:bg-slate-200 cursor-pointer" aria-label={tx(lang, 'Quitar la convocatoria de la BDNS', 'Quitar a convocatoria da BDNS')}>
          <X className="w-4 h-4 text-slate-500" />
        </button>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
        <div>
          <dt className="text-slate-500">{tx(lang, 'Presupuesto', 'Orzamento')}</dt>
          <dd className="font-semibold text-slate-800">{bdns.presupuesto != null ? `${bdns.presupuesto.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €` : tx(lang, 'No consta', 'Non consta')}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-slate-500">{tx(lang, 'Plazo de solicitud', 'Prazo de solicitude')}</dt>
          <dd className="font-semibold text-slate-800">{plazo}</dd>
        </div>
        {(bdns.tipoConvocatoria || bdns.instrumento) && (
          <div>
            <dt className="text-slate-500">{tx(lang, 'Tipo de convocatoria', 'Tipo de convocatoria')}</dt>
            <dd className="text-slate-800">{[bdns.tipoConvocatoria, bdns.instrumento && frase(bdns.instrumento)].filter(Boolean).join(' · ')}</dd>
          </div>
        )}
        {extracto && (
          <div>
            <dt className="text-slate-500">{tx(lang, 'Extracto publicado', 'Extracto publicado')}</dt>
            <dd className="text-slate-800">{[extracto.diario?.split(/[.·]/)[0].trim(), extracto.fecha ? fechaLarga(extracto.fecha, lang) : null].filter(Boolean).join(', ')}</dd>
          </div>
        )}
        {bdns.finalidad && (
          <div>
            <dt className="text-slate-500">{tx(lang, 'Finalidad', 'Finalidade')}</dt>
            <dd className="text-slate-800">{bdns.finalidad}</dd>
          </div>
        )}
        {sedeUrl && (
          <div className="sm:col-span-3">
            <dt className="text-slate-500">{tx(lang, 'Sede electrónica', 'Sede electrónica')}</dt>
            <dd className="text-slate-800">
              {sedeTexto && <span>{sedeTexto} </span>}
              <a href={sedeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-marca-oscuro hover:underline break-all">
                {sedeUrl.replace(/^https?:\/\//, '')} <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </dd>
          </div>
        )}
        {(bdns.fondos.length > 0 || bdns.mrr || bdns.ayudaEstado) && (
          <div className="sm:col-span-3">
            <dt className="text-slate-500">{tx(lang, 'Fondos y ayudas de Estado', 'Fondos e axudas de Estado')}</dt>
            <dd className="text-slate-800">{[...bdns.fondos, bdns.mrr ? 'MRR' : null, bdns.ayudaEstado].filter(Boolean).join('; ')}</dd>
          </div>
        )}
      </dl>

      <div className="space-y-2">
        {GRUPOS.map(({ grupo, es, gl, nota }) => {
          const delGrupo = docs.filter((d) => d.grupo === grupo);
          if (!delGrupo.length) return null;
          return (
            <div key={grupo}>
              <p className="text-xs font-semibold text-slate-600">
                {tx(lang, es, gl)}
                {nota && <span className="font-normal text-slate-400"> · {tx(lang, ...nota)}</span>}
              </p>
              <ul className="space-y-1 mt-1">
                {delGrupo.map((d) => {
                  const ya = yaEsta(d, yaAnadidos);
                  const sePuede = !!d.origen;
                  return (
                    <li key={d.clave} className="flex items-start gap-2 text-xs">
                      <label className={`flex items-start gap-2 flex-1 min-w-0 ${ya || !sePuede ? 'text-slate-400' : 'text-slate-700 cursor-pointer'}`}>
                        <input
                          type="checkbox"
                          disabled={ya || !sePuede}
                          checked={ya || seleccion.has(d.clave)}
                          onChange={(e) => {
                            const s = new Set(seleccion);
                            if (e.target.checked) s.add(d.clave);
                            else s.delete(d.clave);
                            onSeleccion(s);
                          }}
                          className="mt-0.5 accent-marca"
                        />
                        <FileText className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
                        <span className="min-w-0">
                          <span className="break-all">{d.nombre}</span>
                          <span className="text-slate-400">
                            {d.descripcion && d.descripcion !== d.nombre ? ` · ${d.descripcion.length > 160 ? `${d.descripcion.slice(0, 160)}…` : d.descripcion}` : ''}
                            {d.bytes ? ` · ${kb(d.bytes)}` : ''}
                            {ya ? ` · ${tx(lang, 'añadido', 'engadido')}` : ''}
                            {!sePuede ? ` · ${tx(lang, 'no se puede descargar desde aquí: ábrelo y súbelo a mano', 'non se pode descargar desde aquí: ábreo e súbeo a man')}` : ''}
                          </span>
                        </span>
                      </label>
                      {d.enlace && (
                        <a href={d.enlace} target="_blank" rel="noreferrer" className="shrink-0 p-0.5 text-slate-400 hover:text-marca-oscuro" title={tx(lang, 'Abrir en su web', 'Abrir na súa web')} aria-label={tx(lang, 'Abrir en su web', 'Abrir na súa web')}>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        {docs.length === 0 && <p className="text-xs text-slate-500">{tx(lang, 'La BDNS no tiene documentos de esta convocatoria: súbelos a mano.', 'A BDNS non ten documentos desta convocatoria: súbeos a man.')}</p>}
      </div>

      {docs.length > 0 && (
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={onAnadir}
            disabled={!pendientes.length || anadiendo}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
          >
            {anadiendo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {pendientes.length
              ? tx(lang, `Añadir ${pendientes.length} ${pendientes.length === 1 ? 'documento' : 'documentos'}`, `Engadir ${pendientes.length} ${pendientes.length === 1 ? 'documento' : 'documentos'}`)
              : tx(lang, 'Documentos añadidos', 'Documentos engadidos')}
          </button>
          <span className="text-xs text-slate-500">
            {tx(lang, 'Al analizar, la ficha se contrastará con estos datos oficiales.', 'Ao analizar, a ficha contrastarase con estes datos oficiais.')}
          </span>
        </div>
      )}
    </div>
  );
}
