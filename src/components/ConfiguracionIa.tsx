import React, { useEffect, useState } from 'react';
import { Key, Loader2, Server, ShieldCheck, X } from 'lucide-react';
import { probarConexion } from '../lib/ia/conectores';
import { ENDPOINTS_POR_DEFECTO, NOMBRE_PROVEEDOR, SERVIDORES_LOCALES, destinoDe, esLocal, leePdf, origenDe, type ConfigIa, type ProveedorIa } from '../lib/ia/tipos';
import { useIa } from '../lib/ia/useIa';
import { MARCA } from '../marca';
import { CampoClave, SelectorModelo, entrada, etiqueta, nota, tx, type Idioma } from './ia/Campos';
import { PESTANAS_EXTERNAS, PanelExterno } from './ia/PanelesExternos';

// Selector del proveedor de IA: los servicios externos que ofrezca esta versión y el modelo local.

export function ConfiguracionIa({ lang, onCerrar }: { lang: Idioma; onCerrar: () => void }) {
  const { config, recordar: recordarGuardado, guardar } = useIa();
  const inicial: string = !config ? (PESTANAS_EXTERNAS[0]?.id ?? 'local') : esLocal(config.proveedor) ? 'local' : config.proveedor;
  const [pestana, setPestana] = useState(inicial);
  const [externos, setExternos] = useState<Record<string, ConfigIa>>(() => Object.fromEntries(PESTANAS_EXTERNAS.map((p) => [p.id, config?.proveedor === p.id ? config : p.inicial])));
  const [local, setLocal] = useState<ConfigIa>(config && esLocal(config.proveedor) ? config : { proveedor: 'ollama', modelo: '', endpoint: ENDPOINTS_POR_DEFECTO.ollama });
  const [recordar, setRecordar] = useState(recordarGuardado);
  const [probando, setProbando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onCerrar]);

  const actual = pestana === 'local' ? local : externos[pestana];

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

  const pestanas: Array<[string, string, React.ElementType]> = [
    ...PESTANAS_EXTERNAS.map((p): [string, string, React.ElementType] => [p.id, p.texto, p.Icono]),
    ['local', 'Modelo local', Server],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 backdrop-blur-sm p-4 overflow-y-auto" onClick={onCerrar}>
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-[36rem] w-full overflow-hidden my-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Key className="w-[18px] h-[18px] text-marca" />
              {tx(lang, 'Proveedor de inteligencia artificial', 'Provedor de intelixencia artificial')}
            </h2>
            <button type="button" onClick={onCerrar} className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer" aria-label={tx(lang, 'Cerrar', 'Pechar')}>
              <X className="w-[18px] h-[18px]" />
            </button>
          </div>
          <p className="text-[13px] text-slate-600 leading-snug">
            {MARCA.ia.elegir[lang]}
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

        {/* Con una sola opción no hacen falta pestañas */}
        {pestanas.length > 1 && (
          <div className="flex border-b border-slate-200 bg-slate-50 overflow-x-auto">
            {pestanas.map(([id, texto, Icono]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setPestana(id);
                  setError(null);
                }}
                className={`flex-1 px-2 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer border-b-2 ${pestana === id ? 'bg-white text-marca border-marca' : 'text-slate-500 border-transparent'}`}
              >
                <Icono className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
                {texto}
                {config && id === inicial && <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 ml-1.5 mb-0.5" title={tx(lang, 'Conectado', 'Conectado')} />}
              </button>
            ))}
          </div>
        )}

        <div className="px-6 py-5 space-y-3.5 max-h-[62vh] overflow-y-auto">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <p className="text-[11px] text-emerald-900 leading-snug">
              {MARCA.ia.privacidad[lang]}
            </p>
          </div>

          {pestana !== 'local' && <PanelExterno ia={actual} onCambio={(c) => setExternos({ ...externos, [pestana]: c })} lang={lang} />}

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
