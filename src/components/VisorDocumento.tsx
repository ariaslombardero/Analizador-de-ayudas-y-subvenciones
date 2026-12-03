// Visor del documento: el PDF entero en una sola tira, como en un lector de PDF. Al abrir una cita salta a su
// página y resalta la frase; se puede seguir leyendo hacia arriba o hacia abajo con la rueda. Solo se dibujan las
// páginas cercanas a la vista (las demás guardan su hueco), así que abrir un documento de 50 páginas es tan rápido
// como abrir una. En Word o texto pegado se muestra el texto con la frase marcada.
import { ChevronLeft, ChevronRight, Crosshair, FileText, Loader2, X } from 'lucide-react';
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { pdfjs, type Documento } from '../lib/documentos';
import { ubicarCita } from '../lib/ficha';

type Idioma = 'castellano' | 'gallego';
const tx = (lang: Idioma, es: string, gl: string) => (lang === 'gallego' ? gl : es);

export interface ObjetivoVisor {
  /** Índice del documento (0, 1…). */
  doc: number;
  pagina: number | null;
  cita: string | null;
  /** Qué dato se está comprobando, para la cabecera. */
  etiqueta?: string;
  /** Índice del dato en la ficha de pantalla, para marcarlo mientras el visor muestre su cita. */
  dato?: number;
}

interface Props {
  fuentes: Documento[] | null;
  /** Nombres de los documentos del análisis, para explicar qué falta cuando no están en memoria. */
  nombres: string[];
  objetivo: ObjetivoVisor;
  lang: Idioma;
  onCerrar: () => void;
}

interface Marca {
  x: number;
  y: number;
  w: number;
  h: number;
}

const bytesDe = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const SEPARACION = 12; // px entre páginas
/** Cuánto antes de que una página entre en la vista se empieza a dibujar. */
const MARGEN_DIBUJO = '1200px 0px';

// ── Una página del PDF: se dibuja solo cuando está cerca de la vista ──
const PaginaPdf = memo(function PaginaPdf({
  pdf,
  numero,
  ancho,
  alto,
  escala,
  cerca,
  cita,
  onMarcada,
}: {
  pdf: any;
  numero: number;
  ancho: number;
  alto: number;
  escala: number;
  cerca: boolean;
  cita: string | null;
  onMarcada: (numero: number, primera: HTMLElement | null) => void;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  /** La página está dibujada y la frase, buscada: solo entonces se avisa al visor. */
  const [buscada, setBuscada] = useState(false);

  useEffect(() => {
    setBuscada(false);
    if (!cerca) {
      // Lejos de la vista: se libera el dibujo (el hueco se queda)
      setMarcas([]);
      return;
    }
    let cancelado = false;
    let tarea: any = null;
    (async () => {
      const p = await pdf.getPage(numero);
      if (cancelado) return;
      const vista = p.getViewport({ scale: escala });
      const c = lienzo.current;
      if (!c) return;
      const ppp = window.devicePixelRatio || 1;
      c.width = Math.floor(vista.width * ppp);
      c.height = Math.floor(vista.height * ppp);
      tarea = p.render({ canvasContext: c.getContext('2d')!, viewport: vista, transform: ppp !== 1 ? [ppp, 0, 0, ppp, 0, 0] : undefined, canvas: c } as any);
      await tarea.promise;
      if (cancelado) return;
      if (!cita) {
        setMarcas([]);
        setBuscada(true);
        return;
      }
      // Trozos de texto de la página con su posición; se marcan los que forman la cita
      const contenido = await p.getTextContent();
      if (cancelado) return;
      const items = (contenido.items as any[]).filter((it) => typeof it.str === 'string');
      let texto = '';
      const inicios: number[] = [];
      for (const it of items) {
        inicios.push(texto.length);
        texto += it.str + (it.hasEOL ? '\n' : '');
      }
      const rangos = ubicarCita(texto, cita);
      const nuevas: Marca[] = [];
      items.forEach((it, i) => {
        const ini = inicios[i];
        const fin = ini + it.str.length;
        if (!it.str.trim() || !rangos.some(([a, b]) => ini < b && fin > a)) return;
        const [, , , d, x, y] = it.transform;
        const h = it.height || Math.abs(d) || 10;
        const [x1, y1, x2, y2] = vista.convertToViewportRectangle([x, y - h * 0.2, x + it.width, y + h]);
        nuevas.push({ x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) });
      });
      setMarcas(nuevas);
      setBuscada(true);
    })().catch(() => {
      // Un render cancelado al hacer scroll rápido no es un error
    });
    return () => {
      cancelado = true;
      tarea?.cancel?.();
    };
  }, [pdf, numero, escala, cerca, cita]);

  // Avisa al visor cuando la página de la cita ya tiene sus marcas (para llevar la vista a la frase)
  useEffect(() => {
    if (cita && buscada) onMarcada(numero, caja.current?.querySelector<HTMLElement>('[data-marca]') ?? null);
  }, [buscada, cita, numero, onMarcada]);

  return (
    <div ref={caja} data-pagina={numero} className="relative mx-auto bg-white shadow" style={{ width: ancho, height: alto, marginBottom: SEPARACION }}>
      {cerca ? (
        <canvas ref={lienzo} className="block" style={{ width: ancho, height: alto }} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-slate-300 text-sm">{numero}</div>
      )}
      {marcas.map((m, i) => (
        <div key={i} data-marca className="absolute bg-yellow-300/45 mix-blend-multiply rounded-sm ring-1 ring-yellow-500/60 pointer-events-none" style={{ left: m.x - 1, top: m.y - 1, width: m.w + 2, height: m.h + 2 }} />
      ))}
    </div>
  );
});

export function VisorDocumento({ fuentes, nombres, objetivo, lang, onCerrar }: Props) {
  const [doc, setDoc] = useState(objetivo.doc);
  const [pdf, setPdf] = useState<any>(null);
  const [tamanos, setTamanos] = useState<Array<[number, number]>>([]);
  const [anchoCaja, setAnchoCaja] = useState(0);
  const [cercanas, setCercanas] = useState<Set<number>>(new Set());
  const [actual, setActual] = useState(1);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sinMarca, setSinMarca] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const pdfs = useRef(new Map<number, Promise<any>>());
  /** Página a la que hay que llevar la vista cuando esté marcada (tras pulsar una cita). */
  const salto = useRef<number | null>(null);

  // Cada vez que se pide otra cita, se va a su documento
  useEffect(() => {
    setDoc(objetivo.doc);
    salto.current = objetivo.pagina ?? 1;
  }, [objetivo]);

  const fuente = fuentes?.[doc] ?? null;
  const esPdf = fuente?.tipo === 'pdf' && !!fuente.base64;

  // Ancho disponible (cambia al redimensionar la ventana)
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => setAnchoCaja(el.clientWidth);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Abre el PDF y mide todas las páginas (medir es rápido; dibujar es lo caro y se hace después, por partes)
  useEffect(() => {
    if (!esPdf || !fuente) return;
    let cancelado = false;
    setCargando(true);
    setError(null);
    setPdf(null);
    setTamanos([]);
    (async () => {
      if (!pdfs.current.has(doc)) pdfs.current.set(doc, pdfjs().then((lib) => lib.getDocument({ data: bytesDe(fuente.base64!) }).promise));
      const p = await pdfs.current.get(doc)!;
      const medidas: Array<[number, number]> = [];
      for (let n = 1; n <= p.numPages; n++) {
        const v = (await p.getPage(n)).getViewport({ scale: 1 });
        medidas.push([v.width, v.height]);
      }
      if (cancelado) return;
      setPdf(p);
      setTamanos(medidas);
      if (salto.current == null) salto.current = 1;
    })()
      .catch((e) => !cancelado && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelado && setCargando(false));
    return () => {
      cancelado = true;
    };
  }, [fuente, esPdf, doc]);

  const anchoMax = Math.max(1, ...tamanos.map(([w]) => w));
  const escala = anchoCaja ? Math.max(0.3, (anchoCaja - 32) / anchoMax) : 1;
  const total = tamanos.length;

  // Qué páginas están cerca de la vista (se dibujan) y cuál se está leyendo (el indicador «Página N de M»)
  useEffect(() => {
    const raiz = caja.current;
    if (!raiz || !total) return;
    const paginas = Array.from(raiz.querySelectorAll<HTMLElement>('[data-pagina]'));
    const cerca = new IntersectionObserver(
      (entradas) =>
        setCercanas((prev) => {
          const s = new Set(prev);
          for (const e of entradas) {
            const n = Number((e.target as HTMLElement).dataset.pagina);
            if (e.isIntersecting) s.add(n);
            else s.delete(n);
          }
          return s;
        }),
      { root: raiz, rootMargin: MARGEN_DIBUJO }
    );
    const visibles = new Map<number, number>();
    const lectura = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) visibles.set(Number((e.target as HTMLElement).dataset.pagina), e.intersectionRatio);
        let mejor = 1;
        let ratio = -1;
        visibles.forEach((r, n) => {
          if (r > ratio) {
            ratio = r;
            mejor = n;
          }
        });
        if (ratio > 0) setActual(mejor);
      },
      { root: raiz, threshold: [0, 0.25, 0.5, 0.75, 1] }
    );
    paginas.forEach((p) => {
      cerca.observe(p);
      lectura.observe(p);
    });
    return () => {
      cerca.disconnect();
      lectura.disconnect();
    };
  }, [total, escala, pdf]);

  const irA = useCallback((n: number, suave = true) => {
    const el = caja.current?.querySelector<HTMLElement>(`[data-pagina="${n}"]`);
    if (el && caja.current) caja.current.scrollTo({ top: el.offsetTop - 12, behavior: suave ? 'smooth' : 'auto' });
  }, []);

  // Al pulsar una cita: primero a su página (sin animación, para que se dibuje enseguida)…
  useEffect(() => {
    if (!total || salto.current == null) return;
    const n = Math.min(Math.max(1, salto.current), total);
    setSinMarca(false);
    // La página de la cita y sus vecinas se dibujan ya, sin esperar a que el observador de scroll las detecte
    setCercanas((prev) => new Set([...prev, n - 1, n, n + 1].filter((x) => x >= 1 && x <= total)));
    setActual(n);
    setTimeout(() => irA(n, false), 0);
    // Si esa página ya estaba dibujada con la misma cita, no volverá a avisar: se centra la marca aquí
    const t = setTimeout(() => {
      if (salto.current !== n) return;
      const m = caja.current?.querySelector<HTMLElement>(`[data-pagina="${n}"] [data-marca]`);
      if (m) {
        salto.current = null;
        m.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [objetivo, total, escala, irA]);

  // …y cuando la página tiene sus marcas, a la frase
  const onMarcada = useCallback((numero: number, primera: HTMLElement | null) => {
    if (salto.current !== numero) return;
    salto.current = null;
    if (primera) primera.scrollIntoView({ block: 'center', behavior: 'smooth' });
    else setSinMarca(true);
  }, []);

  const paginaCita = doc === objetivo.doc ? objetivo.pagina : null;
  const textoPlano = !esPdf && fuente ? fuente.paginas.map((p) => p.texto).join('\n\n') : '';
  const rangosTexto = !esPdf && fuente ? ubicarCita(textoPlano, doc === objetivo.doc ? objetivo.cita : null) : [];

  // Texto: lleva la vista a la frase marcada
  useEffect(() => {
    if (esPdf) return;
    const t = setTimeout(() => caja.current?.querySelector('mark[data-marca]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
    return () => clearTimeout(t);
  }, [esPdf, objetivo, doc]);

  return (
    <aside className="fixed top-0 right-0 z-40 h-full w-full lg:w-[46vw] bg-slate-100 border-l border-slate-300 shadow-2xl flex flex-col" aria-label={tx(lang, 'Visor del documento', 'Visor do documento')}>
      <div className="bg-white border-b border-slate-200 px-4 py-3 space-y-2">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#da291c] shrink-0" />
          <span className="font-semibold text-sm text-slate-800 truncate flex-1">{fuente ? fuente.nombre : tx(lang, 'Documento', 'Documento')}</span>
          <button onClick={onCerrar} className="p-1.5 rounded-md hover:bg-slate-100 cursor-pointer" aria-label={tx(lang, 'Cerrar el visor', 'Pechar o visor')}>
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>
        {fuentes && fuentes.length > 1 && (
          <div className="flex gap-1 flex-wrap">
            {fuentes.map((f, i) => (
              <button
                key={f.nombre}
                onClick={() => {
                  salto.current = i === objetivo.doc ? objetivo.pagina ?? 1 : 1;
                  setDoc(i);
                }}
                title={f.nombre}
                className={`px-2 py-0.5 rounded text-xs font-semibold border cursor-pointer ${i === doc ? 'bg-[#da291c] text-white border-[#da291c]' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
              >
                doc. {i + 1}
              </button>
            ))}
          </div>
        )}
        {objetivo.cita && (
          <p className="text-xs text-slate-600 bg-yellow-50 border border-yellow-200 rounded px-2 py-1.5 line-clamp-3">
            {objetivo.etiqueta && <strong className="text-slate-800">{objetivo.etiqueta}: </strong>}«{objetivo.cita}»
          </p>
        )}
        {esPdf && total > 0 && (
          <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
            <button onClick={() => irA(Math.max(1, actual - 1))} disabled={actual <= 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 cursor-pointer" aria-label={tx(lang, 'Página anterior', 'Páxina anterior')}>
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="tabular-nums">
              {tx(lang, 'Página', 'Páxina')} {actual} {tx(lang, 'de', 'de')} {total}
            </span>
            <button onClick={() => irA(Math.min(total, actual + 1))} disabled={actual >= total} className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 cursor-pointer" aria-label={tx(lang, 'Página siguiente', 'Páxina seguinte')}>
              <ChevronRight className="w-4 h-4" />
            </button>
            {paginaCita != null && actual !== paginaCita && (
              <button
                onClick={() => {
                  salto.current = paginaCita;
                  irA(paginaCita, false);
                  // Si la página ya estaba dibujada, la marca está: se centra directamente
                  setTimeout(() => {
                    const m = caja.current?.querySelector<HTMLElement>(`[data-pagina="${paginaCita}"] [data-marca]`);
                    if (m) {
                      salto.current = null;
                      m.scrollIntoView({ block: 'center', behavior: 'smooth' });
                    }
                  }, 120);
                }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full border border-yellow-300 bg-yellow-50 text-yellow-800 hover:bg-yellow-100 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                {tx(lang, `Volver a la cita (pág. ${paginaCita})`, `Volver á cita (páx. ${paginaCita})`)}
              </button>
            )}
            {cargando && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />}
            {sinMarca && <span className="text-orange-700">{tx(lang, 'No se ha podido resaltar la frase en esta página.', 'Non se puido resaltar a frase nesta páxina.')}</span>}
          </div>
        )}
      </div>

      <div ref={caja} className="relative flex-1 overflow-auto p-4">
        {!fuente ? (
          <div className="text-sm text-slate-600 bg-white border border-slate-200 rounded-lg p-4 space-y-2">
            <p>
              {tx(
                lang,
                'El historial guarda la ficha, pero no los documentos. Para ver la página, vuelve a añadir el documento en «Convocatoria a analizar» (no hace falta analizar otra vez):',
                'O historial garda a ficha, pero non os documentos. Para ver a páxina, volve engadir o documento en «Convocatoria a analizar» (non fai falla analizar outra vez):'
              )}
            </p>
            <ul className="list-disc ml-5 text-slate-700">
              {nombres.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        ) : esPdf ? (
          pdf &&
          tamanos.map(([w, h], i) => (
            <PaginaPdf
              key={`${doc}-${i + 1}`}
              pdf={pdf}
              numero={i + 1}
              ancho={Math.floor(w * escala)}
              alto={Math.floor(h * escala)}
              escala={escala}
              cerca={cercanas.has(i + 1)}
              cita={paginaCita === i + 1 ? objetivo.cita : null}
              onMarcada={onMarcada}
            />
          ))
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg p-5 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
            {(() => {
              const partes: React.ReactNode[] = [];
              let desde = 0;
              rangosTexto.forEach(([a, b], i) => {
                partes.push(textoPlano.slice(desde, a));
                partes.push(
                  <mark key={i} data-marca className="bg-yellow-200 rounded px-0.5">
                    {textoPlano.slice(a, b)}
                  </mark>
                );
                desde = b;
              });
              partes.push(textoPlano.slice(desde));
              return partes;
            })()}
          </div>
        )}
        {error && <p className="mt-3 text-xs text-red-600">{error}</p>}
      </div>
    </aside>
  );
}
