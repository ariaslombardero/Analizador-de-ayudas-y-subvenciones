import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  FileText, Upload, Send, CheckCircle2, AlertCircle, Loader2,
  Copy, RefreshCw, History, Trash2, HardDrive,
  X, BookOpen, ChevronLeft, ChevronRight, Key, HelpCircle, FolderOpen, FileSearch, Building2,
} from 'lucide-react';
import { cn } from './lib/utils';
import { ConfiguracionIa } from './components/ConfiguracionIa';
import { useIa } from './lib/ia/useIa';
import { NOMBRE_PROVEEDOR, destinoDe, leePdf } from './lib/ia/tipos';
import { resumenDecision } from './lib/resumen';
import { actualizarGuardado, analizar, nombreCorto, proponerIdeas, traducir, type Analisis } from './lib/analisis';
import { leerDocumento, MAX_BYTES_TOTAL, MAX_DOCUMENTOS, type Documento } from './lib/documentos';
import { COLOR_RECOMENDACION, ETIQUETA_RECOMENDACION, fichaJson, fichaMarkdown, fichaPantalla, recuentoDe, trazabilidadDe, type Recomendacion, type Trazabilidad } from './lib/ficha';
import { VisorDocumento, type ObjetivoVisor } from './components/VisorDocumento';
import { TarjetaBdns, yaEsta } from './components/TarjetaBdns';
import { MenuDescargar, type OpcionDescarga } from './components/MenuDescargar';
import { guardarDocumentos, leerDocumentos, ocupacionDocumentos, podarDocumentos } from './lib/almacen';
import { ESTADOS, NOMBRE_ESTADO, actualizarEntrada, claveDe, leerEntrada, registrarAnalisis, type EntradaRegistro, type EstadoRegistro } from './lib/registro';
import { RegistroPanel } from './components/RegistroPanel';
import { EditorPerfil } from './components/EditorPerfil';
import { guardarPerfil, leerPerfil, type PerfilEntidad } from './lib/perfil';
import { cargarBdns, descargarOficial, documentosOficiales, fichaPdfBdns, oficialesPropuestos, urlPublicaPorNombre, type FichaBdns } from './lib/bdns';
import { hoyIso } from './lib/ficha';
import { exportToDocx } from './lib/docxExporter';
import { FichaEnConstruccion } from './components/FichaEnConstruccion';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { marked } from 'marked';

type AnalysisState = 'idle' | 'analyzing' | 'done' | 'error';
type Language = 'castellano' | 'gallego';

interface HistoryItem {
  id: number;
  date: string;
  title: string;
  score: number | null;
  language: Language;
  /** Análisis de la versión 2 (ficha estructurada). */
  analisis?: Analisis;
  /** Texto de la versión anterior (Markdown libre); se muestra tal cual. */
  analysis?: string;
  /** Los documentos están guardados en el almacén del navegador (visor y PDF con documentos sin volver a subirlos). */
  conDocumentos?: boolean;
}

const CLAVE_HISTORIAL = 'convocatorias_history';
const CLAVE_IDEAS_AUTO = 'analizador.ideasAuto';
const LIMITE_ALMACEN = 5 * 1024 * 1024;

// ── Indicador de la puntuación ────────────────────────────────────────────────

const ScoreGauge = ({ score, rec, lang }: { score: number; rec: Recomendacion; lang: Language }) => {
  const radius = 54;
  const circumference = Math.PI * radius;
  const pct = Math.max(0, Math.min(10, score)) / 10;
  const offset = circumference * (1 - pct);
  const color = COLOR_RECOMENDACION[rec];
  const label = ETIQUETA_RECOMENDACION[rec][lang === 'gallego' ? 1 : 0];

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width="140" height="80" viewBox="0 0 140 80" role="img" aria-label={`${score.toFixed(1)} / 10`}>
        <path d="M 14 74 A 54 54 0 0 1 126 74" fill="none" stroke="#e2e8f0" strokeWidth="12" strokeLinecap="round" />
        <path
          d="M 14 74 A 54 54 0 0 1 126 74"
          fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(0.25, 0.46, 0.45, 0.94)' }}
        />
        <text x="70" y="60" textAnchor="middle" fontSize="26" fontWeight="700" fill={color} fontFamily="'Playfair Display', serif">
          {score.toFixed(1)}
        </text>
        <text x="70" y="74" textAnchor="middle" fontSize="9" fill="#64748b" fontFamily="Inter, sans-serif">/ 10</text>
      </svg>
      <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ background: color + '18', color, border: `1px solid ${color}40` }}>
        {label}
      </span>
    </div>
  );
};

// ── Botón copiar ──────────────────────────────────────────────────────────────

const CopyButton = ({ text, label, copiedLabel }: { text: string; label: string; copiedLabel: string }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      const html = await marked.parse(text);
      const clipboardItem = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([clipboardItem]);
    } catch {
      // Navegadores sin ClipboardItem: solo texto
      await navigator.clipboard.writeText(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
      style={{
        background: copied ? '#16a34a18' : '#da291c12',
        color: copied ? '#16a34a' : '#da291c',
        border: `1px solid ${copied ? '#16a34a40' : '#da291c30'}`,
      }}
    >
      {copied ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? copiedLabel : label}
    </button>
  );
};

const descargar = (contenido: string, nombre: string, tipo: string) => {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const nombreFichero = (titulo: string) =>
  titulo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60)
    .toLowerCase() || 'ficha_convocatoria';

// ── Markdown ──────────────────────────────────────────────────────────────────

const PLUGINS_MD = [remarkGfm];

/**
 * La ficha en pantalla. Los componentes se crean una sola vez: si se recrearan en cada redibujado, React
 * reharía todos los elementos de la ficha y se perdería la marca del dato actual (por ejemplo, al abrir el visor).
 */
const SimpleMarkdown = memo(
  function SimpleMarkdown({ content, onVer }: { content: string; onVer?: (dato: number) => void }) {
    const verRef = useRef(onVer);
    verRef.current = onVer;
    const componentes = useMemo(() => COMPONENTES_MD((n) => verRef.current?.(n)), []);
    return (
      <div className="output-prose prose prose-slate max-w-none text-sm leading-relaxed">
        <ReactMarkdown remarkPlugins={PLUGINS_MD} components={componentes}>
          {content}
        </ReactMarkdown>
      </div>
    );
  },
  (a, b) => a.content === b.content
);

function COMPONENTES_MD(onVer: (dato: number) => void): Components {
  return {
          // Enlaces internos de la ficha: «#dato/N» es el ancla de un dato y «#ver/N» abre su página en el visor
          a: ({ node, href, children, ...props }) => {
            if (href?.startsWith('#dato/')) return <span id={`dato-${href.slice(6)}`} className="dato-marca scroll-mt-40 rounded px-0.5 -mx-0.5 transition-colors">{children}</span>;
            if (href?.startsWith('#ver/')) {
              const n = Number(href.slice(5));
              return (
                <button type="button" onClick={() => onVer(n)} className="italic text-[#b8102a] underline decoration-dotted underline-offset-2 hover:decoration-solid cursor-pointer">
                  {children}
                </button>
              );
            }
            return (
              <a href={href} target="_blank" rel="noreferrer" {...props}>
                {children}
              </a>
            );
          },
          h2: ({ node, ...props }) => <h2 className="text-base font-bold text-slate-900 mt-6 mb-2 pb-1 border-b border-slate-100" {...props} />,
          h3: ({ node, ...props }) => <h3 className="text-sm font-bold text-slate-800 mt-4 mb-2" {...props} />,
          table: ({ node, ...props }) => <div className="overflow-x-auto my-4"><table className="w-full text-xs border-collapse" {...props} /></div>,
          th: ({ node, ...props }) => <th className="bg-slate-800 text-white px-3 py-2 text-left font-semibold border border-slate-700" {...props} />,
          td: ({ node, ...props }) => <td className="px-3 py-2 border border-slate-200" {...props} />,
          tr: ({ node, ...props }) => <tr className="even:bg-slate-50" {...props} />,
          ul: ({ node, ...props }) => <ul className="list-disc ml-5 space-y-1 my-3" {...props} />,
          li: ({ node, ...props }) => <li className="text-slate-700" {...props} />,
          hr: ({ node, ...props }) => <hr className="border-slate-200 my-6" {...props} />,
          strong: ({ node, ...props }) => <strong className="font-bold text-slate-900" {...props} />,
          p: ({ node, ...props }) => <p className="mb-3 whitespace-pre-wrap" {...props} />,
  };
}

// ── Guía de uso ───────────────────────────────────────────────────────────────

const GUIA: Record<Language, Array<{ titulo: string; items: string[] }>> = {
  castellano: [
    {
      titulo: '1. Antes de empezar',
      items: [
        'Pulsa «Configurar IA» en la cabecera y elige Gemini, Claude, un servicio compatible con OpenAI o un modelo local. La clave se guarda solo en este navegador.',
        'En «Perfil», tres pasos: 1) quiénes sois (tipo, provincia y, con el botón del INE, nombre y población), que decide si puedes solicitar cada ayuda; 2) vuestro territorio (economía, retos y planes: lo que no está en las estadísticas), y 3) qué buscáis (prioridades por ámbitos, en qué soléis pedir fondos y capacidad de gestión). Los pasos 2 y 3 son opcionales y mejoran la valoración y las ideas; las competencias legales se añaden solas según el tipo. Se puede exportar e importar.',
        'En el perfil, «Datos del INE» trae del Instituto Nacional de Estadística la población oficial y su evolución, los municipios por tamaño, la edad media, el envejecimiento y la dependencia de tu provincia, de un municipio o de varios (una mancomunidad), con el año y la tabla de cada dato. Solo pasan al perfil si los aceptas; «Actualizar» los vuelve a pedir.',
      ],
    },
    {
      titulo: '2. La convocatoria',
      items: [
        'Por código BDNS: escribe el número (por ejemplo, 917873) y pulsa «Consultar». Verás la ficha oficial y los documentos por grupos: la convocatoria, las bases reguladoras (descargadas del BOE, también sus modificaciones), el extracto del boletín y, si ya se resolvió, las resoluciones. Salen marcados todos menos las resoluciones, que no sirven para la ficha; cambia lo que quieras y pulsa «Añadir». «Ficha PDF de la BDNS» abre la ficha oficial en otra pestaña.',
        'O sube tú los documentos: PDF, Word o texto, hasta 6 (bases, anexos, ampliación de plazo…).',
        'El cuadro de texto sirve para pegar la convocatoria o, si hay documentos, para añadir notas o correcciones.',
      ],
    },
    {
      titulo: '3. Análisis',
      items: [
        'Pulsa «Analizar convocatoria». Con Gemini y Claude verás la ficha construirse mientras el modelo lee. Debajo de los detalles verás cuánto tardó y cuánto texto generó.',
        'Las ideas de proyecto se preparan aparte, en cuanto la ficha está lista: puedes leerla mientras llegan. Al final de la ficha puedes desactivarlo (útil con un modelo local lento) y pedirlas con el botón «Proponer ideas de proyecto».',
        'Cada dato lleva una cita literal. La aplicación comprueba que la cita está en el documento y que sus cifras y fechas son las del dato.',
        'La puntuación y la recomendación las calcula la aplicación. Avisa si la convocatoria está cerrada o probablemente cerrada.',
      ],
    },
    {
      titulo: '4. Comprobar',
      items: [
        'Pulsa «sin verificar», «inferidos» o «no constan» en el resumen de trazabilidad: una barra fija abajo te lleva de un dato a otro con sus flechas o con las del teclado (Esc la cierra).',
        '«Revisar citas en el documento» repasa una a una las citas comprobadas: cada paso abre su página en el visor con la frase marcada.',
        'Pulsa una página citada, como «(doc. 2, pág. 11)», para abrir el documento en el visor con la frase resaltada. Puedes seguir leyendo con la rueda. El dato que estás comprobando queda marcado en la ficha en amarillo, con una franja roja, hasta que cierras el visor o pasas a otro.',
        'Si analizaste por código BDNS, la ficha incluye el contraste con los datos oficiales: presupuesto, plazo, estado y enlaces.',
      ],
    },
    {
      titulo: '5. Descargar',
      items: [
        '«Descargar» ofrece PDF, PDF con documentos (la ficha y los originales, con las citas enlazadas y resaltadas), Word, Markdown y JSON.',
        'Encima de la ficha, «Resumen para decisión» muestra lo esencial en página y media para quien decide: cifras, ayuda posible y aportación de tu entidad, calendario, qué se financia, riesgos y valoración. Sale de la ficha completa sin otra consulta a la IA y se descarga en PDF o Word.',
        '«Copiar texto» copia la ficha para pegarla en un correo o un informe.',
      ],
    },
    {
      titulo: '6. Historial y registro',
      items: [
        'El historial guarda los 20 últimos análisis con sus documentos, para volver a verlos con el visor.',
        'El registro guarda todas las convocatorias analizadas y lo que decides sobre cada una: estado, importes y notas. Su panel muestra los plazos de los próximos 30 días y lo pendiente de actualizar.',
        'El registro vive en este navegador: descarga una copia de seguridad de vez en cuando. También se descarga en CSV para Excel.',
      ],
    },
  ],
  gallego: [
    {
      titulo: '1. Antes de comezar',
      items: [
        'Preme «Configurar IA» na cabeceira e elixe Gemini, Claude, un servizo compatible con OpenAI ou un modelo local. A chave gárdase só neste navegador.',
        'En «Perfil», tres pasos: 1) quen sodes (tipo, provincia e, co botón do INE, nome e poboación), que decide se podes solicitar cada axuda; 2) o voso territorio (economía, retos e plans: o que non está nas estatísticas), e 3) que buscades (prioridades por ámbitos, en que soedes pedir fondos e capacidade de xestión). Os pasos 2 e 3 son opcionais e melloran a valoración e as ideas; as competencias legais engádense soas segundo o tipo. Pódese exportar e importar.',
        'No perfil, «Datos do INE» trae do Instituto Nacional de Estatística a poboación oficial e a súa evolución, os concellos por tamaño, a idade media, o avellentamento e a dependencia da túa provincia, dun concello ou de varios (unha mancomunidade), co ano e a táboa de cada dato. Só pasan ao perfil se os aceptas; «Actualizar» pídeos de novo.',
      ],
    },
    {
      titulo: '2. A convocatoria',
      items: [
        'Por código BDNS: escribe o número (por exemplo, 917873) e preme «Consultar». Verás a ficha oficial e os documentos por grupos: a convocatoria, as bases reguladoras (descargadas do BOE, tamén as súas modificacións), o extracto do boletín e, se xa se resolveu, as resolucións. Saen marcados todos menos as resolucións, que non serven para a ficha; cambia o que queiras e preme «Engadir». «Ficha PDF da BDNS» abre a ficha oficial noutra lapela.',
        'Ou sube ti os documentos: PDF, Word ou texto, ata 6 (bases, anexos, ampliación de prazo…).',
        'O cadro de texto serve para pegar a convocatoria ou, se hai documentos, para engadir notas ou correccións.',
      ],
    },
    {
      titulo: '3. Análise',
      items: [
        'Preme «Analizar convocatoria». Con Gemini e Claude verás a ficha construírse mentres o modelo le. Debaixo dos detalles verás canto tardou e canto texto xerou.',
        'As ideas de proxecto prepáranse á parte, en canto a ficha está lista: podes lela mentres chegan. Ao final da ficha podes desactivalo (útil cun modelo local lento) e pedilas co botón «Propor ideas de proxecto».',
        'Cada dato leva unha cita literal. A aplicación comproba que a cita está no documento e que as súas cifras e datas son as do dato.',
        'A puntuación e a recomendación calcúlaas a aplicación. Avisa se a convocatoria está pechada ou probablemente pechada.',
      ],
    },
    {
      titulo: '4. Comprobar',
      items: [
        'Preme «sen verificar», «inferidos» ou «non constan» no resumo de trazabilidade: unha barra fixa abaixo lévate dun dato a outro coas súas frechas ou coas do teclado (Esc pechaa).',
        '«Revisar citas no documento» repasa unha a unha as citas comprobadas: cada paso abre a súa páxina no visor coa frase marcada.',
        'Preme unha páxina citada, como «(doc. 2, páx. 11)», para abrir o documento no visor coa frase resaltada. Podes seguir lendo coa roda. O dato que estás comprobando queda marcado na ficha en amarelo, cunha franxa vermella, ata que pechas o visor ou pasas a outro.',
        'Se analizaches por código BDNS, a ficha inclúe o contraste cos datos oficiais: orzamento, prazo, estado e ligazóns.',
      ],
    },
    {
      titulo: '5. Descargar',
      items: [
        '«Descargar» ofrece PDF, PDF con documentos (a ficha e os orixinais, coas citas ligadas e resaltadas), Word, Markdown e JSON.',
        'Enriba da ficha, «Resumo para decisión» amosa o esencial en páxina e media para quen decide: cifras, axuda posible e achega da túa entidade, calendario, que se financia, riscos e valoración. Sae da ficha completa sen outra consulta á IA e descárgase en PDF ou Word.',
        '«Copiar texto» copia a ficha para pegala nun correo ou nun informe.',
      ],
    },
    {
      titulo: '6. Historial e rexistro',
      items: [
        'O historial garda as 20 últimas análises cos seus documentos, para volver velas co visor.',
        'O rexistro garda todas as convocatorias analizadas e o que decides sobre cada unha: estado, importes e notas. O seu panel mostra os prazos dos próximos 30 días e o pendente de actualizar.',
        'O rexistro vive neste navegador: descarga unha copia de seguridade de cando en vez. Tamén se descarga en CSV para Excel.',
      ],
    },
  ],
};

// ── Textos de la interfaz ─────────────────────────────────────────────────────

const UI_STRINGS: Record<Language, Record<string, string>> = {
  castellano: {
    title: 'Analizador de ayudas y subvenciones',
    subtitle: 'Diputación de Lugo · MencIA',
    iaSinConfigurar: 'Configurar IA',
    history: 'Historial',
    castellano: 'Castellano',
    gallego: 'Galego',
    guide: 'Guía de uso',
    guideTitle: 'Guía de uso del analizador',
    welcomeDesc: 'Analiza convocatorias de ayudas, subvenciones y fondos públicos. Extrae cada dato con su cita literal, comprueba que la cita está en el documento y calcula el encaje con la entidad: ficha técnica, puntuación de prioridad e ideas de proyecto.',
    step0: 'Paso 0: Inteligencia artificial',
    step0_1: 'Pulsa el botón de IA de la cabecera.',
    step0_2: 'Elige Gemini, Claude, un servicio compatible con OpenAI o un modelo local, e introduce la clave.',
    step1: 'Paso 1: Entrada',
    step1_1: 'Adjunta la convocatoria: PDF, Word (.docx) o texto. Puedes añadir varios documentos (bases, anexos, ampliación de plazo).',
    step1_2: 'O pega el texto. Si además hay documentos, lo pegado se usa como notas.',
    step2: 'Paso 2: Análisis',
    step2_1: 'Pulsa «Analizar convocatoria».',
    step2_2: 'El modelo extrae cada dato con una cita literal del documento, y la aplicación comprueba que la cita está en el documento.',
    step3: 'Paso 3: Resultados y exportación',
    step3_1: 'La puntuación y la recomendación las calcula la aplicación: la elegibilidad, la cofinanciación y el plazo salen de los datos; la relevancia territorial, la alineación y la complejidad las valora el modelo.',
    step3_2: 'Exporta con los botones de la barra: PDF, Word, copiar el texto o la ficha en JSON.',
    methodologyTitle: '¿Cómo funciona la puntuación?',
    methodologyDesc: 'Cinco criterios ponderados: elegibilidad institucional (30 %), relevancia territorial (20 %), capacidad técnica y administrativa (20 %, con descuento si quedan menos de 60 días), alineación estratégica (15 %) y cofinanciación (15 %). Alta prioridad desde 7,5; media desde 6; revisar desde 4. Si el plazo ya terminó, «plazo cerrado».',
    methodologyIntegrity: 'Cada dato del informe lleva un indicador de trazabilidad:',
    methodologyConfirmed: '✅ Cita comprobada — la cita literal aparece en el documento',
    methodologySinVerificar: '🔍 Sin verificar — el modelo dio una cita que no aparece en el documento: revísalo',
    methodologyInferred: '⚠️ Inferido — deducido, con el razonamiento',
    methodologyMissing: '❌ No consta — el documento no lo dice',
    methodologyNote: 'Sin la trazabilidad desaparecen las marcas, pero lo que no consta sigue diciendo «No consta» y lo inferido lleva «(estimado)».',
    methodologyAuditMode: '«Ver trazabilidad» enseña el origen de cada dato: documento, página y si la cita está comprobada. Al descargar eliges «Con trazabilidad» (con una leyenda al principio y cada página enlazada al documento oficial) o «Ficha limpia», para leer o reenviar.',
    auditModeDesc: 'Con la trazabilidad ves de qué documento y página sale cada dato y si su cita está comprobada (✅) o hay que revisarla (⚠️ 🔍). Desactívala para ver la ficha limpia. Lo que eliges aquí es también lo que se descarga.',
    storageUsage: 'Uso de memoria',
    clearHistory: 'Borrar historial',
    clearConfirm: '¿Seguro que quieres borrar todo el historial?',
    cancel: 'Cancelar',
    delete: 'Borrar todo',
    inputAreaTitle: 'Convocatoria a analizar',
    inputPlaceholder: 'Pega aquí el texto de la convocatoria, o notas y correcciones si adjuntas documentos…',
    dragDrop: 'Arrastra aquí los documentos o pulsa para elegirlos',
    formatInfo: 'PDF, Word (.docx) o texto · hasta 6 documentos',
    reading: 'Leyendo documentos…',
    newQuery: 'Nueva consulta',
    analyze: 'Analizar convocatoria',
    analyzing: 'Analizando convocatoria…',
    analyzingDetail: 'El modelo está leyendo los documentos. Una convocatoria larga puede tardar uno o dos minutos.',
    recommendationLabel: 'Recomendación',
    recommendationDesc: 'Puntuación calculada por la aplicación con los datos extraídos y la valoración del modelo.',
    fullAnalysis: 'Ficha de análisis',
    translating: 'Traduciendo…',
    pdf: 'PDF',
    docx: 'Word',
    copyText: 'Copiar texto',
    copied: 'Copiado',
    downloadJson: 'Descargar JSON',
    copyJson: 'Copiar JSON',
    analyzeNext: 'Analizar otra convocatoria',
    footer: 'Analizador de ayudas y subvenciones · Diputación de Lugo · Desarrollado con IA generativa',
    emptyHistory: 'Todavía no hay análisis guardados.',
    storageNote: 'El historial se guarda en este navegador. No pases del 80 % para que funcione bien.',
    storageFull: 'No se pudo guardar en el historial: el almacenamiento del navegador está lleno.',
    understood: 'Entendido',
    traceability: 'Trazabilidad',
    citasOk: 'citas comprobadas',
    citasNo: 'sin verificar',
    citasSinTexto: 'sin texto para comprobar',
    inferidos: 'inferidos',
    noConstan: 'no constan',
    auditMode: 'Ver trazabilidad',
    oldVersion: 'Análisis de la versión anterior: se muestra tal cual, sin comprobación de citas.',
    sentTo: 'Se enviará a',
    asText: 'como texto extraído',
    asPdf: 'como PDF',
    scanned: 'parece escaneado: sin texto para comprobar las citas',
    pages: 'págs.',
    remove: 'Quitar',
    tooBig: 'Los documentos suman más de 18 MB: el proveedor puede rechazarlos. Quita anexos que no hagan falta.',
    tooMany: 'Como máximo 6 documentos.',
    errorAnalyze: 'Error al analizar',
    errorTranslate: 'Error al traducir',
  },
  gallego: {
    title: 'Analizador de axudas e subvencións',
    subtitle: 'Deputación de Lugo · MencIA',
    iaSinConfigurar: 'Configurar IA',
    history: 'Historial',
    castellano: 'Castelán',
    gallego: 'Galego',
    guide: 'Guía de uso',
    guideTitle: 'Guía de uso do analizador',
    welcomeDesc: 'Analiza convocatorias de axudas, subvencións e fondos públicos. Extrae cada dato coa súa cita literal, comproba que a cita está no documento e calcula o encaixe coa entidade: ficha técnica, puntuación de prioridade e ideas de proxecto.',
    step0: 'Paso 0: Intelixencia artificial',
    step0_1: 'Preme o botón de IA da cabeceira.',
    step0_2: 'Elixe Gemini, Claude, un servizo compatible con OpenAI ou un modelo local, e introduce a chave.',
    step1: 'Paso 1: Entrada',
    step1_1: 'Achega a convocatoria: PDF, Word (.docx) ou texto. Podes engadir varios documentos (bases, anexos, ampliación de prazo).',
    step1_2: 'Ou pega o texto. Se ademais hai documentos, o pegado úsase como notas.',
    step2: 'Paso 2: Análise',
    step2_1: 'Preme «Analizar convocatoria».',
    step2_2: 'O modelo extrae cada dato cunha cita literal do documento, e a aplicación comproba que a cita está no documento.',
    step3: 'Paso 3: Resultados e exportación',
    step3_1: 'A puntuación e a recomendación calcúlaas a aplicación: a elixibilidade, o cofinanciamento e o prazo saen dos datos; a relevancia territorial, o aliñamento e a complexidade valóraas o modelo.',
    step3_2: 'Exporta cos botóns da barra: PDF, Word, copiar o texto ou a ficha en JSON.',
    methodologyTitle: 'Como funciona a puntuación?',
    methodologyDesc: 'Cinco criterios ponderados: elixibilidade institucional (30 %), relevancia territorial (20 %), capacidade técnica e administrativa (20 %, con desconto se quedan menos de 60 días), aliñamento estratéxico (15 %) e cofinanciamento (15 %). Alta prioridade desde 7,5; media desde 6; revisar desde 4. Se o prazo xa rematou, «prazo pechado».',
    methodologyIntegrity: 'Cada dato do informe leva un indicador de trazabilidade:',
    methodologyConfirmed: '✅ Cita comprobada — a cita literal aparece no documento',
    methodologySinVerificar: '🔍 Sen verificar — o modelo deu unha cita que non aparece no documento: revísao',
    methodologyInferred: '⚠️ Inferido — deducido, co razoamento',
    methodologyMissing: '❌ Non consta — o documento non o di',
    methodologyNote: 'Sen a trazabilidade desaparecen as marcas, pero o que non consta segue dicindo «Non consta» e o inferido leva «(estimado)».',
    methodologyAuditMode: '«Ver trazabilidade» ensina a orixe de cada dato: documento, páxina e se a cita está comprobada. Ao descargar eliges «Con trazabilidade» (cunha lenda ao principio e cada páxina ligada ao documento oficial) ou «Ficha limpa», para ler ou reenviar.',
    auditModeDesc: 'Coa trazabilidade ves de que documento e páxina sae cada dato e se a súa cita está comprobada (✅) ou hai que revisala (⚠️ 🔍). Desactívaa para ver a ficha limpa. O que eliges aquí é tamén o que se descarga.',
    storageUsage: 'Uso de memoria',
    clearHistory: 'Borrar historial',
    clearConfirm: 'Seguro que queres borrar todo o historial?',
    cancel: 'Cancelar',
    delete: 'Borrar todo',
    inputAreaTitle: 'Convocatoria a analizar',
    inputPlaceholder: 'Pega aquí o texto da convocatoria, ou notas e correccións se achegas documentos…',
    dragDrop: 'Arrastra aquí os documentos ou preme para elixilos',
    formatInfo: 'PDF, Word (.docx) ou texto · ata 6 documentos',
    reading: 'Lendo documentos…',
    newQuery: 'Nova consulta',
    analyze: 'Analizar convocatoria',
    analyzing: 'Analizando convocatoria…',
    analyzingDetail: 'O modelo está a ler os documentos. Unha convocatoria longa pode tardar un ou dous minutos.',
    recommendationLabel: 'Recomendación',
    recommendationDesc: 'Puntuación calculada pola aplicación cos datos extraídos e a valoración do modelo.',
    fullAnalysis: 'Ficha de análise',
    translating: 'Traducindo…',
    pdf: 'PDF',
    docx: 'Word',
    copyText: 'Copiar texto',
    copied: 'Copiado',
    downloadJson: 'Descargar JSON',
    copyJson: 'Copiar JSON',
    analyzeNext: 'Analizar outra convocatoria',
    footer: 'Analizador de axudas e subvencións · Deputación de Lugo · Desenvolvido con IA xerativa',
    emptyHistory: 'Aínda non hai análises gardadas.',
    storageNote: 'O historial gárdase neste navegador. Non pases do 80 % para que funcione ben.',
    storageFull: 'Non se puido gardar no historial: o almacenamento do navegador está cheo.',
    understood: 'Entendido',
    traceability: 'Trazabilidade',
    citasOk: 'citas comprobadas',
    citasNo: 'sen verificar',
    citasSinTexto: 'sen texto para comprobar',
    inferidos: 'inferidos',
    noConstan: 'non constan',
    auditMode: 'Ver trazabilidade',
    oldVersion: 'Análise da versión anterior: amósase tal cal, sen comprobación de citas.',
    sentTo: 'Enviarase a',
    asText: 'como texto extraído',
    asPdf: 'como PDF',
    scanned: 'parece escaneado: sen texto para comprobar as citas',
    pages: 'páxs.',
    remove: 'Quitar',
    tooBig: 'Os documentos suman máis de 18 MB: o provedor pode rexeitalos. Quita anexos que non fagan falta.',
    tooMany: 'Como máximo 6 documentos.',
    errorAnalyze: 'Erro ao analizar',
    errorTranslate: 'Erro ao traducir',
  },
};

function leerHistorial(): HistoryItem[] {
  try {
    const v = localStorage.getItem(CLAVE_HISTORIAL);
    return v ? JSON.parse(v) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const { config } = useIa();

  const [inputText, setInputText] = useState('');
  const [docs, setDocs] = useState<Documento[]>([]);
  const [leyendo, setLeyendo] = useState(false);
  const [state, setState] = useState<AnalysisState>('idle');
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [legacy, setLegacy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Aviso informativo (no es un error): por ejemplo, que un análisis terminó mientras se veía otro del historial
  const [aviso, setAviso] = useState<string | null>(null);
  // Cambia cada vez que se abre otro análisis: un análisis en marcha sabe así si debe ocupar la pantalla al terminar
  const vista = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [language, setLanguage] = useState<Language>('gallego');
  const [history, setHistory] = useState<HistoryItem[]>(leerHistorial);
  const [translations, setTranslations] = useState<Partial<Record<Language, Analisis>>>({});
  const [showGuide, setShowGuide] = useState(false);
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [showAudit, setShowAudit] = useState(true);
  // Qué se ve del análisis: la ficha completa o el resumen de página y media para quien decide
  const [vistaFicha, setVistaFicha] = useState<'completa' | 'resumen'>('completa');
  const [segundos, setSegundos] = useState(0);
  // Visor del documento abierto en una cita, y navegación por los datos de una categoría del resumen
  const [visor, setVisor] = useState<ObjetivoVisor | null>(null);
  // «revisar»: repaso de las citas comprobadas, cada una abierta en el visor
  const [nav, setNav] = useState<{ cat: Trazabilidad | 'revisar'; i: number } | null>(null);
  // Convocatoria cargada por código BDNS: su ficha oficial y los documentos elegidos
  const [codigoBdns, setCodigoBdns] = useState('');
  const [bdns, setBdns] = useState<FichaBdns | null>(null);
  const [cargandoBdns, setCargandoBdns] = useState(false);
  const [anadiendoBdns, setAnadiendoBdns] = useState(false);
  const [seleccionBdns, setSeleccionBdns] = useState<Set<string>>(new Set());
  const [abriendoFichaBdns, setAbriendoFichaBdns] = useState(false);
  // Registro permanente: el panel y la entrada de la convocatoria que se está viendo
  const [showRegistro, setShowRegistro] = useState(false);
  // Perfil de la entidad (tipo, población, territorio): decide la elegibilidad y orienta la valoración
  const [perfil, setPerfil] = useState<PerfilEntidad>(leerPerfil);
  const [showPerfil, setShowPerfil] = useState(false);
  // Análisis del historial que se está viendo (para guardar en él las ideas que se pidan después)
  const [historialActual, setHistorialActual] = useState<number | null>(null);
  const [pidiendoIdeas, setPidiendoIdeas] = useState(false);
  // Ideas al terminar el análisis (se puede quitar: con un modelo local lento conviene pedirlas solo cuando hagan falta)
  const [ideasAuto, setIdeasAuto] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_IDEAS_AUTO) !== 'no';
    } catch {
      return true;
    }
  });
  const cambiarIdeasAuto = (v: boolean) => {
    setIdeasAuto(v);
    try {
      localStorage.setItem(CLAVE_IDEAS_AUTO, v ? 'si' : 'no');
    } catch {
      // Sin almacén, la preferencia dura lo que la sesión
    }
  };
  const [entradaActual, setEntradaActual] = useState<EntradaRegistro | null>(null);
  // Respuesta del modelo a medio llegar, para enseñar la ficha mientras se escribe
  const [parcial, setParcial] = useState('');
  const ultimoParcial = useRef(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const lang = language;
  const t = UI_STRINGS[lang];

  const storageUsage = useMemo(() => JSON.stringify(history).length * 2, [history]);
  // Lo que ocupan los documentos guardados con el historial
  const [ocupacion, setOcupacion] = useState({ analisis: 0, bytes: 0 });
  const actualizarOcupacion = () => {
    ocupacionDocumentos().then(setOcupacion);
  };
  useEffect(actualizarOcupacion, []);

  // Otro análisis: se cierran el visor y la navegación
  useEffect(() => {
    setVisor(null);
    setNav(null);
  }, [analisis?.ficha]);

  // Entrada del registro de la convocatoria que se está viendo (el mismo código BDNS o el mismo título)
  const claveActual = analisis ? claveDe(analisis) : null;
  useEffect(() => {
    if (!claveActual) {
      setEntradaActual(null);
      return;
    }
    leerEntrada(claveActual)
      .then((e) => setEntradaActual(e ?? null))
      .catch(() => setEntradaActual(null));
  }, [claveActual]);

  // Contador mientras analiza
  useEffect(() => {
    if (state !== 'analyzing') return;
    setSegundos(0);
    const i = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(i);
  }, [state]);

  const guardarHistorial = (cambio: HistoryItem[] | ((prev: HistoryItem[]) => HistoryItem[])) => {
    // Con función se parte del historial vigente (las ideas llegan después del análisis, con el estado ya cambiado)
    setHistory((prev) => {
      const lista = typeof cambio === 'function' ? cambio(prev) : cambio;
      try {
        localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(lista));
      } catch {
        setError(t.storageFull);
      }
      // Los documentos de los análisis que salen del historial se borran del navegador
      podarDocumentos(lista.map((i) => i.id)).then(actualizarOcupacion);
      return lista;
    });
  };

  /** `actual`: false si se guarda un análisis que no es el que está en pantalla. */
  const saveToHistory = async (a: Analisis, actual = true): Promise<number> => {
    // En el historial va la ficha sin el texto de las páginas ni los documentos (localStorage tiene poco sitio);
    // los documentos se guardan aparte, en el almacén del navegador, para el visor y el PDF con documentos.
    const { paginas: _paginas, fuentes: _fuentes, ...ligero } = a;
    const id = Date.now();
    const conDocumentos = a.fuentes ? await guardarDocumentos(id, a.fuentes) : false;
    const item: HistoryItem = {
      id,
      date: new Date().toISOString(),
      title: a.ficha.nombre?.valor || a.documentos[0]?.nombre || 'Convocatoria sin título',
      score: a.calculo.total,
      language: a.idioma,
      analisis: ligero,
      conDocumentos,
    };
    guardarHistorial((prev) => [item, ...prev].slice(0, 20));
    if (actual) setHistorialActual(id);
    return id;
  };

  // ── Ideas de proyecto: al terminar el análisis (si está activado) o a petición ──
  // Se le pasan el análisis y su entrada del historial cuando se llama justo después de analizar,
  // porque el estado de React todavía no se ha actualizado.
  const pedirIdeas = async (base: Analisis | null = analisis, idHistorial: number | null = historialActual) => {
    if (!base) return;
    if (!config) {
      setShowApiConfig(true);
      return;
    }
    setPidiendoIdeas(true);
    setError(null);
    try {
      const con = await proponerIdeas(config, base, perfil);
      // Si mientras tanto se abrió otro análisis, las ideas no se le ponen a ese
      setAnalisis((actual) => (actual?.ficha === base.ficha ? con : actual));
      setTranslations((prev) => (prev[base.idioma]?.ficha === base.ficha ? { [con.idioma]: con } : prev));
      // Las ideas quedan también en el historial y en el registro
      if (idHistorial != null) {
        const { paginas: _p, fuentes: _f, ...ligero } = con;
        guardarHistorial((prev) => prev.map((h) => (h.id === idHistorial ? { ...h, analisis: ligero } : h)));
      }
      registrarAnalisis(con)
        .then((e) => setEntradaActual((actual) => (actual?.clave === e.clave ? e : actual)))
        .catch(() => {});
    } catch (e) {
      setError(`${lang === 'gallego' ? 'Ideas de proxecto' : 'Ideas de proyecto'}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setPidiendoIdeas(false);
    }
  };

  const loadFromHistory = async (item: HistoryItem) => {
    setError(null);
    // Si había un análisis en marcha, al terminar se guarda en el historial pero no sustituye a este
    vista.current++;
    if (state === 'analyzing') setAviso(lang === 'gallego' ? 'A análise en curso segue: cando remate, gardarase no historial sen substituír a que estás a ver.' : 'El análisis en curso sigue: cuando termine, se guardará en el historial sin sustituir al que estás viendo.');
    setHistorialActual(item.id);
    if (item.analisis) {
      // Plazos con la fecha de hoy y cifras comparadas con sus citas, aunque el análisis sea de otro día
      const guardados = await leerDocumentos(item.id);
      const a = { ...actualizarGuardado(item.analisis), ...(guardados ? { fuentes: guardados } : {}) };
      setAnalisis(a);
      setLegacy(null);
      setTranslations({ [a.idioma]: a });
      setLanguage(a.idioma);
    } else {
      setAnalisis(null);
      setLegacy(item.analysis ?? '');
      setLanguage(item.language);
    }
    setState('done');
    setIsHistoryOpen(false);
    // La ficha está debajo de la convocatoria en curso: se lleva la vista hasta ella para que se vea el cambio
    setTimeout(() => outputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  // ── Documentos ──
  /** `direcciones`: de dónde vino cada archivo (por nombre), si se descargó de una web oficial. */
  const handleFiles = async (files: FileList | File[], direcciones?: Map<string, string | null>) => {
    const lista = Array.from(files);
    if (!lista.length) return;
    setError(null);
    if (docs.length + lista.length > MAX_DOCUMENTOS) {
      setError(t.tooMany);
      return;
    }
    setLeyendo(true);
    const nuevos: Documento[] = [];
    try {
      for (const f of lista) {
        const d = await leerDocumento(f);
        const url = direcciones?.get(f.name);
        nuevos.push(url ? { ...d, url } : d);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      const todos = [...docs, ...nuevos];
      setDocs(todos);
      if (todos.reduce((s, d) => s + d.bytes, 0) > MAX_BYTES_TOTAL) setError(t.tooBig);
      setLeyendo(false);
    }
  };

  // ── Convocatoria por código BDNS ──
  const consultarBdns = async (codigo: string) => {
    setError(null);
    setCargandoBdns(true);
    try {
      const b = await cargarBdns(codigo, hoyIso());
      setBdns(b);
      setCodigoBdns(b.codigo);
      setSeleccionBdns(oficialesPropuestos(b, lang));
    } catch (e) {
      setError(`BDNS: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setCargandoBdns(false);
    }
  };

  const anadirDocsBdns = async () => {
    if (!bdns) return;
    setAnadiendoBdns(true);
    setError(null);
    try {
      const ya = new Set(docs.map((x) => x.nombre));
      // En el orden en que el modelo mejor los entiende: bases, convocatoria y extracto
      const orden = { bases: 0, convocatoria: 1, extracto: 2, resolucion: 3 };
      const elegidos = documentosOficiales(bdns)
        .filter((d) => seleccionBdns.has(d.clave) && !yaEsta(d, ya))
        .sort((a, b) => orden[a.grupo] - orden[b.grupo]);
      const archivos: File[] = [];
      const direcciones = new Map<string, string | null>();
      const fallos: string[] = [];
      // De uno en uno: la BDNS limita a quien pide mucho seguido. Si uno falla, se añaden los demás.
      for (const d of elegidos) {
        try {
          const { archivo, url } = await descargarOficial(d);
          archivos.push(archivo);
          direcciones.set(archivo.name, url);
        } catch (e) {
          fallos.push(e instanceof Error ? e.message : String(e));
        }
      }
      await handleFiles(archivos, direcciones);
      if (fallos.length) setError(`${lang === 'gallego' ? 'Non se puido engadir' : 'No se pudo añadir'}: ${fallos.join(' · ')}`);
    } catch (e) {
      setError(`BDNS: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setAnadiendoBdns(false);
    }
  };

  // La ficha en PDF que genera la BDNS se abre en una pestaña (la BDNS la sirve como descarga)
  const verFichaPdfBdns = async () => {
    if (!bdns) return;
    // La pestaña se abre ya, dentro del clic, para que el navegador no la bloquee
    const ventana = window.open('', '_blank');
    setAbriendoFichaBdns(true);
    try {
      const blob = await fichaPdfBdns(bdns);
      const enlace = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      if (ventana) ventana.location.href = enlace;
      else window.open(enlace, '_blank');
      setTimeout(() => URL.revokeObjectURL(enlace), 5 * 60 * 1000);
    } catch (e) {
      ventana?.close();
      setError(`BDNS: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setAbriendoFichaBdns(false);
    }
  };

  // Abrir con ?bdns=917873 (por ejemplo, desde Ayud@s) carga esa convocatoria
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get('bdns');
    if (c) {
      setCodigoBdns(c);
      consultarBdns(c);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
  };

  // ── Análisis ──
  const analyze = async () => {
    if (!config) {
      setShowApiConfig(true);
      return;
    }
    if (!docs.length && !inputText.trim()) return;
    setState('analyzing');
    setAnalisis(null);
    setLegacy(null);
    setError(null);
    setTranslations({});
    setParcial('');
    setAviso(null);
    ultimoParcial.current = 0;
    // Si mientras analiza se abre otro análisis del historial, este no lo sustituye al terminar
    const miVista = ++vista.current;
    try {
      const a = await analizar(config, docs, inputText, lang, {
        bdns,
        perfil,
        alAvanzar: (texto) => {
          const ahora = Date.now();
          if (ahora - ultimoParcial.current < 250) return;
          ultimoParcial.current = ahora;
          setParcial(texto);
        },
      });
      // Cada análisis entra en el registro (si la convocatoria ya estaba, se conserva lo que decidiste)
      let entrada: EntradaRegistro | null = null;
      try {
        entrada = await registrarAnalisis(a);
      } catch {
        // Sin almacén del navegador el análisis sigue funcionando; solo no queda en el registro
      }
      if (miVista !== vista.current) {
        // Se está viendo otro análisis: este se guarda sin cambiar la pantalla
        saveToHistory(a, false)
          .catch(() => null)
          .then((id) => {
            if (ideasAuto) pedirIdeas(a, id);
          });
        setAviso(
          lang === 'gallego'
            ? `Rematou a análise de «${(a.ficha.nombre?.valor ?? 'convocatoria').slice(0, 90)}»: está no historial.`
            : `Ha terminado el análisis de «${(a.ficha.nombre?.valor ?? 'convocatoria').slice(0, 90)}»: está en el historial.`
        );
        return;
      }
      if (entrada) setEntradaActual(entrada);
      setAnalisis(a);
      setTranslations({ [lang]: a });
      setState('done');
      setTimeout(() => outputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
      // Ideas de proyecto en segundo plano: la ficha ya está en pantalla mientras se preparan
      saveToHistory(a)
        .catch(() => null)
        .then((id) => {
          if (ideasAuto) pedirIdeas(a, id);
        });
    } catch (e) {
      setError(`${t.errorAnalyze}: ${e instanceof Error ? e.message : String(e)}`);
      // Si se está viendo otro análisis del historial, el error no lo quita de la pantalla
      if (miVista === vista.current) setState('error');
    }
  };

  const cambiarIdioma = async (destino: Language) => {
    if (destino === language || isTranslating) return;
    if (!analisis) {
      setLanguage(destino);
      return;
    }
    const enCache = translations[destino];
    if (enCache) {
      setAnalisis(enCache);
      setLanguage(destino);
      return;
    }
    if (!config) {
      setShowApiConfig(true);
      return;
    }
    setIsTranslating(true);
    setError(null);
    try {
      const traducido = await traducir(config, analisis, destino);
      setTranslations((prev) => ({ ...prev, [destino]: traducido }));
      setAnalisis(traducido);
      setLanguage(destino);
    } catch (e) {
      setError(`${UI_STRINGS[destino].errorTranslate}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setIsTranslating(false);
    }
  };

  const reset = () => {
    setState('idle');
    setAnalisis(null);
    setLegacy(null);
    setError(null);
    setDocs([]);
    setInputText('');
    setBdns(null);
    setCodigoBdns('');
  };

  const isAnalyzing = state === 'analyzing';
  const hasDone = state === 'done' && (analisis !== null || legacy !== null);
  // Cada documento con su dirección web (los análisis anteriores no la guardaban: se deduce de la BDNS por el nombre)
  const docsInfo = useMemo(
    () => analisis?.documentos.map((d) => ({ nombre: d.nombre, paginas: d.paginas, url: d.url ?? (analisis.bdns ? urlPublicaPorNombre(analisis.bdns, d.nombre) : null) })),
    [analisis]
  );
  // Para exportar y copiar: enlaces a las webs oficiales. En pantalla: anclas por dato y enlaces al visor.
  const markdown = analisis ? fichaMarkdown(analisis.ficha, analisis.calculo, lang, showAudit, { documentos: docsInfo, bdns: analisis.bdns }) : legacy ?? "";
  // Resumen para decisión: sale de la misma ficha, sin otra llamada al modelo
  const resumen = useMemo(() => (analisis ? resumenDecision(analisis, lang) : ''), [analisis, lang]);
  const verResumen = vistaFicha === 'resumen' && !!analisis;
  const pantalla = useMemo(
    () => (analisis ? fichaPantalla(analisis.ficha, analisis.calculo, lang, showAudit, docsInfo, analisis.bdns) : null),
    [analisis, lang, showAudit, docsInfo]
  );
  const titulo = analisis?.ficha.nombre?.valor || 'ficha_convocatoria';
  // El recuento sale de lo que se ve en la ficha, para que cada número lleve a sus datos
  const recuento = pantalla ? recuentoDe(pantalla.datos) : null;
  // Documentos para el visor: los del análisis o, en uno del historial, los que se hayan vuelto a añadir con el mismo nombre
  const fuentesVisor: Documento[] | null =
    analisis?.fuentes ??
    (analisis && analisis.documentos.length && analisis.documentos.every((d) => docs.some((x) => x.nombre === d.nombre))
      ? analisis.documentos.map((d) => docs.find((x) => x.nombre === d.nombre)!)
      : null);
  const idsDe = (cat: Trazabilidad | 'revisar') =>
    pantalla
      ? pantalla.datos.flatMap((d, i) => {
          const tr = trazabilidadDe(d);
          // Revisar citas: todas las que tienen una cita encontrada en el documento
          return (cat === 'revisar' ? tr === 'verificada' || tr === 'cifra_distinta' : tr === cat) ? [i] : [];
        })
      : [];
  const abrirVisor = (i: number) => {
    const d = pantalla?.datos[i];
    if (!d || !analisis) return;
    // Los análisis antiguos guardaban el nombre corto del documento en vez de su número
    // (y las primeras versiones, el nombre completo del archivo)
    const porNombre = d.documento ? analisis.documentos.findIndex((x) => x.nombre === d.documento || nombreCorto(x.nombre) === d.documento) : -1;
    setVisor({ doc: d.doc ? d.doc - 1 : Math.max(0, porNombre), pagina: d.pagina, cita: d.cita, dato: i });
  };

  // ── Menú «Descargar» (los mismos formatos y textos que MencIA Licita) ──
  const gl = lang === 'gallego';
  const tituloFicha = analisis?.ficha.nombre?.valor ?? undefined;
  const conOriginales = !!pantalla && !!fuentesVisor?.some((f) => f.tipo === 'pdf' && f.base64);
  // Resumen para decisión: solo PDF y Word, con su propio subtítulo en la banda
  const subtituloResumen = gl ? 'Resumo para decisión' : 'Resumen para decisión';
  const opcionesResumen: OpcionDescarga[] = resumen
    ? [
        {
          id: 'resumen-pdf',
          etiqueta: 'PDF',
          para: gl ? 'Para enviar a quen decide' : 'Para enviar a quien decide',
          accion: async () => {
            const { exportToPdf } = await import('./lib/pdfExporter');
            await exportToPdf(resumen, `${nombreFichero(titulo)}_resumen.pdf`, { titulo: tituloFicha, idioma: lang, subtitulo: subtituloResumen });
          },
        },
        {
          id: 'resumen-docx',
          etiqueta: 'Word',
          para: gl ? 'Para retocalo antes de envialo' : 'Para retocarlo antes de enviarlo',
          accion: async () => {
            await exportToDocx(resumen, `${nombreFichero(titulo)}_resumen.docx`, { titulo: tituloFicha, idioma: lang, subtitulo: subtituloResumen });
          },
        },
      ]
    : [];
  const opcionesDescarga: OpcionDescarga[] = [
    {
      id: 'pdf',
      etiqueta: 'PDF',
      para: gl ? 'Para arquivar ou enviar' : 'Para archivar o enviar',
      accion: async () => {
        const { exportToPdf } = await import('./lib/pdfExporter');
        await exportToPdf(markdown, `${nombreFichero(titulo)}.pdf`, { titulo: tituloFicha, idioma: lang });
      },
    },
    ...(conOriginales && pantalla && fuentesVisor
      ? [
          {
            id: 'pdf-anexo',
            etiqueta: gl ? 'PDF con documentos' : 'PDF con documentos',
            para: gl ? 'Para o expediente: a ficha e os orixinais, coas citas ligadas e resaltadas' : 'Para el expediente: la ficha y los originales, con las citas enlazadas y resaltadas',
            accion: async () => {
              const { exportToPdf } = await import('./lib/pdfExporter');
              await exportToPdf(pantalla.markdown, `${nombreFichero(titulo)}_con_documentos.pdf`, { titulo: tituloFicha, idioma: lang, anexo: { fuentes: fuentesVisor, datos: pantalla.datos } });
            },
          },
        ]
      : []),
    {
      id: 'docx',
      etiqueta: 'Word',
      para: gl ? 'Para reutilizar o texto' : 'Para reutilizar el texto',
      accion: () => exportToDocx(markdown, `${nombreFichero(titulo)}.docx`, { titulo: tituloFicha, idioma: lang }),
    },
    {
      id: 'md',
      etiqueta: 'Markdown',
      para: gl ? 'Para notas ou unha IA' : 'Para notas o una IA',
      accion: () => descargar(markdown, `${nombreFichero(titulo)}.md`, 'text/markdown;charset=utf-8'),
    },
    ...(analisis
      ? [
          {
            id: 'json',
            etiqueta: 'JSON',
            para: gl ? 'Para programas e dashboards' : 'Para programas y dashboards',
            accion: () => descargar(json, `${nombreFichero(titulo)}.json`, 'application/json'),
          },
        ]
      : []),
  ];

  // Lleva la ficha al dato que toca de la categoría elegida y lo resalta un momento
  useEffect(() => {
    if (!nav || !pantalla) return;
    const id = idsDe(nav.cat)[nav.i];
    // Revisando citas, cada paso abre su página en el visor con la frase marcada
    if (nav.cat === 'revisar' && id != null) abrirVisor(id);
    const el = id == null ? null : document.getElementById(`dato-${id}`);
    if (!el) return;
    // El dato queda marcado (su línea entera) mientras la barra esté abierta y no se pase a otro
    const linea = (el.closest('li, p') as HTMLElement | null) ?? el;
    linea.classList.add('dato-actual');
    el.classList.add('dato-resaltado');
    const centrar = () => linea.scrollIntoView({ block: 'center', behavior: 'smooth' });
    centrar();
    // Al abrir el visor la ficha se estrecha y el texto se recoloca: se vuelve a centrar cuando se asienta
    const t = setTimeout(centrar, 350);
    return () => {
      clearTimeout(t);
      linea.classList.remove('dato-actual');
      el.classList.remove('dato-resaltado');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav, pantalla]);

  // El dato cuya cita muestra el visor queda marcado en la ficha mientras el visor esté abierto,
  // también cuando se abre pulsando su página directamente y no desde la barra
  useEffect(() => {
    if (visor?.dato == null) return;
    const el = document.getElementById(`dato-${visor.dato}`);
    if (!el) return;
    const linea = (el.closest('li, p') as HTMLElement | null) ?? el;
    linea.classList.add('dato-actual');
    // Al abrirse el visor la ficha se estrecha: el dato pulsado se vuelve a poner a la vista
    const t = setTimeout(() => linea.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 350);
    return () => {
      clearTimeout(t);
      linea.classList.remove('dato-actual');
    };
  }, [visor]);

  // Con la barra de navegación abierta, las flechas pasan de un dato a otro y Esc la cierra
  const totalNav = nav ? idsDe(nav.cat).length : 0;
  const moverNav = (paso: number) => setNav((n) => (n && totalNav ? { ...n, i: (n.i + paso + totalNav) % totalNav } : n));
  useEffect(() => {
    if (!nav) return;
    const tecla = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      // Escribiendo en un campo, las flechas son del campo
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') moverNav(1);
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') moverNav(-1);
      else if (e.key === 'Escape') setNav(null);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav, totalNav]);
  const totalBytes = docs.reduce((s, d) => s + d.bytes, 0);
  const json = analisis ? fichaJson(analisis.ficha, analisis.calculo, { modelo: analisis.modelo, documentos: analisis.documentos }) : '';
  const sinEntrada = !inputText.trim() && !docs.length;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      {showApiConfig && <ConfiguracionIa lang={lang} onCerrar={() => setShowApiConfig(false)} />}

      {/* Cabecera */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        {/* En una fila solo desde 1024 px: por debajo, el título y los botones no caben juntos y se montaban */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 lg:h-20 flex flex-col lg:flex-row items-center justify-between gap-3 lg:gap-6">
          {/* En el móvil y la tableta el título va en su propia línea, debajo del logotipo y los botones: al lado no cabe */}
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-between w-full lg:w-auto min-w-0 gap-x-1 gap-y-2 lg:gap-6">
            <div className="contents lg:flex lg:items-center lg:gap-6 lg:flex-1 lg:min-w-0">
              <div className="h-5 min-[400px]:h-6 sm:h-11 flex items-center justify-center overflow-hidden shrink-0">
                <img src="/images/mencia-rojo.svg" alt="MencIA — Estratexia de Intelixencia Artificial da Deputación de Lugo" className="h-full w-auto object-contain" />
              </div>
              <div className="order-last lg:order-none w-full lg:w-auto lg:border-l lg:border-slate-200 lg:pl-6 min-w-0">
                <h1 className="font-bold text-base sm:text-lg lg:text-sm xl:text-lg leading-tight text-slate-900">{t.title}</h1>
                <p className="hidden sm:block text-xs text-slate-500 font-medium truncate">{t.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center min-[400px]:gap-1 shrink-0">
              <button
                onClick={() => setShowApiConfig(true)}
                // Conectada: solo la llave y el punto verde; el proveedor y el modelo se ven al abrir el panel
                title={config ? (lang === 'gallego' ? 'IA conectada · preme para ver ou cambiar o provedor e o modelo' : 'IA conectada · pulsa para ver o cambiar el proveedor y el modelo') : t.iaSinConfigurar}
                aria-label={config ? (lang === 'gallego' ? 'IA conectada: ver ou cambiar o provedor' : 'IA conectada: ver o cambiar el proveedor') : t.iaSinConfigurar}
                className={cn(
                  'flex items-center gap-1 px-2 py-1.5 rounded-full text-[9px] sm:text-xs font-bold transition-all shrink-0 cursor-pointer max-w-[14rem]',
                  config ? 'bg-green-50 text-green-700 border border-green-100 hover:bg-green-100' : 'bg-yellow-50 text-yellow-700 border border-yellow-100 hover:bg-yellow-100 animate-pulse'
                )}
              >
                <Key className="w-3 h-3 shrink-0" />
                {!config && <span className="truncate">{t.iaSinConfigurar}</span>}
                {config && <div className="w-1.5 h-1.5 rounded-full bg-green-500 ml-0.5 shrink-0" />}
              </button>
              <button onClick={() => setIsHistoryOpen(!isHistoryOpen)} className="flex items-center gap-1.5 px-2 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer text-xs font-semibold" title={t.history}>
                <History className="w-4 h-4" />
                <span className="hidden sm:inline">{t.history}</span>
                {history.length > 0 && <span className="bg-slate-100 text-slate-600 rounded-full px-1.5 text-[10px] tabular-nums">{history.length}</span>}
              </button>
              <button onClick={() => setShowRegistro(true)} className="flex items-center gap-1.5 px-2 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer text-xs font-semibold" title={lang === 'gallego' ? 'Rexistro de convocatorias' : 'Registro de convocatorias'}>
                <FolderOpen className="w-4 h-4" />
                <span className="hidden sm:inline">{lang === 'gallego' ? 'Rexistro' : 'Registro'}</span>
              </button>
              <button onClick={() => setShowPerfil(true)} className="flex items-center gap-1.5 px-2 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer text-xs font-semibold" title={`${lang === 'gallego' ? 'Perfil da entidade' : 'Perfil de la entidad'}: ${perfil.nombre}`}>
                <Building2 className="w-4 h-4" />
                <span className="hidden sm:inline">{lang === 'gallego' ? 'Perfil' : 'Perfil'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center lg:items-end gap-1 w-full lg:w-auto shrink-0">
            <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 w-full sm:w-auto">
              {(['gallego', 'castellano'] as Language[]).map((l) => (
                <button
                  key={l}
                  onClick={() => cambiarIdioma(l)}
                  disabled={isTranslating || isAnalyzing}
                  className={cn(
                    'flex-1 sm:flex-none px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors disabled:opacity-50 cursor-pointer',
                    language === l ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  )}
                >
                  {t[l]}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Guía de uso */}
      <DialogPrimitive.Root open={showGuide} onOpenChange={setShowGuide}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50" />
          <DialogPrimitive.Content aria-describedby={undefined} className="fixed left-[50%] top-[50%] translate-x-[-50%] translate-y-[-50%] w-[95%] max-w-2xl bg-white rounded-2xl shadow-2xl z-50 overflow-hidden outline-none">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="bg-slate-900 p-2 rounded-lg">
                  <BookOpen className="w-5 h-5 text-white" />
                </div>
                <DialogPrimitive.Title className="text-lg font-bold text-slate-900">{t.guideTitle}</DialogPrimitive.Title>
              </div>
              <DialogPrimitive.Close className="p-2 hover:bg-slate-200 rounded-full transition-colors outline-none cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </DialogPrimitive.Close>
            </div>
            <div className="p-8 overflow-y-auto max-h-[70vh]">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {[GUIA[lang].slice(0, 3), GUIA[lang].slice(3)].map((columna, ci) => (
                  <div key={ci} className="space-y-6">
                    {columna.map((section) => (
                      <section key={section.titulo}>
                        <h4 className="text-xs font-bold text-[#da291c] uppercase tracking-widest mb-3">{section.titulo}</h4>
                        <div className="space-y-3">
                          {section.items.map((item, ii) => (
                            <div key={ii} className="flex gap-3">
                              <div className="w-1.5 h-1.5 rounded-full bg-[#da291c] mt-2 shrink-0" />
                              <p className="text-sm text-slate-600">{item}</p>
                            </div>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                ))}
              </div>

              <div className="mt-8 pt-6 border-t border-slate-100">
                <h4 className="text-xs font-bold text-[#da291c] uppercase tracking-widest mb-3">{t.methodologyTitle}</h4>
                <p className="text-sm text-slate-600 mb-4">{t.methodologyDesc}</p>
                <p className="text-sm font-semibold text-slate-700 mb-2">{t.methodologyIntegrity}</p>
                <div className="space-y-2 bg-slate-50 rounded-xl p-4 border border-slate-100">
                  <p className="text-sm text-slate-700">{t.methodologyConfirmed}</p>
                  <p className="text-sm text-slate-700">{t.methodologySinVerificar}</p>
                  <p className="text-sm text-slate-700">{t.methodologyInferred}</p>
                  <p className="text-sm text-slate-700">{t.methodologyMissing}</p>
                  <p className="text-xs text-slate-400 mt-2 italic">{t.methodologyNote}</p>
                </div>
                <div className="mt-3 p-3 bg-blue-50 border border-blue-100 rounded-lg">
                  <p className="text-xs text-blue-700 font-medium">{t.methodologyAuditMode}</p>
                </div>
              </div>
            </div>
            <div className="p-6 bg-slate-50 border-t border-slate-100 flex justify-center">
              <button onClick={() => setShowGuide(false)} className="px-8 py-2 bg-slate-900 text-white rounded-xl text-sm font-bold hover:bg-slate-800 transition-all cursor-pointer">
                {t.understood}
              </button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {/* Confirmar borrar historial */}
      <DialogPrimitive.Root open={showClearConfirm} onOpenChange={setShowClearConfirm}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50" />
          <DialogPrimitive.Content aria-describedby={undefined} className="fixed left-[50%] top-[50%] translate-x-[-50%] translate-y-[-50%] w-[95%] max-w-md bg-white rounded-2xl shadow-2xl z-50 overflow-hidden outline-none">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="bg-red-100 p-2 rounded-lg">
                  <AlertCircle className="w-5 h-5 text-red-600" />
                </div>
                <DialogPrimitive.Title className="text-lg font-bold text-slate-900">{t.clearHistory}</DialogPrimitive.Title>
              </div>
              <DialogPrimitive.Close className="p-2 hover:bg-slate-200 rounded-full transition-colors outline-none cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </DialogPrimitive.Close>
            </div>
            <div className="p-6">
              <p className="text-slate-600 mb-6">{t.clearConfirm}</p>
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowClearConfirm(false)} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer">
                  {t.cancel}
                </button>
                <button
                  onClick={() => {
                    guardarHistorial([]);
                    setShowClearConfirm(false);
                  }}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
                >
                  {t.delete}
                </button>
              </div>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {showPerfil && (
        <EditorPerfil
          perfil={perfil}
          lang={lang}
          onCerrar={() => setShowPerfil(false)}
          onGuardar={(p) => {
            try {
              guardarPerfil(p);
            } catch {
              setError(lang === 'gallego' ? 'Non se puido gardar o perfil neste navegador.' : 'No se pudo guardar el perfil en este navegador.');
            }
            setPerfil(p);
            setShowPerfil(false);
          }}
        />
      )}

      {showRegistro && (
        <RegistroPanel
          lang={lang}
          hoy={hoyIso()}
          onCerrar={() => setShowRegistro(false)}
          onAbrir={async (guardado) => {
            setShowRegistro(false);
            setError(null);
            // Si el análisis sigue en el historial con sus documentos, se recuperan
            const enHistorial = history.find((h) => h.analisis && claveDe(h.analisis) === claveDe(guardado) && h.conDocumentos);
            const fuentes = enHistorial ? await leerDocumentos(enHistorial.id) : null;
            const a = { ...actualizarGuardado(guardado), ...(fuentes ? { fuentes } : {}) };
            setAnalisis(a);
            setLegacy(null);
            setTranslations({ [a.idioma]: a });
            setLanguage(a.idioma);
            setState('done');
            setTimeout(() => outputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
          }}
        />
      )}

      {/* Barra de navegación por datos: fija abajo para no perderla al bajar por la ficha */}
      {nav && totalNav > 0 && (
        <div
          className="fixed bottom-4 z-50 -translate-x-1/2 flex items-center gap-2 bg-slate-900 text-white rounded-full shadow-2xl pl-4 pr-1.5 py-1.5 text-xs"
          style={{ left: visor && window.innerWidth >= 1024 ? '27vw' : '50%' }}
          role="toolbar"
          aria-label={lang === 'gallego' ? 'Navegación polos datos' : 'Navegación por los datos'}
        >
          <span className="font-semibold whitespace-nowrap">
            {
              {
                revisar: lang === 'gallego' ? '🔎 Revisar citas' : '🔎 Revisar citas',
                verificada: `✅ ${t.citasOk}`,
                no_encontrada: `🔍 ${t.citasNo}`,
                sin_texto: `☑️ ${t.citasSinTexto}`,
                cifra_distinta: lang === 'gallego' ? '⚠️ Cifras que non coinciden' : '⚠️ Cifras que no coinciden',
                inferido: `⚠️ ${t.inferidos}`,
                no_consta: `❌ ${t.noConstan}`,
              }[nav.cat]
            }
          </span>
          <button type="button" onClick={() => moverNav(-1)} className="p-1 rounded-full hover:bg-white/15 cursor-pointer" aria-label={lang === 'gallego' ? 'Anterior' : 'Anterior'}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="tabular-nums font-semibold">
            {nav.i + 1} {lang === 'gallego' ? 'de' : 'de'} {totalNav}
          </span>
          <button type="button" onClick={() => moverNav(1)} className="p-1 rounded-full hover:bg-white/15 cursor-pointer" aria-label={lang === 'gallego' ? 'Seguinte' : 'Siguiente'}>
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="hidden sm:inline text-white/50 whitespace-nowrap">{lang === 'gallego' ? 'frechas · Esc' : 'flechas · Esc'}</span>
          <button type="button" onClick={() => setNav(null)} className="p-1 rounded-full hover:bg-white/15 cursor-pointer" aria-label={lang === 'gallego' ? 'Pechar' : 'Cerrar'}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Visor del documento: a la derecha; la ficha se estrecha para que se vean juntos */}
      {visor && analisis && (
        <VisorDocumento fuentes={fuentesVisor} nombres={analisis.documentos.map((d) => d.nombre)} objetivo={visor} lang={lang} onCerrar={() => setVisor(null)} />
      )}

      {/* ── Principal ── */}
      <main className={cn('mx-auto px-4 sm:px-6 lg:px-8 py-8', visor ? 'max-w-7xl lg:mr-[46vw] lg:ml-0 lg:max-w-none' : 'max-w-7xl')}>
        <div className="mb-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <div className="bg-red-50 p-2 rounded-lg">
                <HelpCircle className="w-5 h-5 text-[#da291c]" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">{t.title}</h2>
            </div>
            <p className="text-slate-600 text-sm max-w-2xl">{t.welcomeDesc}</p>
          </div>
          <button onClick={() => setShowGuide(true)} className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 transition-all shadow-sm cursor-pointer">
            <BookOpen className="w-4 h-4" />
            {t.guide}
          </button>
        </div>

        <div>
          {/* ── Historial: panel lateral que se abre desde la cabecera, para dejar todo el ancho a la ficha y al visor ── */}
          {isHistoryOpen && <div className="fixed inset-0 z-40 bg-slate-900/30" onClick={() => setIsHistoryOpen(false)} aria-hidden="true" />}
          <div className={cn('fixed inset-y-0 left-0 z-50 w-full sm:w-96 p-3', isHistoryOpen ? 'block' : 'hidden')}>
            <div className="bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col h-full">
              <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" />
                  {t.history}
                </h3>
                <div className="flex items-center gap-1">
                  {history.length > 0 && (
                    <button onClick={() => setShowClearConfirm(true)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors cursor-pointer" title={t.clearHistory}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button onClick={() => setIsHistoryOpen(false)} className="p-1.5 hover:bg-slate-200 rounded-md transition-colors cursor-pointer" aria-label={lang === 'gallego' ? 'Pechar o historial' : 'Cerrar el historial'}>
                    <X className="w-4 h-4 text-slate-500" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {history.length === 0 ? (
                  <div className="p-4 text-center text-slate-400 text-sm italic">{t.emptyHistory}</div>
                ) : (
                  history.map((item) => {
                    const rec = item.analisis?.calculo.recomendacion;
                    const viendo = item.id === historialActual && (analisis !== null || legacy !== null);
                    return (
                      <div
                        key={item.id}
                        className={cn('group p-3 rounded-lg border transition-all cursor-pointer relative', viendo ? 'border-[#da291c] bg-red-50/50' : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50')}
                        onClick={() => loadFromHistory(item)}
                        aria-current={viendo ? 'true' : undefined}
                      >
                        <div className="text-xs text-slate-400 mb-1 flex justify-between">
                          <span>
                            {new Date(item.date).toLocaleDateString()}
                            {viendo && <span className="ml-2 font-semibold text-[#b8102a]">{lang === 'gallego' ? '· Estás a velo' : '· Lo estás viendo'}</span>}
                          </span>
                          {item.score !== null && (
                            <span className="font-bold text-[10px]" style={{ color: rec ? COLOR_RECOMENDACION[rec] : '#64748b' }}>
                              {item.score.toFixed(1)}/10
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-medium text-slate-800 line-clamp-2 pr-6">{item.title}</h4>
                        {item.conDocumentos && <p className="text-[10px] text-slate-400 mt-0.5">📎 {lang === 'gallego' ? 'cos documentos' : 'con los documentos'}</p>}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            guardarHistorial(history.filter((h) => h.id !== item.id));
                          }}
                          className="absolute top-2 right-2 text-slate-300 hover:text-red-500 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity cursor-pointer"
                          aria-label={t.remove}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="p-4 border-t border-slate-100 bg-slate-50">
                <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1.5 uppercase font-bold tracking-wider">
                  <span className="flex items-center gap-1">
                    <HardDrive className="w-3 h-3" /> {t.storageUsage}
                  </span>
                  <span>{Math.round((storageUsage / LIMITE_ALMACEN) * 100)}%</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={cn('h-full transition-all duration-500', storageUsage / LIMITE_ALMACEN > 0.8 ? 'bg-red-500' : 'bg-[#da291c]')}
                    style={{ width: `${Math.max(2, Math.min(100, (storageUsage / LIMITE_ALMACEN) * 100))}%` }}
                  />
                </div>
                <p className="text-[9px] text-slate-400 mt-2 leading-tight">{t.storageNote}</p>
                {ocupacion.analisis > 0 && (
                  <p className="text-[9px] text-slate-500 mt-1 leading-tight">
                    📎{' '}
                    {lang === 'gallego'
                      ? `Documentos gardados de ${ocupacion.analisis} análises: ${(ocupacion.bytes / 1024 / 1024).toFixed(1)} MB. Bórranse ao saír o análise do historial.`
                      : `Documentos guardados de ${ocupacion.analisis} análisis: ${(ocupacion.bytes / 1024 / 1024).toFixed(1)} MB. Se borran al salir el análisis del historial.`}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* ── Área principal ── */}
          <div className="space-y-6">
            {/* Entrada */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-100 bg-slate-50">
                <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-500" />
                  {t.inputAreaTitle}
                </h3>
              </div>
              <div className="p-4 space-y-4">
                {/* Por código BDNS: trae la ficha oficial y sus documentos */}
                <form
                  className="flex flex-col sm:flex-row sm:items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (codigoBdns.trim()) consultarBdns(codigoBdns);
                  }}
                >
                  <label htmlFor="codigo-bdns" className="text-xs font-semibold text-slate-600 shrink-0">
                    {lang === 'gallego' ? 'Código BDNS' : 'Código BDNS'}
                  </label>
                  <input
                    id="codigo-bdns"
                    value={codigoBdns}
                    onChange={(e) => setCodigoBdns(e.target.value.replace(/\D/g, ''))}
                    inputMode="numeric"
                    placeholder="917873"
                    className="w-full sm:w-36 px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#da291c]/30 focus:border-[#da291c]"
                  />
                  <button
                    type="submit"
                    disabled={!codigoBdns.trim() || cargandoBdns}
                    className="flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {cargandoBdns && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {lang === 'gallego' ? 'Consultar' : 'Consultar'}
                  </button>
                  <span className="text-xs text-slate-400">{lang === 'gallego' ? 'trae a ficha oficial e os documentos; ou súbeos a man aquí abaixo' : 'trae la ficha oficial y los documentos; o súbelos a mano aquí abajo'}</span>
                </form>
                {bdns && (
                  <TarjetaBdns
                    bdns={bdns}
                    hoy={hoyIso()}
                    lang={lang}
                    seleccion={seleccionBdns}
                    yaAnadidos={new Set(docs.map((d) => d.nombre))}
                    anadiendo={anadiendoBdns}
                    abriendoFicha={abriendoFichaBdns}
                    onSeleccion={setSeleccionBdns}
                    onAnadir={anadirDocsBdns}
                    onVerFichaPdf={verFichaPdfBdns}
                    onQuitar={() => {
                      setBdns(null);
                      setCodigoBdns('');
                    }}
                  />
                )}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={cn('border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all', isDragging ? 'border-[#da291c] bg-red-50' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50')}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.txt,.md,.docx"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) handleFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <div className="flex flex-col items-center gap-2 text-slate-400">
                    {leyendo ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
                    <span className="text-sm">{leyendo ? t.reading : t.dragDrop}</span>
                    <span className="text-[11px]">{t.formatInfo}</span>
                  </div>
                </div>

                {docs.length > 0 && (
                  <ul className="space-y-1.5">
                    {docs.map((d, i) => (
                      <li key={`${d.nombre}-${i}`} className="flex items-center gap-3 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm">
                        <FileText className="w-4 h-4 text-[#da291c] shrink-0" />
                        <span className="font-medium text-slate-700 truncate flex-1">{d.nombre}</span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {d.tipo === 'pdf' ? `${d.paginas.length} ${t.pages} · ` : ''}
                          {Math.max(1, Math.round(d.bytes / 1024))} KB
                        </span>
                        {d.letras < 200 && <span className="text-[11px] text-amber-700 shrink-0">{t.scanned}</span>}
                        <button onClick={() => setDocs(docs.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-500 transition-colors cursor-pointer shrink-0" aria-label={t.remove}>
                          <X className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                    {config && (
                      <li className="text-[11px] text-slate-400 px-1">
                        {t.sentTo} {destinoDe(config)} {leePdf(config.proveedor) ? t.asPdf : t.asText} · {Math.round(totalBytes / 1024)} KB
                      </li>
                    )}
                  </ul>
                )}

                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  className="w-full h-28 resize-y rounded-xl border border-slate-200 p-4 text-sm focus:ring-2 focus:ring-[#da291c] focus:border-[#da291c] outline-none transition-all bg-slate-50 placeholder:text-slate-400"
                  placeholder={t.inputPlaceholder}
                />

                {error && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700" role="alert">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex justify-between items-center gap-3">
                  {hasDone && (
                    <button onClick={reset} className="flex items-center gap-1.5 px-3 py-2 text-sm text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all cursor-pointer">
                      <RefreshCw className="w-4 h-4" />
                      {t.newQuery}
                    </button>
                  )}
                  <button
                    onClick={analyze}
                    disabled={isAnalyzing || leyendo || sinEntrada}
                    className={cn(
                      'ml-auto flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all shadow-sm cursor-pointer',
                      isAnalyzing || leyendo || sinEntrada ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-slate-900 text-white hover:bg-slate-800'
                    )}
                  >
                    {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {isAnalyzing ? t.analyzing : t.analyze}
                  </button>
                </div>
              </div>
            </div>

            {isAnalyzing && <FichaEnConstruccion texto={parcial} segundos={segundos} lang={lang} explicacion={t.analyzingDetail} />}

            {/* Resultado */}
            {hasDone && (
              <div ref={outputRef} className="space-y-4">
                {aviso && (
                  <div className="flex items-start gap-2 p-3 bg-blue-50 border border-blue-200 rounded-xl text-sm text-blue-800 no-print" role="status">
                    <History className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="flex-1">{aviso}</span>
                    <button onClick={() => setAviso(null)} className="p-0.5 rounded hover:bg-blue-100 cursor-pointer" aria-label={lang === 'gallego' ? 'Pechar o aviso' : 'Cerrar el aviso'}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                {analisis ? (
                  <div className="flex flex-col gap-3 px-1 py-3 text-xs text-slate-500 no-print border-b border-slate-100 mb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      {recuento && (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-600">{t.traceability}:</span>
                          {/* Las comprobadas son casi todas: su número es informativo; se revisan contra el documento con «Revisar citas» */}
                          <span className="border px-2 py-0.5 rounded-full bg-green-50 text-green-700 border-green-200">
                            ✅ {recuento.verificada} {t.citasOk}
                          </span>
                          {(
                            [
                              ['no_encontrada', '🔍', t.citasNo, 'bg-orange-50 text-orange-700 border-orange-200', false],
                              ['sin_texto', '☑️', t.citasSinTexto, 'bg-slate-50 text-slate-600 border-slate-200', false],
                              ['cifra_distinta', '⚠️', lang === 'gallego' ? 'cifras que non coinciden coa cita' : 'cifras que no coinciden con la cita', 'bg-amber-50 text-amber-800 border-amber-300', false],
                              ['inferido', '⚠️', t.inferidos, 'bg-yellow-50 text-yellow-700 border-yellow-200', true],
                              ['no_consta', '❌', t.noConstan, 'bg-red-50 text-red-700 border-red-200', true],
                            ] as Array<[Trazabilidad, string, string, string, boolean]>
                          ).map(([cat, icono, texto, color, siempre]) =>
                            recuento[cat] > 0 || siempre ? (
                              <button
                                key={cat}
                                type="button"
                                disabled={!recuento[cat]}
                                onClick={() => {
                                  setShowAudit(true);
                                  setNav({ cat, i: 0 });
                                }}
                                title={lang === 'gallego' ? 'Ir a estes datos na ficha' : 'Ir a estos datos en la ficha'}
                                className={cn('border px-2 py-0.5 rounded-full transition-shadow', color, recuento[cat] ? 'cursor-pointer hover:shadow-sm hover:brightness-95' : 'cursor-default opacity-70', nav?.cat === cat && 'ring-2 ring-offset-1 ring-slate-400')}
                              >
                                {icono} {recuento[cat]} {texto}
                              </button>
                            ) : null
                          )}
                          {idsDe('revisar').length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowAudit(true);
                                setNav({ cat: 'revisar', i: 0 });
                              }}
                              title={lang === 'gallego' ? 'Repasa unha a unha as citas comprobadas no documento orixinal' : 'Repasa una a una las citas comprobadas en el documento original'}
                              className={cn('flex items-center gap-1 border border-slate-300 bg-white text-slate-700 px-2 py-0.5 rounded-full font-semibold hover:bg-slate-50 cursor-pointer', nav?.cat === 'revisar' && 'ring-2 ring-offset-1 ring-slate-400')}
                            >
                              <FileSearch className="w-3.5 h-3.5" />
                              {lang === 'gallego' ? 'Revisar citas no documento' : 'Revisar citas en el documento'}
                            </button>
                          )}
                        </div>
                      )}
                      <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm" title={t.auditModeDesc}>
                        <span className="font-semibold text-slate-700">{t.auditMode}</span>
                        <button
                          onClick={() => setShowAudit(!showAudit)}
                          role="switch"
                          aria-checked={showAudit}
                          className={cn('relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors', showAudit ? 'bg-[#da291c]' : 'bg-slate-300')}
                        >
                          <span className="sr-only">{t.auditMode}</span>
                          <span aria-hidden="true" className={cn('pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition', showAudit ? 'translate-x-4' : 'translate-x-0')} />
                        </button>
                      </div>
                    </div>
                    <p className="text-slate-400 italic">
                      {t.auditModeDesc} · {NOMBRE_PROVEEDOR[analisis.proveedor]} · {analisis.modelo}
                      {analisis.medida?.segundos != null && ` · ${lang === 'gallego' ? 'ficha en' : 'ficha en'} ${analisis.medida.segundos.toLocaleString('es-ES')} s`}
                      {analisis.medida?.tokens != null && ` (${analisis.medida.tokens.toLocaleString('es-ES')} tokens ${lang === 'gallego' ? 'xerados' : 'generados'})`}
                      {analisis.medidaIdeas?.segundos != null && ` · ${lang === 'gallego' ? 'ideas en' : 'ideas en'} ${analisis.medidaIdeas.segundos.toLocaleString('es-ES')} s`}
                      {` · ${analisis.documentos.length} ${analisis.documentos.length === 1 ? 'documento' : 'documentos'}, ${analisis.documentos.reduce((t, d) => t + (d.paginas ?? 0), 0)} ${lang === 'gallego' ? 'páxinas' : 'páginas'}: `}
                      {analisis.documentos.map((d) => d.nombre).join(', ')}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic no-print">{t.oldVersion}</p>
                )}

                {analisis && (
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col sm:flex-row items-center gap-6 no-print">
                    <ScoreGauge score={analisis.calculo.total} rec={analisis.calculo.recomendacion} lang={lang} />
                    <div className="flex-1">
                      <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">{t.recommendationLabel}</p>
                      <p className="font-bold text-slate-900 text-lg">{ETIQUETA_RECOMENDACION[analisis.calculo.recomendacion][lang === 'gallego' ? 1 : 0]}</p>
                      <p className="text-xs text-slate-400 mt-1">{t.recommendationDesc}</p>
                      {analisis.calculo.avisos.map((a, i) => (
                        <p key={i} className="text-xs text-amber-700 mt-1">
                          ⚠️ {a}
                        </p>
                      ))}
                    </div>
                    {/* Lo que decides sobre esta convocatoria queda en el registro */}
                    <div className="w-full sm:w-48 shrink-0 text-xs space-y-1">
                      <p className="font-bold text-slate-500 uppercase tracking-wider">{lang === 'gallego' ? 'No rexistro' : 'En el registro'}</p>
                      {entradaActual ? (
                        <>
                          <select
                            value={entradaActual.estado}
                            onChange={async (ev) => {
                              const nueva = await actualizarEntrada(entradaActual.clave, { estado: ev.target.value as EstadoRegistro });
                              if (nueva) setEntradaActual(nueva);
                            }}
                            className="w-full rounded-md px-2 py-1.5 border border-slate-200 font-semibold text-slate-700 cursor-pointer"
                            aria-label={lang === 'gallego' ? 'Estado no rexistro' : 'Estado en el registro'}
                          >
                            {ESTADOS.map((s) => (
                              <option key={s} value={s}>
                                {NOMBRE_ESTADO[s][lang === 'gallego' ? 1 : 0]}
                              </option>
                            ))}
                          </select>
                          <button onClick={() => setShowRegistro(true)} className="text-[#b8102a] hover:underline cursor-pointer">
                            {lang === 'gallego' ? 'Ver o rexistro' : 'Ver el registro'}
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={async () => {
                            try {
                              setEntradaActual(await registrarAnalisis(analisis));
                            } catch (e) {
                              setError(e instanceof Error ? e.message : String(e));
                            }
                          }}
                          className="w-full px-2 py-1.5 rounded-md border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {lang === 'gallego' ? 'Engadir ao rexistro' : 'Añadir al registro'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div id="printable-area" className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 no-print">
                    {analisis ? (
                      // Ficha completa (con citas, valoración e ideas) o resumen de una página para quien decide
                      <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200/70 rounded-lg" role="radiogroup" aria-label={gl ? 'Que ficha ver' : 'Qué ficha ver'}>
                        {(['completa', 'resumen'] as const).map((v) => (
                          <button
                            key={v}
                            type="button"
                            role="radio"
                            aria-checked={vistaFicha === v}
                            onClick={() => setVistaFicha(v)}
                            title={
                              v === 'resumen'
                                ? gl
                                  ? 'O esencial en página e media para quen decide: cifras, achega da entidade, plazos, riscos e valoración. Sae da ficha completa, sen outra consulta á IA.'
                                  : 'Lo esencial en página y media para quien decide: cifras, aportación de la entidad, plazos, riesgos y valoración. Sale de la ficha completa, sin otra consulta a la IA.'
                                : undefined
                            }
                            className={cn('px-3 py-1 rounded-md text-sm font-semibold cursor-pointer whitespace-nowrap', vistaFicha === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700')}
                          >
                            {v === 'completa' ? t.fullAnalysis : gl ? 'Resumo para decisión' : 'Resumen para decisión'}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#da291c]" />
                        {t.fullAnalysis}
                      </h3>
                    )}
                    <div className="flex items-center gap-2 flex-wrap">
                      {isTranslating && (
                        <span className="flex items-center gap-1 text-xs text-slate-500 mr-2">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          {t.translating}
                        </span>
                      )}
                      <MenuDescargar
                        etiqueta={lang === 'gallego' ? 'Descargar' : 'Descargar'}
                        onError={(e) => setError(`${lang === 'gallego' ? 'Non se puido descargar' : 'No se pudo descargar'}: ${e instanceof Error ? e.message : String(e)}`)}
                        opciones={verResumen ? opcionesResumen : opcionesDescarga}
                        trazabilidad={analisis && !verResumen ? { activa: showAudit, onCambiar: setShowAudit, lang } : undefined}
                      />
                      <CopyButton text={verResumen ? resumen : markdown} label={t.copyText} copiedLabel={t.copied} />
                    </div>
                  </div>
                  <div className="p-6">
                    {verResumen ? <SimpleMarkdown content={resumen} /> : <SimpleMarkdown content={pantalla?.markdown ?? markdown} onVer={abrirVisor} />}
                    {/* Ideas de proyecto: se piden aparte, a partir de la ficha (solas al terminar, si está activado) */}
                    {analisis && !verResumen && !analisis.ficha.ideas?.length && (
                      <div className="mt-2 flex flex-col gap-3 border border-dashed border-slate-300 rounded-xl p-4 no-print">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <p className="text-sm text-slate-600 flex-1">
                            {pidiendoIdeas
                              ? lang === 'gallego'
                                ? 'Preparando ideas de proxecto a partir da ficha e do perfil da entidade…'
                                : 'Preparando ideas de proyecto a partir de la ficha y del perfil de la entidad…'
                              : lang === 'gallego'
                                ? 'As ideas de proxecto tardan uns segundos e baséanse só no que permite a convocatoria e no perfil da entidade.'
                                : 'Las ideas de proyecto tardan unos segundos y se basan solo en lo que permite la convocatoria y en el perfil de la entidad.'}
                          </p>
                          <button onClick={() => pedirIdeas()} disabled={pidiendoIdeas} className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer shrink-0">
                            {pidiendoIdeas && <Loader2 className="w-4 h-4 animate-spin" />}
                            {lang === 'gallego' ? 'Propor ideas de proxecto' : 'Proponer ideas de proyecto'}
                          </button>
                        </div>
                        <label className="flex items-center gap-2 text-xs text-slate-500 cursor-pointer select-none">
                          <input type="checkbox" checked={ideasAuto} onChange={(e) => cambiarIdeasAuto(e.target.checked)} className="accent-slate-900" />
                          {lang === 'gallego'
                            ? 'Propoñelas soas ao rematar cada análise (desactívao cun modelo local lento)'
                            : 'Proponerlas solas al terminar cada análisis (desactívalo con un modelo local lento)'}
                        </label>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-center gap-4 py-4 no-print">
                  <button onClick={reset} className="flex items-center gap-2 px-6 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-bold hover:bg-slate-800 transition-all shadow-sm cursor-pointer">
                    <ChevronRight className="w-4 h-4" />
                    {t.analyzeNext}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="mt-16 border-t border-slate-200 py-6 text-center text-xs text-slate-400">{t.footer}</footer>
    </div>
  );
}
