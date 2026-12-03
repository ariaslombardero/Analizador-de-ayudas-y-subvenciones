// Perfil de la entidad, en tres bloques y en el orden en que se rellena: quiénes sois (decide si podéis pedir cada
// ayuda; los datos del INE rellenan la población), vuestro territorio (lo que no está en las estadísticas) y qué
// buscáis (prioridades, en qué soléis pedir fondos y capacidad de gestión). Se exporta e importa en un archivo.
import { BarChart3, Building2, Download, FilePlus2, Upload, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { lineasIndicadores } from '../lib/ine';
import { PanelIne } from './PanelIne';
import {
  AMBITOS,
  NOMBRE_AMBITO,
  NOMBRE_PERSONAL,
  NOMBRE_TIPO_ENTIDAD,
  PERFIL_VACIO,
  TIPOS_ENTIDAD,
  camposRellenos,
  competenciasLegales,
  exportarPerfil,
  validarPerfil,
  type PerfilEntidad,
  type PersonalSubvenciones,
  type TipoEntidad,
} from '../lib/perfil';
import { PROVINCIAS, ambitoDe, mismaProvincia, provinciaDe } from '../lib/provincias';

type Idioma = 'castellano' | 'gallego';
const tx = (lang: Idioma, es: string, gl: string) => (lang === 'gallego' ? gl : es);

const campo = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#da291c]/30 focus:border-[#da291c] bg-white placeholder:text-slate-400';
const etiqueta = 'block text-xs font-semibold text-slate-600 mb-1';

/** Cabecera de bloque: número, título, para qué sirve y una línea de explicación. */
function Bloque({ n, titulo, uso, usoColor, children, explicacion }: { n: number; titulo: string; uso: string; usoColor: string; explicacion?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#da291c] text-white text-xs font-bold flex items-center justify-center">{n}</span>
          <h3 className="font-bold text-slate-900 text-sm">{titulo}</h3>
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${usoColor}`}>{uso}</span>
        </div>
        {explicacion && <p className="text-xs text-slate-500 mt-1 ml-8">{explicacion}</p>}
      </div>
      <div className="space-y-3 sm:ml-8">{children}</div>
    </section>
  );
}

/** Campo de texto con «¿Qué pongo aquí?» desplegable y un ejemplo en gris. */
/** Alto máximo de una caja (unas 14 líneas); a partir de ahí aparece la barra de desplazamiento dentro de la caja. */
const ALTO_MAXIMO = 320;

function CampoTexto({ id, nombre, ayuda, ejemplo, valor, onChange, lang, filas = 2 }: { id: string; nombre: string; ayuda: string; ejemplo: string; valor: string; onChange: (v: string) => void; lang: Idioma; filas?: number }) {
  const [verAyuda, setVerAyuda] = useState(false);
  const caja = useRef<HTMLTextAreaElement>(null);
  // La caja crece y se encoge con el texto (también al pegar o importar un perfil), hasta el alto máximo
  useLayoutEffect(() => {
    const t = caja.current;
    if (!t) return;
    t.style.height = 'auto';
    const alto = t.scrollHeight + 2; // + el borde
    t.style.height = `${Math.min(alto, ALTO_MAXIMO)}px`;
    t.style.overflowY = alto > ALTO_MAXIMO ? 'auto' : 'hidden';
  }, [valor]);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label className={etiqueta} htmlFor={id}>{nombre}</label>
        <button type="button" onClick={() => setVerAyuda(!verAyuda)} aria-expanded={verAyuda} className="text-[11px] text-blue-700 hover:underline cursor-pointer shrink-0">
          {tx(lang, '¿Qué pongo aquí?', 'Que poño aquí?')}
        </button>
      </div>
      {verAyuda && <p className="text-xs text-slate-600 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 mb-1.5">{ayuda}</p>}
      <textarea ref={caja} id={id} rows={filas} className={`${campo} resize-none`} placeholder={ejemplo} value={valor} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function EditorPerfil({ perfil, lang, onGuardar, onCerrar }: { perfil: PerfilEntidad; lang: Idioma; onGuardar: (p: PerfilEntidad) => void; onCerrar: () => void }) {
  const [p, setP] = useState<PerfilEntidad>(perfil);
  const [aviso, setAviso] = useState<string | null>(null);
  const [verIne, setVerIne] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);
  const gl = lang === 'gallego' ? 1 : 0;

  const provincia = provinciaDe(p.ambito);
  const competencias = competenciasLegales(p.tipo, p.poblacion);
  const poblacionIne = p.indicadores?.poblacion && p.indicadores.poblacion.valor === p.poblacion ? p.indicadores.poblacion.anyo : null;
  const { rellenos, total } = camposRellenos(p);
  const cambiarPrioridad = (a: (typeof AMBITOS)[number]) => {
    // Un clic: alta; dos: baja; tres: sin marcar
    const sig = p.prioridades[a] === 'alta' ? 'baja' : p.prioridades[a] === 'baja' ? undefined : 'alta';
    const nuevas = { ...p.prioridades };
    if (sig) nuevas[a] = sig;
    else delete nuevas[a];
    setP({ ...p, prioridades: nuevas });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-center overflow-y-auto p-3 sm:p-6" onClick={onCerrar}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl h-fit" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={tx(lang, 'Perfil de la entidad', 'Perfil da entidade')}>
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-200">
          <Building2 className="w-5 h-5 text-[#da291c]" />
          <div className="flex-1">
            <h2 className="font-bold text-slate-900">{tx(lang, 'Perfil de la entidad', 'Perfil da entidade')}</h2>
            <p className="text-xs text-slate-500">
              {tx(
                lang,
                'Tres pasos. El primero es obligatorio y decide si podéis pedir cada ayuda; el segundo y el tercero son opcionales y sirven para valorar el encaje y proponer ideas mejores. Se aplica a los análisis nuevos.',
                'Tres pasos. O primeiro é obrigatorio e decide se podedes pedir cada axuda; o segundo e o terceiro son opcionais e serven para valorar o encaixe e propor ideas mellores. Aplícase ás análises novas.'
              )}
            </p>
          </div>
          <button onClick={onCerrar} className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer" aria-label={tx(lang, 'Cerrar', 'Pechar')}>
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* ── 1. Quiénes sois ── */}
          <Bloque
            n={1}
            titulo={tx(lang, 'Quiénes sois', 'Quen sodes')}
            uso={tx(lang, 'Decide si podéis pedir cada ayuda', 'Decide se podedes pedir cada axuda')}
            usoColor="bg-red-50 text-[#b8102a]"
            explicacion={tx(lang, 'Elige el tipo y la provincia; después, el botón del INE rellena la población (y el nombre, si está vacío).', 'Escolle o tipo e a provincia; despois, o botón do INE enche a poboación (e o nome, se está baleiro).')}
          >
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className={etiqueta} htmlFor="perfil-tipo">{tx(lang, 'Tipo de entidad', 'Tipo de entidade')}</label>
                <select id="perfil-tipo" className={campo} value={p.tipo} onChange={(e) => setP({ ...p, tipo: e.target.value as TipoEntidad })}>
                  {TIPOS_ENTIDAD.map((t) => (
                    <option key={t} value={t}>
                      {NOMBRE_TIPO_ENTIDAD[t][gl]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={etiqueta} htmlFor="perfil-ambito">{tx(lang, 'Provincia', 'Provincia')}</label>
                <select id="perfil-ambito" className={campo} value={provincia ?? (p.ambito ? '__otro' : '')} onChange={(e) => setP({ ...p, ambito: e.target.value ? ambitoDe(e.target.value) : '' })}>
                  <option value="">{tx(lang, 'Elige la provincia', 'Escolle a provincia')}</option>
                  {!provincia && p.ambito && <option value="__otro">{p.ambito}</option>}
                  {PROVINCIAS.map(([prov, ccaa]) => (
                    <option key={prov} value={prov}>
                      {prov} ({ccaa})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Datos oficiales del INE: se piden con el botón y solo pasan al perfil si se aceptan */}
            {verIne ? (
              <PanelIne
                lang={lang}
                tipo={p.tipo}
                ambito={p.ambito}
                poblacionActual={p.poblacion}
                hoy={new Date().toISOString().slice(0, 10)}
                onCerrar={() => setVerIne(false)}
                onAceptar={(indicadores, usarPoblacion, elegido) => {
                  const enLista = PROVINCIAS.find(([x]) => mismaProvincia(x, elegido.provincia))?.[0];
                  const nombre =
                    !p.nombre.trim() && elegido.lugar
                      ? p.tipo === 'diputacion'
                        ? tx(lang, `Diputación Provincial de ${elegido.lugar}`, `Deputación Provincial de ${elegido.lugar}`)
                        : p.tipo === 'ayuntamiento'
                          ? tx(lang, `Ayuntamiento de ${elegido.lugar}`, `Concello de ${elegido.lugar}`)
                          : p.nombre
                      : p.nombre;
                  setP({
                    ...p,
                    nombre,
                    indicadores,
                    ...(!p.ambito && enLista ? { ambito: ambitoDe(enLista) } : {}),
                    ...(usarPoblacion && indicadores.poblacion ? { poblacion: indicadores.poblacion.valor } : {}),
                  });
                  setVerIne(false);
                  setAviso(tx(lang, 'Datos del INE añadidos. Revisa el nombre y la población y pulsa «Guardar».', 'Datos do INE engadidos. Revisa o nome e a poboación e preme «Gardar».'));
                }}
              />
            ) : p.indicadores ? (
              <div className="border border-slate-200 rounded-xl p-3">
                <div className="flex items-start gap-2">
                  <BarChart3 className="w-4 h-4 text-blue-700 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-slate-700">
                      {tx(lang, 'Datos del INE', 'Datos do INE')} · {p.indicadores.territorio}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {tx(lang, 'Consultados el', 'Consultados o')} {p.indicadores.consultado.split('-').reverse().join('/')} ·{' '}
                      {tx(lang, 'si no coinciden con lo que escribas abajo, el modelo usa estos', 'se non coinciden co que escribas abaixo, o modelo usa estes')}
                    </p>
                    <ul className="text-xs text-slate-700 list-disc pl-4 mt-1 space-y-0.5">
                      {lineasIndicadores(p.indicadores).map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button onClick={() => setVerIne(true)} className="px-2 py-1 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer">
                      {tx(lang, 'Actualizar', 'Actualizar')}
                    </button>
                    <button onClick={() => setP({ ...p, indicadores: null })} className="px-2 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer">
                      {tx(lang, 'Quitar', 'Quitar')}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setVerIne(true)}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border border-blue-200 bg-blue-50 text-left text-xs text-blue-900 hover:bg-blue-100 cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>
                  <span className="font-semibold">{tx(lang, 'Traer los datos del INE', 'Traer os datos do INE')}</span>
                  {' · '}
                  {tx(lang, 'busca tu municipio o tu provincia: población, evolución, municipios por tamaño y envejecimiento, con su año', 'busca o teu concello ou a túa provincia: poboación, evolución, concellos por tamaño e avellentamento, co seu ano')}
                </span>
              </button>
            )}

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className={etiqueta} htmlFor="perfil-nombre">{tx(lang, 'Nombre', 'Nome')}</label>
                <input id="perfil-nombre" className={campo} value={p.nombre} placeholder={tx(lang, 'Ayuntamiento de…', 'Concello de…')} onChange={(e) => setP({ ...p, nombre: e.target.value })} />
              </div>
              <div>
                <label className={etiqueta} htmlFor="perfil-poblacion">
                  {tx(lang, 'Población (habitantes)', 'Poboación (habitantes)')}
                  {poblacionIne && <span className="ml-1.5 font-normal text-blue-700">· INE {poblacionIne}</span>}
                </label>
                <input
                  id="perfil-poblacion"
                  className={campo}
                  inputMode="numeric"
                  value={p.poblacion == null ? '' : p.poblacion.toLocaleString('es-ES')}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/\D/g, ''));
                    setP({ ...p, poblacion: n > 0 ? n : null });
                  }}
                />
              </div>
            </div>
          </Bloque>

          {/* ── 2. Vuestro territorio ── */}
          <Bloque
            n={2}
            titulo={tx(lang, 'Vuestro territorio', 'O voso territorio')}
            uso={tx(lang, 'Opcional · ayuda a valorar y proponer ideas', 'Opcional · axuda a valorar e propor ideas')}
            usoColor="bg-slate-100 text-slate-600"
            explicacion={tx(
              lang,
              'El INE ya aporta la población, su evolución, el tamaño de los municipios y el envejecimiento. Aquí va lo que no está en las estadísticas. Basta con unas líneas; lo que dejes en blanco no se envía.',
              'O INE xa achega a poboación, a súa evolución, o tamaño dos concellos e o avellentamento. Aquí vai o que non está nas estatísticas. Abondan unhas liñas; o que deixes en branco non se envía.'
            )}
          >
            <CampoTexto
              id="perfil-economia"
              lang={lang}
              nombre={tx(lang, 'Economía y empleo', 'Economía e emprego')}
              ayuda={tx(lang, 'De qué vive el territorio: sectores principales, tipo de empresas, empleo o paro. Sirve para valorar si una ayuda de empleo, turismo o industria encaja.', 'De que vive o territorio: sectores principais, tipo de empresas, emprego ou paro. Serve para valorar se unha axuda de emprego, turismo ou industria encaixa.')}
              ejemplo={tx(lang, 'Ej.: ganadería de leche y madera; casi todo microempresas; turismo rural en verano; paro alto en jóvenes.', 'Ex.: gandería de leite e madeira; case todo microempresas; turismo rural no verán; paro alto na mocidade.')}
              valor={p.economia}
              onChange={(v) => setP({ ...p, economia: v })}
            />
            <CampoTexto
              id="perfil-retos"
              lang={lang}
              nombre={tx(lang, 'Retos del territorio', 'Retos do territorio')}
              ayuda={tx(lang, 'Los problemas que queréis resolver y que una ayuda podría atacar: despoblación, dispersión, incendios, falta de cobertura, transporte, vivienda… Es lo que más pesa en la «relevancia territorial».', 'Os problemas que queredes resolver e que unha axuda podería atacar: despoboamento, dispersión, incendios, falta de cobertura, transporte, vivenda… É o que máis pesa na «relevancia territorial».')}
              ejemplo={tx(lang, 'Ej.: 120 núcleos muy dispersos; zonas sin cobertura móvil; riesgo alto de incendio; sin transporte público entre parroquias.', 'Ex.: 120 núcleos moi dispersos; zonas sen cobertura móbil; risco alto de incendio; sen transporte público entre parroquias.')}
              valor={p.retos}
              onChange={(v) => setP({ ...p, retos: v })}
            />
            <CampoTexto
              id="perfil-planes"
              lang={lang}
              nombre={tx(lang, 'Planes y proyectos en cartera', 'Plans e proxectos en carteira')}
              ayuda={tx(lang, 'Planes aprobados (estratégico, de acción por el clima, Agenda Urbana…) y proyectos que esperan financiación. Con esto las ideas de proyecto parten de lo que ya tenéis pensado.', 'Plans aprobados (estratéxico, de acción polo clima, Axenda Urbana…) e proxectos que agardan financiamento. Con isto as ideas de proxecto parten do que xa tedes pensado.')}
              ejemplo={tx(lang, 'Ej.: PACES aprobado en 2023; proyecto de saneamiento en tres parroquias pendiente de financiar; rehabilitar la antigua escuela como centro social.', 'Ex.: PACES aprobado en 2023; proxecto de saneamento en tres parroquias pendente de financiar; rehabilitar a antiga escola como centro social.')}
              valor={p.planes}
              onChange={(v) => setP({ ...p, planes: v })}
            />
          </Bloque>

          {/* ── 3. Qué buscáis ── */}
          <Bloque
            n={3}
            titulo={tx(lang, 'Qué buscáis', 'Que buscades')}
            uso={tx(lang, 'Opcional · ayuda a valorar y proponer ideas', 'Opcional · axuda a valorar e propor ideas')}
            usoColor="bg-slate-100 text-slate-600"
          >
            <div>
              <span className={etiqueta}>{tx(lang, 'Prioridades', 'Prioridades')}</span>
              <p className="text-[11px] text-slate-500 mb-1.5">
                {tx(lang, 'Pulsa un ámbito una vez para marcarlo como prioridad alta, dos para baja y tres para dejarlo sin marcar.', 'Preme un ámbito unha vez para marcalo como prioridade alta, dúas para baixa e tres para deixalo sen marcar.')}
              </p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={tx(lang, 'Prioridades por ámbito', 'Prioridades por ámbito')}>
                {AMBITOS.map((a) => {
                  const v = p.prioridades[a];
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => cambiarPrioridad(a)}
                      aria-label={`${NOMBRE_AMBITO[a][gl]}: ${v === 'alta' ? tx(lang, 'prioridad alta', 'prioridade alta') : v === 'baja' ? tx(lang, 'prioridad baja', 'prioridade baixa') : tx(lang, 'sin marcar', 'sen marcar')}`}
                      className={`px-2.5 py-1 rounded-full text-xs border cursor-pointer ${
                        v === 'alta' ? 'bg-emerald-600 border-emerald-600 text-white font-semibold' : v === 'baja' ? 'bg-slate-200 border-slate-300 text-slate-500 line-through' : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {v === 'alta' && '▲ '}
                      {v === 'baja' && '▼ '}
                      {NOMBRE_AMBITO[a][gl]}
                    </button>
                  );
                })}
              </div>
            </div>
            <CampoTexto
              id="perfil-prioridades"
              lang={lang}
              nombre={tx(lang, 'Detalle de las prioridades (opcional)', 'Detalle das prioridades (opcional)')}
              ayuda={tx(lang, 'Si quieres concretar un ámbito («dentro de servicios sociales, la atención a domicilio») o añadir uno que no está en la lista.', 'Se queres concretar un ámbito («dentro de servizos sociais, a atención no fogar») ou engadir un que non está na lista.')}
              ejemplo={tx(lang, 'Ej.: en movilidad, el transporte a demanda entre parroquias; baja: ciudad inteligente.', 'Ex.: en mobilidade, o transporte baixo demanda entre parroquias; baixa: cidade intelixente.')}
              valor={p.prioridades_otras}
              onChange={(v) => setP({ ...p, prioridades_otras: v })}
            />

            {competencias && (
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                <p className="font-semibold text-slate-700 mb-0.5">
                  {tx(lang, 'Competencias según la ley', 'Competencias segundo a lei')} · {NOMBRE_TIPO_ENTIDAD[p.tipo][gl]}
                  <span className="font-normal text-slate-500"> · {tx(lang, 'se envían solas, no hace falta escribirlas', 'envíanse soas, non fai falta escribilas')}</span>
                </p>
                <p>{competencias[gl]}</p>
              </div>
            )}
            <CampoTexto
              id="perfil-captacion"
              lang={lang}
              nombre={tx(lang, 'En qué soléis pedir fondos', 'En que soedes pedir fondos')}
              ayuda={tx(lang, 'Las líneas de ayudas que ya conocéis o pedís cada año, y las competencias delegadas o los servicios que prestáis además de los de la ley.', 'As liñas de axudas que xa coñecedes ou pedides cada ano, e as competencias delegadas ou os servizos que prestades ademais dos da lei.')}
              ejemplo={tx(lang, 'Ej.: planes provinciales de obras, caminos, eficiencia energética del alumbrado; gestionamos la escuela infantil por convenio.', 'Ex.: plans provinciais de obras, camiños, eficiencia enerxética da iluminación; xestionamos a escola infantil por convenio.')}
              valor={p.captacion}
              onChange={(v) => setP({ ...p, captacion: v })}
            />

            <div>
              <span className={etiqueta}>{tx(lang, 'Capacidad de gestión', 'Capacidade de xestión')}</span>
              <p className="text-[11px] text-slate-500 mb-1.5">
                {tx(lang, 'Sirve para valorar si la tramitación es asumible y para avisar en el resumen si la aportación de una ayuda supera lo que podéis poner.', 'Serve para valorar se a tramitación é asumible e para avisar no resumo se a achega dunha axuda supera o que podedes poñer.')}
              </p>
              <div className="grid sm:grid-cols-3 gap-3">
                <select aria-label={tx(lang, 'Personal para subvenciones', 'Persoal para subvencións')} className={campo} value={p.capacidad.personal} onChange={(e) => setP({ ...p, capacidad: { ...p.capacidad, personal: e.target.value as PersonalSubvenciones } })}>
                  <option value="">{tx(lang, 'Personal para subvenciones…', 'Persoal para subvencións…')}</option>
                  {(['propio', 'externo', 'ninguno'] as const).map((k) => (
                    <option key={k} value={k}>
                      {NOMBRE_PERSONAL[k][gl]}
                    </option>
                  ))}
                </select>
                <select aria-label={tx(lang, 'Experiencia con fondos europeos', 'Experiencia con fondos europeos')} className={campo} value={p.capacidad.fondos_ue} onChange={(e) => setP({ ...p, capacidad: { ...p.capacidad, fondos_ue: e.target.value as '' | 'si' | 'no' } })}>
                  <option value="">{tx(lang, 'Experiencia con fondos europeos…', 'Experiencia con fondos europeos…')}</option>
                  <option value="si">{tx(lang, 'Sí, hemos gestionado fondos europeos', 'Si, xestionamos fondos europeos')}</option>
                  <option value="no">{tx(lang, 'No, nunca', 'Non, nunca')}</option>
                </select>
                <input
                  aria-label={tx(lang, 'Cofinanciación que podéis aportar al año, en euros', 'Cofinanciamento que podedes achegar ao ano, en euros')}
                  className={campo}
                  inputMode="numeric"
                  placeholder={tx(lang, 'Podéis aportar al año (€)', 'Podedes achegar ao ano (€)')}
                  value={p.capacidad.cofinanciacion_anual == null ? '' : `${p.capacidad.cofinanciacion_anual.toLocaleString('es-ES')} €`}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/\D/g, ''));
                    setP({ ...p, capacidad: { ...p.capacidad, cofinanciacion_anual: n > 0 ? n : null } });
                  }}
                />
              </div>
            </div>
          </Bloque>

          <p className="text-xs text-slate-500">
            {tx(lang, `Pasos 2 y 3: ${rellenos} de ${total} apartados con datos. Con todo en blanco el análisis funciona igual; las ideas serán más genéricas.`, `Pasos 2 e 3: ${rellenos} de ${total} apartados con datos. Con todo en branco a análise funciona igual; as ideas serán máis xenéricas.`)}
          </p>
          {aviso && <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">{aviso}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2 px-5 py-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl">
          <button
            onClick={() => {
              const url = URL.createObjectURL(new Blob([exportarPerfil(p)], { type: 'application/json' }));
              const a = document.createElement('a');
              a.href = url;
              a.download = `perfil_${(p.nombre || 'entidad').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\W+/g, '_').toLowerCase().slice(0, 40)}.json`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1500);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {tx(lang, 'Exportar', 'Exportar')}
          </button>
          <button onClick={() => archivo.current?.click()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> {tx(lang, 'Importar', 'Importar')}
          </button>
          <input
            ref={archivo}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                setP(validarPerfil(JSON.parse(await f.text())));
                setAviso(tx(lang, 'Perfil importado: revísalo y pulsa «Guardar».', 'Perfil importado: revísao e preme «Gardar».'));
              } catch (err) {
                setAviso(err instanceof Error ? err.message : String(err));
              }
            }}
          />
          <button
            onClick={() => {
              setP(PERFIL_VACIO);
              setAviso(tx(lang, 'Perfil en blanco. Empieza por el tipo de entidad y la provincia.', 'Perfil en branco. Comeza polo tipo de entidade e a provincia.'));
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" /> {tx(lang, 'En blanco', 'En branco')}
          </button>
          <div className="flex-1" />
          <button onClick={onCerrar} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">
            {tx(lang, 'Cancelar', 'Cancelar')}
          </button>
          <button
            onClick={() => {
              if (!p.nombre.trim()) {
                setAviso(tx(lang, 'Escribe el nombre de la entidad (o tráelo con el botón del INE).', 'Escribe o nome da entidade (ou tráeo co botón do INE).'));
                return;
              }
              onGuardar({ ...p, nombre: p.nombre.trim() });
            }}
            className="px-4 py-2 text-sm font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            {tx(lang, 'Guardar', 'Gardar')}
          </button>
        </div>
      </div>
    </div>
  );
}
