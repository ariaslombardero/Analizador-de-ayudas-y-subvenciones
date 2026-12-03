// Menú «Descargar», igual que el de MencIA Licita: un botón y, para cada formato, para qué sirve.
import { ChevronDown, Download, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface OpcionDescarga {
  id: string;
  etiqueta: string;
  /** Para qué sirve, en una línea. */
  para: string;
  accion: () => Promise<void> | void;
}

/** Elegir antes de descargar entre la ficha con trazabilidad (marcas, documento y página) y la ficha limpia. */
export interface EleccionTrazabilidad {
  activa: boolean;
  onCambiar: (v: boolean) => void;
  lang: 'castellano' | 'gallego';
}

export function MenuDescargar({ opciones, etiqueta, onError, trazabilidad }: { opciones: OpcionDescarga[]; etiqueta: string; onError: (e: unknown) => void; trazabilidad?: EleccionTrazabilidad }) {
  const gl = trazabilidad?.lang === 'gallego';
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const caja = useRef<HTMLDivElement>(null);

  // Se cierra al pulsar fuera o con Escape
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => !caja.current?.contains(e.target as Node) && setAbierto(false);
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);

  return (
    <div ref={caja} className="relative">
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        aria-haspopup="menu"
        aria-expanded={abierto}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
      >
        {ocupado ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
        {etiqueta}
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
      {abierto && (
        <div role="menu" className="absolute right-0 mt-1 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1">
          {trazabilidad && (
            <div className="px-3 pt-2 pb-3 border-b border-slate-100">
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg" role="radiogroup" aria-label={gl ? 'Que ficha descargar' : 'Qué ficha descargar'}>
                {[
                  { v: true, texto: gl ? 'Con trazabilidade' : 'Con trazabilidad' },
                  { v: false, texto: gl ? 'Ficha limpa' : 'Ficha limpia' },
                ].map(({ v, texto }) => (
                  <button
                    key={texto}
                    type="button"
                    role="radio"
                    aria-checked={trazabilidad.activa === v}
                    onClick={() => trazabilidad.onCambiar(v)}
                    className={`px-2 py-1 rounded-md text-xs font-semibold cursor-pointer ${trazabilidad.activa === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                  >
                    {texto}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                {trazabilidad.activa
                  ? gl
                    ? 'Cada dato coa súa marca (✅ comprobado, ⚠️ revisar), o documento e a páxina, ligados ao orixinal. Para revisar ou para o expediente.'
                    : 'Cada dato con su marca (✅ comprobado, ⚠️ revisar), el documento y la página, enlazados al original. Para revisar o para el expediente.'
                  : gl
                    ? 'Só os datos, con documento e páxina pero sen marcas de comprobación. Para ler ou reenviar.'
                    : 'Solo los datos, con documento y página pero sin marcas de comprobación. Para leer o reenviar.'}
              </p>
            </div>
          )}
          {opciones.map((o) => (
            <button
              key={o.id}
              role="menuitem"
              type="button"
              disabled={!!ocupado}
              onClick={async () => {
                setAbierto(false);
                setOcupado(o.id);
                try {
                  await o.accion();
                } catch (e) {
                  onError(e);
                } finally {
                  setOcupado(null);
                }
              }}
              className="w-full text-left px-3 py-2 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <span className="block text-sm font-semibold text-slate-800">{o.etiqueta}</span>
              <span className="block text-xs text-slate-500">{o.para}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
