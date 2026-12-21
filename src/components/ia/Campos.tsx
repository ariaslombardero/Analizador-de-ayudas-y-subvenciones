// Piezas de los formularios de conexión con la IA.
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Key, RefreshCw } from 'lucide-react';
import { listarModelos, type ModeloIa } from '../../lib/ia/conectores';
import { MODELO_POR_DEFECTO, type ConfigIa } from '../../lib/ia/tipos';

export type Idioma = 'castellano' | 'gallego';
export const tx = (lang: Idioma, es: string, gl: string) => (lang === 'gallego' ? gl : es);

export const etiqueta = 'block text-xs font-bold text-slate-700 mb-1.5';
export const entrada = 'w-full px-3 py-2 text-[13px] rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-marca';

export function CampoClave({ valor, onCambio, placeholder }: { valor: string; onCambio: (v: string) => void; placeholder: string }) {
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
export function SelectorModelo({ ia, listo, lang, onElegir, permiteManual }: { ia: ConfigIa; listo: boolean; lang: Idioma; onElegir: (m: string) => void; permiteManual: boolean }) {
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
        <button type="button" onClick={() => setRecarga((n) => n + 1)} disabled={!listo || estado === 'cargando'} className="inline-flex items-center gap-1 text-[11px] font-semibold text-marca disabled:opacity-50 cursor-pointer">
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

export const enlace = (href: string, texto: string) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100">
    <span className="text-xs font-semibold text-slate-900">{texto}</span>
    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
  </a>
);

export const nota = (texto: string, tipo: 'gris' | 'ambar' = 'gris') => (
  <div className={`rounded-lg px-3 py-2 text-[11px] leading-snug ${tipo === 'ambar' ? 'bg-amber-50 border border-amber-200 text-amber-900' : 'bg-slate-50 border border-slate-200 text-slate-600'}`}>{texto}</div>
);
