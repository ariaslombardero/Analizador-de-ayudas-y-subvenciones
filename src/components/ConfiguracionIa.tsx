import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Globe2, Key, Loader2, Plug, RefreshCw, Server, ShieldCheck, Sparkles, X } from 'lucide-react';
import { listarModelos, probarConexion, type ModeloIa } from '../lib/ia/conectores';
import { ENDPOINTS_POR_DEFECTO, MODELO_POR_DEFECTO, NOMBRE_PROVEEDOR, SERVICIOS_COMPATIBLES, SERVIDORES_LOCALES, destinoDe, leePdf, origenDe, type ConfigIa, type ProveedorIa } from '../lib/ia/tipos';
import { useIa } from '../lib/ia/useIa';

// Selector del proveedor de IA (adaptado de Contrat@). Orden: Gemini, Claude, compatibles con OpenAI y modelo local.

type Idioma = 'castellano' | 'gallego';
type Pestana = 'gemini' | 'anthropic' | 'compatible' | 'local';
const tx = (lang: Idioma, es: string, gl: string) => (lang === 'gallego' ? gl : es);

const etiqueta = 'block text-xs font-bold text-slate-700 mb-1.5';
const entrada = 'w-full px-3 py-2 text-[13px] rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#da291c]';

function CampoClave({ valor, onCambio, placeholder }: { valor: string; onCambio: (v: string) => void; placeholder: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input type={visible ? 'text' : 'password'} value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={placeholder} autoComplete="off" className={`${entrada} pr-10`} />
      <button type="button" onClick={() => setVisible(!visible)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer" aria-label="Mostrar u ocultar la clave">
        <Key className="w-4 h-4" />
      </button>
    </div>
  );
}

/** Lista de modelos pedida al proveedor con la configuración actual; permite escribir el identificador a mano. */
function SelectorModelo({ ia, listo, lang, onElegir, permiteManual }: { ia: ConfigIa; listo: boolean; lang: Idioma; onElegir: (m: string) => void; permiteManual: boolean }) {
  const [modelos, setModelos] = useState<ModeloIa[]>([]);
  const [estado, setEstado] = useState<'esperando' | 'cargando' | 'cargada' | 'vacia'>('esperando');
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [recarga, setRecarga] = useState(0);
  const clave = `${ia.proveedor}|${ia.endpoint ?? ''}|${ia.clave ?? ''}`;

  useEffect(() => {
    if (!listo) {
      setEstado('esperando');
      setModelos([]);
      return;
    }
    let vigente = true;
    setEstado('cargando');
    setError(null);
    const t = setTimeout(async () => {
      try {
        const lista = await listarModelos(ia);
        if (!vigente) return;
        setModelos(lista);
        setEstado(lista.length ? 'cargada' : 'vacia');
        if (lista.length && !manual && !lista.some((m) => m.id === ia.modelo)) onElegir(lista.find((m) => m.id === MODELO_POR_DEFECTO[ia.proveedor])?.id ?? lista[0].id);
      } catch (e: any) {
        if (!vigente) return;
        setModelos([]);
        setEstado('vacia');
        setError(e.message);
      }
    }, 500);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, listo, recarga]);

  const modoManual = permiteManual && (manual || estado === 'vacia');
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-700">{tx(lang, 'Modelo', 'Modelo')}</label>
        <button type="button" onClick={() => setRecarga((n) => n + 1)} disabled={!listo || estado === 'cargando'} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#da291c] disabled:opacity-50 cursor-pointer">
          <RefreshCw className={`w-3 h-3 ${estado === 'cargando' ? 'animate-spin' : ''}`} />
          {tx(lang, 'Actualizar lista', 'Actualizar lista')}
        </button>
      </div>
      {estado === 'cargada' && (
        <div className="flex items-center gap-1 text-[11px] text-emerald-700">
          <CheckCircle2 className="w-3 h-3" />
          {modelos.length === 1 ? tx(lang, '1 modelo disponible', '1 modelo dispoñible') : `${modelos.length} ${tx(lang, 'modelos disponibles', 'modelos dispoñibles')}`}
        </div>
      )}
      {error && (
        <div className="flex items-start gap-1.5 text-[11px] text-amber-700">
          <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {modoManual ? (
        <div className="flex gap-2">
          <input value={ia.modelo} onChange={(e) => onElegir(e.target.value)} className={`${entrada} font-mono`} placeholder={tx(lang, 'Identificador del modelo', 'Identificador do modelo')} />
          {estado === 'cargada' && (
            <button type="button" onClick={() => setManual(false)} className="px-2.5 text-xs font-semibold rounded-lg border border-slate-200 cursor-pointer">
              {tx(lang, 'Ver lista', 'Ver lista')}
            </button>
          )}
        </div>
      ) : (
        <select
          value={estado === 'cargada' ? ia.modelo : ''}
          onChange={(e) => (e.target.value === '__manual__' ? setManual(true) : onElegir(e.target.value))}
          disabled={estado !== 'cargada'}
          className={`${entrada} disabled:bg-slate-50 disabled:text-slate-400`}
        >
          {estado !== 'cargada' && (
            <option value="">{estado === 'cargando' ? tx(lang, 'Cargando modelos…', 'Cargando modelos…') : tx(lang, 'Introduce la clave o la URL para ver los modelos', 'Introduce a chave ou a URL para ver os modelos')}</option>
          )}
          {modelos.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nombre}
            </option>
          ))}
          {estado === 'cargada' && permiteManual && <option value="__manual__">{tx(lang, 'Otro / escribir manualmente', 'Outro / escribir manualmente')}</option>}
        </select>
      )}
    </div>
  );
}

export function ConfiguracionIa({ lang, onCerrar }: { lang: Idioma; onCerrar: () => void }) {
  const { config, recordar: recordarGuardado, guardar } = useIa();
  const inicial: Pestana = !config ? 'gemini' : config.proveedor === 'anthropic' || config.proveedor === 'gemini' || config.proveedor === 'compatible' ? config.proveedor : 'local';
  const [pestana, setPestana] = useState<Pestana>(inicial);
  const [gemini, setGemini] = useState<ConfigIa>(config?.proveedor === 'gemini' ? config : { proveedor: 'gemini', modelo: MODELO_POR_DEFECTO.gemini!, clave: '' });
  const [anthropic, setAnthropic] = useState<ConfigIa>(config?.proveedor === 'anthropic' ? config : { proveedor: 'anthropic', modelo: MODELO_POR_DEFECTO.anthropic!, clave: '' });
  const [compatible, setCompatible] = useState<ConfigIa>(config?.proveedor === 'compatible' ? config : { proveedor: 'compatible', modelo: '', clave: '', endpoint: ENDPOINTS_POR_DEFECTO.compatible });
  const [local, setLocal] = useState<ConfigIa>(config && ['ollama', 'llamacpp', 'vllm'].includes(config.proveedor) ? config : { proveedor: 'ollama', modelo: '', endpoint: ENDPOINTS_POR_DEFECTO.ollama });
  const [recordar, setRecordar] = useState(recordarGuardado);
  const [probando, setProbando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onCerrar]);

  const actual = { gemini, anthropic, compatible, local }[pestana];
  const servicio = useMemo(
    () => SERVICIOS_COMPATIBLES.find((s) => s.endpoint && origenDe(s.endpoint) === origenDe(compatible.endpoint || '')) ?? SERVICIOS_COMPATIBLES[SERVICIOS_COMPATIBLES.length - 1],
    [compatible.endpoint]
  );

  const guardarConfig = async () => {
    setError(null);
    if (!actual.modelo.trim()) return setError(tx(lang, 'Indica el modelo.', 'Indica o modelo.'));
    setProbando(true);
    try {
      const limpio: ConfigIa = { ...actual, modelo: actual.modelo.trim(), clave: actual.clave?.trim() || undefined, endpoint: actual.endpoint?.trim() || undefined };
      await probarConexion(limpio);
      guardar(limpio, recordar);
      onCerrar();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setProbando(false);
    }
  };

  const enlace = (href: string, texto: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100">
      <span className="text-xs font-semibold text-slate-900">{texto}</span>
      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
    </a>
  );
  const nota = (texto: string, tipo: 'gris' | 'ambar' = 'gris') => (
    <div className={`rounded-lg px-3 py-2 text-[11px] leading-snug ${tipo === 'ambar' ? 'bg-amber-50 border border-amber-200 text-amber-900' : 'bg-slate-50 border border-slate-200 text-slate-600'}`}>{texto}</div>
  );

  const pestanas: Array<[Pestana, string, React.ElementType]> = [
    ['gemini', 'Google Gemini', Globe2],
    ['anthropic', 'Claude (Anthropic)', Sparkles],
    ['compatible', tx(lang, 'Compatible con OpenAI', 'Compatible con OpenAI'), Plug],
    ['local', tx(lang, 'Modelo local', 'Modelo local'), Server],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 backdrop-blur-sm p-4 overflow-y-auto" onClick={onCerrar}>
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-[36rem] w-full overflow-hidden my-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Key className="w-[18px] h-[18px] text-[#da291c]" />
              {tx(lang, 'Proveedor de inteligencia artificial', 'Provedor de intelixencia artificial')}
            </h2>
            <button type="button" onClick={onCerrar} className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer" aria-label={tx(lang, 'Cerrar', 'Pechar')}>
              <X className="w-[18px] h-[18px]" />
            </button>
          </div>
          <p className="text-[13px] text-slate-600 leading-snug">
            {tx(
              lang,
              'Elige el modelo que leerá las convocatorias. Gemini y Claude leen el PDF directamente (tablas incluidas); los demás reciben el texto extraído.',
              'Elixe o modelo que lerá as convocatorias. Gemini e Claude len o PDF directamente (táboas incluídas); os demais reciben o texto extraído.'
            )}
          </p>
        </div>

        {/* La conexión en uso: es el único sitio donde se ven el proveedor y el modelo (la cabecera solo enseña la llave) */}
        {config && (
          <div className="px-6 py-3 border-b border-emerald-100 bg-emerald-50 flex items-start gap-2.5">
            <span className="w-2 h-2 rounded-full bg-green-500 mt-1.5 shrink-0" />
            <div className="min-w-0 text-[12px] leading-snug">
              <p className="font-bold text-emerald-900">
                {tx(lang, 'En uso', 'En uso')}: {NOMBRE_PROVEEDOR[config.proveedor]} · <span className="font-mono font-semibold break-all">{config.modelo}</span>
              </p>
              <p className="text-emerald-800">
                {tx(lang, 'Los documentos se envían a', 'Os documentos envíanse a')} {destinoDe(config)} {leePdf(config.proveedor) ? tx(lang, 'como PDF', 'como PDF') : tx(lang, 'como texto extraído', 'como texto extraído')} ·{' '}
                {recordarGuardado ? tx(lang, 'clave recordada en este navegador', 'chave lembrada neste navegador') : tx(lang, 'clave solo para esta sesión', 'chave só para esta sesión')}
              </p>
            </div>
          </div>
        )}

        <div className="flex border-b border-slate-200 bg-slate-50 overflow-x-auto">
          {pestanas.map(([id, texto, Icono]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setPestana(id);
                setError(null);
              }}
              className={`flex-1 px-2 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer border-b-2 ${pestana === id ? 'bg-white text-[#da291c] border-[#da291c]' : 'text-slate-500 border-transparent'}`}
            >
              <Icono className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
              {texto}
              {config && id === inicial && <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 ml-1.5 mb-0.5" title={tx(lang, 'Conectado', 'Conectado')} />}
            </button>
          ))}
        </div>

        <div className="px-6 py-5 space-y-3.5 max-h-[62vh] overflow-y-auto">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <p className="text-[11px] text-emerald-900 leading-snug">
              {tx(
                lang,
                'La clave se guarda solo en este navegador (durante la sesión, salvo que marques «Recordar») y se envía únicamente al proveedor elegido. Esta aplicación no tiene servidor propio.',
                'A chave gárdase só neste navegador (durante a sesión, agás que marques «Lembrar») e envíase unicamente ao provedor elixido. Esta aplicación non ten servidor propio.'
              )}
            </p>
          </div>

          {pestana === 'gemini' && (
            <>
              <div>
                <label className={etiqueta}>{tx(lang, 'Clave API (API Key) de Google AI Studio', 'Chave API (API Key) de Google AI Studio')}</label>
                <CampoClave valor={gemini.clave || ''} onCambio={(v) => setGemini({ ...gemini, clave: v })} placeholder="AIzaSy..." />
              </div>
              {nota(
                tx(
                  lang,
                  'En el nivel gratuito de la API de Gemini, Google puede usar tus peticiones para mejorar sus productos y someterlas a revisión humana. No subas documentos con datos personales ni información reservada.',
                  'No nivel gratuíto da API de Gemini, Google pode usar as túas peticións para mellorar os seus produtos e sometelas a revisión humana. Non subas documentos con datos persoais nin información reservada.'
                ),
                'ambar'
              )}
              <SelectorModelo ia={gemini} listo={(gemini.clave?.trim().length ?? 0) >= 30} lang={lang} onElegir={(m) => setGemini({ ...gemini, modelo: m })} permiteManual={true} />
              {enlace('https://aistudio.google.com/app/apikey', tx(lang, 'Obtener clave en Google AI Studio', 'Obter chave en Google AI Studio'))}
            </>
          )}

          {pestana === 'anthropic' && (
            <>
              <div>
                <label className={etiqueta}>{tx(lang, 'Clave API (API Key) de Anthropic', 'Chave API (API Key) de Anthropic')}</label>
                <CampoClave valor={anthropic.clave || ''} onCambio={(v) => setAnthropic({ ...anthropic, clave: v })} placeholder="sk-ant-..." />
              </div>
              <SelectorModelo ia={anthropic} listo={(anthropic.clave?.trim().length ?? 0) > 20} lang={lang} onElegir={(m) => setAnthropic({ ...anthropic, modelo: m })} permiteManual={true} />
              {nota(
                tx(
                  lang,
                  'Los documentos se procesan en los servidores de Anthropic. Claude Opus es el más preciso; Sonnet y Haiku son más rápidos y baratos.',
                  'Os documentos procésanse nos servidores de Anthropic. Claude Opus é o máis preciso; Sonnet e Haiku son máis rápidos e baratos.'
                )
              )}
              {enlace('https://console.anthropic.com/settings/keys', tx(lang, 'Obtener clave en la consola de Anthropic', 'Obter chave na consola de Anthropic'))}
            </>
          )}

          {pestana === 'compatible' && (
            <>
              <div>
                <label className={etiqueta}>{tx(lang, 'Servicio', 'Servizo')}</label>
                <select
                  value={servicio.id}
                  onChange={(e) => {
                    const s = SERVICIOS_COMPATIBLES.find((x) => x.id === e.target.value)!;
                    setCompatible({ ...compatible, endpoint: s.endpoint, clave: '', modelo: '' });
                  }}
                  className={entrada}
                >
                  {SERVICIOS_COMPATIBLES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={etiqueta}>{tx(lang, 'URL del servicio', 'URL do servizo')}</label>
                <input
                  value={compatible.endpoint || ''}
                  onChange={(e) => {
                    const cambiaOrigen = origenDe(e.target.value) !== origenDe(compatible.endpoint || '');
                    setCompatible({ ...compatible, endpoint: e.target.value, ...(cambiaOrigen ? { clave: '' } : {}) });
                  }}
                  className={`${entrada} font-mono`}
                  placeholder="https://…/v1"
                />
              </div>
              <div>
                <label className={etiqueta}>
                  {tx(lang, 'Clave API (API Key)', 'Chave API (API Key)')}{' '}
                  {origenDe(compatible.endpoint || '') && (
                    <span className="font-normal text-slate-500">
                      ({tx(lang, 'solo se envía a', 'só se envía a')} {origenDe(compatible.endpoint || '')})
                    </span>
                  )}
                </label>
                <CampoClave valor={compatible.clave || ''} onCambio={(v) => setCompatible({ ...compatible, clave: v })} placeholder="sk-..." />
              </div>
              <SelectorModelo
                ia={compatible}
                listo={Boolean(origenDe(compatible.endpoint || '')) && Boolean(compatible.clave?.trim())}
                lang={lang}
                onElegir={(m) => setCompatible({ ...compatible, modelo: m })}
                permiteManual={true}
              />
              {nota(
                tx(
                  lang,
                  'Estos servicios reciben el texto extraído del documento, no el PDF. Algunos no admiten peticiones desde el navegador; si falla la conexión, prueba otro.',
                  'Estes servizos reciben o texto extraído do documento, non o PDF. Algúns non admiten peticións desde o navegador; se falla a conexión, proba outro.'
                )
              )}
              {servicio.claves && enlace(servicio.claves, `${tx(lang, 'Obtener clave en', 'Obter chave en')} ${servicio.nombre}`)}
            </>
          )}

          {pestana === 'local' && (
            <>
              <div>
                <label className={etiqueta}>{tx(lang, 'Tipo de servidor', 'Tipo de servidor')}</label>
                <select
                  value={local.proveedor}
                  onChange={(e) => {
                    const p = e.target.value as ProveedorIa;
                    setLocal({ proveedor: p, modelo: '', endpoint: ENDPOINTS_POR_DEFECTO[p] });
                  }}
                  className={entrada}
                >
                  {SERVIDORES_LOCALES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={etiqueta}>{tx(lang, 'URL del servidor', 'URL do servidor')}</label>
                <input value={local.endpoint || ''} onChange={(e) => setLocal({ ...local, endpoint: e.target.value })} className={`${entrada} font-mono`} placeholder={ENDPOINTS_POR_DEFECTO.ollama} />
              </div>
              <SelectorModelo ia={local} listo={Boolean(origenDe(local.endpoint || ''))} lang={lang} onElegir={(m) => setLocal({ ...local, modelo: m })} permiteManual={true} />
              <div>
                <label className={etiqueta}>{tx(lang, 'Clave API (opcional, si el servidor la pide)', 'Chave API (opcional, se o servidor a pide)')}</label>
                <CampoClave valor={local.clave || ''} onCambio={(v) => setLocal({ ...local, clave: v })} placeholder={tx(lang, 'Opcional', 'Opcional')} />
              </div>
              {nota(
                tx(
                  lang,
                  'El modelo se ejecuta en tu equipo o en un servidor de tu organización: los documentos no salen a internet. Recibe el texto extraído del PDF. Para convocatorias largas conviene un modelo de al menos 14.000 millones de parámetros y mucho contexto. Ollama debe admitir peticiones del navegador (OLLAMA_ORIGINS).',
                  'O modelo execútase no teu equipo ou nun servidor da túa organización: os documentos non saen a internet. Recibe o texto extraído do PDF. Para convocatorias longas convén un modelo de polo menos 14.000 millóns de parámetros e moito contexto. Ollama debe admitir peticións do navegador (OLLAMA_ORIGINS).'
                )
              )}
            </>
          )}

          <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} className="mt-0.5" />
            <span>{tx(lang, 'Recordar la configuración en este equipo. Si no lo marcas, se borra al cerrar la pestaña.', 'Lembrar a configuración neste equipo. Se non o marcas, bórrase ao pechar a lapela.')}</span>
          </label>
          {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-col gap-2">
          <button
            type="button"
            onClick={guardarConfig}
            disabled={probando || !actual.modelo.trim()}
            className="w-full py-2.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            {probando && <Loader2 className="w-4 h-4 animate-spin" />}
            {probando ? tx(lang, 'Comprobando la conexión…', 'Comprobando a conexión…') : tx(lang, 'Probar y guardar', 'Probar e gardar')}
          </button>
          {config && (
            <button
              type="button"
              onClick={() => {
                guardar(null, false);
                onCerrar();
              }}
              className="w-full text-slate-500 hover:text-slate-800 text-xs font-medium cursor-pointer py-1"
            >
              {tx(lang, 'Borrar la configuración y la clave', 'Borrar a configuración e a chave')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
