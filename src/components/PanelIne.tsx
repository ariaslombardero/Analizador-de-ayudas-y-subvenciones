// Panel «Datos del INE» del perfil: eliges el territorio (la provincia entera, un municipio o varios), la aplicación
// consulta la API pública del INE y enseña los datos con su año y su fuente; solo pasan al perfil si los aceptas.
import { BarChart3, ExternalLink, Loader2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { indicadoresIne, lineasIndicadores, poblacionProvincia, provinciasIne, type IndicadoresIne, type Provincia, type SerieMunicipio } from '../lib/ine';
import type { TipoEntidad } from '../lib/perfil';
import { mismaProvincia, nombreLegible, provinciaDe } from '../lib/provincias';

type Idioma = 'castellano' | 'gallego';
const tx = (lang: Idioma, es: string, gl: string) => (lang === 'gallego' ? gl : es);
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

interface Props {
  lang: Idioma;
  tipo: TipoEntidad;
  /** «Lugo, Galicia»: sirve para proponer la provincia. */
  ambito: string;
  poblacionActual: number | null;
  hoy: string;
  /**
   * `provincia`: la elegida, como se dice («A Coruña»); `lugar`: la provincia o el municipio si es uno solo, para
   * proponer el nombre de la entidad (null si son varios municipios).
   */
  onAceptar: (i: IndicadoresIne, usarPoblacion: boolean, elegido: { provincia: string; lugar: string | null }) => void;
  onCerrar: () => void;
}

export function PanelIne({ lang, tipo, ambito, poblacionActual, hoy, onAceptar, onCerrar }: Props) {
  const [provincias, setProvincias] = useState<Provincia[] | null>(null);
  const [provincia, setProvincia] = useState<Provincia | null>(null);
  // Una diputación usa la provincia entera; el resto, sus municipios
  const [modo, setModo] = useState<'provincia' | 'municipios'>(tipo === 'diputacion' ? 'provincia' : 'municipios');
  const [municipios, setMunicipios] = useState<SerieMunicipio[] | null>(null);
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [filtro, setFiltro] = useState('');
  const [cargando, setCargando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Sube con «Reintentar»: vuelve a pedir lo que no llegó (provincias o municipios). */
  const [intento, setIntento] = useState(0);
  const [resultado, setResultado] = useState<IndicadoresIne | null>(null);
  const [usarPoblacion, setUsarPoblacion] = useState(true);

  // Provincias del INE; se propone la que aparezca en «Provincia y comunidad»
  useEffect(() => {
    if (provincias) return;
    setError(null);
    setCargando(tx(lang, 'Cargando provincias…', 'Cargando provincias…'));
    provinciasIne()
      .then((ps) => {
        setProvincias(ps);
        const elegida = provinciaDe(ambito) ?? ambito.split(',')[0];
        const propuesta = elegida.trim() ? ps.find((x) => mismaProvincia(x.nombre, elegida)) : undefined;
        if (propuesta) setProvincia(propuesta);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setCargando(null));
  }, [intento]); // eslint-disable-line react-hooks/exhaustive-deps

  // Municipios de la provincia elegida, para elegir uno o varios
  useEffect(() => {
    setMunicipios(null);
    setElegidos(new Set());
    setResultado(null);
    if (!provincia || modo !== 'municipios') return;
    setError(null);
    setCargando(tx(lang, 'Cargando municipios…', 'Cargando concellos…'));
    poblacionProvincia(provincia, 1)
      .then((r) => setMunicipios(r.municipios))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setCargando(null));
  }, [provincia, modo, intento]); // eslint-disable-line react-hooks/exhaustive-deps

  const visibles = useMemo(() => (municipios ?? []).filter((m) => !filtro || sinTildes(m.nombre).includes(sinTildes(filtro))), [municipios, filtro]);
  const puedeConsultar = !!provincia && (modo === 'provincia' || elegidos.size > 0) && !cargando;

  const consultar = async () => {
    if (!provincia) return;
    setError(null);
    setResultado(null);
    setCargando(tx(lang, 'Consultando el INE…', 'Consultando o INE…'));
    try {
      setResultado(await indicadoresIne(provincia, modo === 'provincia' ? [] : [...elegidos], hoy));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(null);
    }
  };

  const campo = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#da291c]/30 focus:border-[#da291c] bg-white';

  return (
    <div className="border border-blue-200 bg-blue-50/50 rounded-xl p-4 space-y-3">
      <div className="flex items-start gap-2">
        <BarChart3 className="w-4 h-4 text-blue-700 mt-0.5" />
        <div className="flex-1">
          <p className="text-sm font-semibold text-slate-800">{tx(lang, 'Datos oficiales del INE', 'Datos oficiais do INE')}</p>
          <p className="text-xs text-slate-500">
            {tx(
              lang,
              'Población y su evolución, municipios por tamaño, edad media, envejecimiento y dependencia, con el año y la tabla de cada dato. Se consultan en el momento; solo pasan al perfil si los aceptas.',
              'Poboación e a súa evolución, concellos por tamaño, idade media, avellentamento e dependencia, co ano e a táboa de cada dato. Consúltanse no momento; só pasan ao perfil se os aceptas.'
            )}
          </p>
        </div>
        <button onClick={onCerrar} className="p-1 rounded hover:bg-blue-100 cursor-pointer" aria-label={tx(lang, 'Cerrar los datos del INE', 'Pechar os datos do INE')}>
          <X className="w-4 h-4 text-slate-500" />
        </button>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="ine-provincia">{tx(lang, 'Provincia', 'Provincia')}</label>
          <select
            id="ine-provincia"
            className={campo}
            value={provincia?.id ?? ''}
            disabled={!provincias}
            onChange={(e) => setProvincia(provincias?.find((x) => x.id === Number(e.target.value)) ?? null)}
          >
            <option value="">{tx(lang, 'Elige la provincia', 'Escolle a provincia')}</option>
            {provincias?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span className="block text-xs font-semibold text-slate-600 mb-1">{tx(lang, 'Territorio de la entidad', 'Territorio da entidade')}</span>
          <div className="flex gap-1 p-0.5 bg-white border border-slate-200 rounded-lg" role="radiogroup">
            {(
              [
                ['provincia', tx(lang, 'Toda la provincia', 'Toda a provincia')],
                ['municipios', tx(lang, 'Uno o varios municipios', 'Un ou varios concellos')],
              ] as const
            ).map(([v, texto]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={modo === v}
                onClick={() => setModo(v)}
                className={`flex-1 px-2 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${modo === v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {texto}
              </button>
            ))}
          </div>
        </div>
      </div>

      {modo === 'municipios' && provincia && (
        <div>
          <div className="flex items-center gap-2 mb-1">
            <input className={campo} placeholder={tx(lang, 'Buscar municipio…', 'Buscar concello…')} value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label={tx(lang, 'Buscar municipio', 'Buscar concello')} />
            <span className="text-xs text-slate-500 shrink-0">
              {elegidos.size} {tx(lang, 'elegidos', 'escollidos')}
            </span>
          </div>
          <div className="max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-lg p-2 grid sm:grid-cols-2 gap-x-3">
            {municipios === null && <p className="text-xs text-slate-400 p-1">{tx(lang, 'Cargando…', 'Cargando…')}</p>}
            {visibles.map((m) => (
              <label key={m.nombre} className="flex items-center gap-2 text-xs text-slate-700 py-0.5 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-[#da291c]"
                  checked={elegidos.has(m.nombre)}
                  onChange={(e) => {
                    const s = new Set(elegidos);
                    if (e.target.checked) s.add(m.nombre);
                    else s.delete(m.nombre);
                    setElegidos(s);
                    setResultado(null);
                  }}
                />
                <span className="flex-1">{m.nombre}</span>
                <span className="text-slate-400">{(m.datos[0]?.valor ?? 0).toLocaleString('es-ES')}</span>
              </label>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {tx(lang, 'Un ayuntamiento: su municipio. Una mancomunidad o comarca: todos sus municipios (se suman).', 'Un concello: o seu municipio. Unha mancomunidade ou comarca: todos os seus concellos (súmanse).')}
          </p>
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          onClick={consultar}
          disabled={!puedeConsultar}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-700 text-white hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
        >
          {cargando && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {tx(lang, 'Consultar el INE', 'Consultar o INE')}
        </button>
        {cargando && <span className="text-xs text-slate-500">{cargando}</span>}
      </div>
      {error && (
        <p className="text-xs text-red-700">
          {error}{' '}
          {(!provincias || (modo === 'municipios' && !municipios)) && !cargando && (
            <button onClick={() => setIntento((x) => x + 1)} className="font-semibold underline cursor-pointer">
              {tx(lang, 'Reintentar', 'Tentar de novo')}
            </button>
          )}
        </p>
      )}

      {resultado && (
        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
          <p className="text-xs font-semibold text-slate-700">{resultado.territorio}</p>
          <ul className="text-xs text-slate-700 space-y-1 list-disc pl-4">
            {lineasIndicadores(resultado).map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-500">
            {tx(lang, 'Fuente: INE', 'Fonte: INE')} ·{' '}
            {resultado.fuentes.map((f, i) => (
              <span key={f.url}>
                {i > 0 && ' · '}
                <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[#b8102a] hover:underline">
                  {f.nombre} <ExternalLink className="w-3 h-3" />
                </a>
              </span>
            ))}
          </p>
          {resultado.poblacion && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input type="checkbox" className="accent-[#da291c]" checked={usarPoblacion} onChange={(e) => setUsarPoblacion(e.target.checked)} />
              {tx(
                lang,
                `Poner ${resultado.poblacion.valor.toLocaleString('es-ES')} como población del perfil (ahora: ${poblacionActual != null ? poblacionActual.toLocaleString('es-ES') : 'sin dato'})`,
                `Poñer ${resultado.poblacion.valor.toLocaleString('es-ES')} como poboación do perfil (agora: ${poblacionActual != null ? poblacionActual.toLocaleString('es-ES') : 'sen dato'})`
              )}
            </label>
          )}
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => {
                const prov = nombreLegible(provincia?.nombre ?? '');
                onAceptar(resultado, usarPoblacion, { provincia: prov, lugar: modo === 'provincia' ? prov : elegidos.size === 1 ? nombreLegible([...elegidos][0]) : null });
              }} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer">
              {tx(lang, 'Añadir al perfil', 'Engadir ao perfil')}
            </button>
            <button onClick={() => setResultado(null)} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
              {tx(lang, 'Descartar', 'Descartar')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
