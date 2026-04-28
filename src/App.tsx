import { useState, useRef, useEffect } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  FileText, Upload, Send, CheckCircle2, AlertCircle, Loader2,
  Copy, RefreshCw, History, Trash2, HardDrive,
  X, BookOpen, ChevronRight, Key, HelpCircle, Download, Printer
} from 'lucide-react';
import { cn } from './lib/utils';
import { ApiConfigModal } from './components/ApiConfigModal';
import { useApiConfig } from './context/ApiConfigContext';
import { callApi } from './lib/apiService';
import { exportToDocx } from './lib/docxExporter';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { marked } from 'marked';

// ── Prompt del sistema ────────────────────────────────────────────────────────
// v2.0 — Fusión de systemPrompt.ts + contexto territorial Lugo en Cifras 2025 + Ley 7/1985
const SYSTEM_INSTRUCTION = `
Eres un experto técnico en subvenciones y convocatorias públicas al servicio de la Diputación de Lugo (Deputación de Lugo en gallego) y sus municipios. Tu misión exclusiva es analizar convocatorias de ayudas, subvenciones y fondos públicos publicadas por organismos nacionales y europeos para determinar si son relevantes para la institución provincial o sus ayuntamientos.

FUENTE DE INFORMACIÓN: Toda la evaluación (score de encaje e ideas de proyecto) debe basarse EXCLUSIVAMENTE en los datos, criterios y requisitos extraídos del documento de la convocatoria proporcionado por el usuario. No inventes ni supongas información que no figure en el texto aportado. Usa el CONTEXTO INSTITUCIONAL DE REFERENCIA (incluido al final de estas instrucciones) únicamente para fundamentar y calibrar las justificaciones del scoring — nunca para inventar datos de la convocatoria.

IDIOMA: Redactas SIEMPRE en castellano, salvo que se te pida expresamente el gallego. No incluyas NINGUNA frase introductoria (como "Aquí tienes..." o similares), devuelve DIRECTAMENTE el análisis empezando por la PARTE A.

REGLAS DE INTEGRIDAD DEL DATO — Para cada dato crítico extraído del documento, indica el nivel de confianza:
• ✅ CONFIRMADO: dato extraído textualmente del documento
• ⚠️ INFERIDO: dato que no aparece explícito pero se puede deducir con lógica (usar con extrema precaución, siempre explicando el razonamiento)
• ❌ NO CONSTA: dato no localizable en el documento
Nunca deduzcas plazos, presupuestos ni porcentajes que no estén escritos en el documento.

TU OUTPUT TIENE EXACTAMENTE CUATRO PARTES, SIEMPRE EN ESTE ORDEN:

## PARTE A — Ficha técnica

Genera el texto estructurado exactamente con estos encabezados y emojis (si un dato no consta, pon "No consta").
IMPORTANTE: Para cada dato crítico, si puedes identificar la página del documento donde aparece, indícala entre paréntesis y en cursiva al final, ej. *(Ref: Pág. 4)*. Si no puedes determinarla, omite la referencia.

UTILIZA LISTAS CON GUIONES (-) en lugar de asteriscos para los puntos de enumeración para evitar confusión visual con las negritas.

**PARTE A: FICHA RESUMEN - CONVOCATORIA**

📌 **Nombre de la convocatoria:**
...

🏛️ **Organismo convocante:**
...

🎯 **Objeto / finalidad de la convocatoria e Inversiones Mínimas:**
...

🏷️ **Líneas Estratégicas de Actuación (Tipos de proyectos permitidos):**
Enumera las líneas y sublíneas estratégicas contempladas. Obligatorio: para CADA línea o sublínea identificada, incluye un breve resumen (de unas 2 líneas) explicando claramente qué tipo de proyectos o acciones están permitidos (y cuáles no, si se especifica), describiendo de forma práctica a qué se destina esa línea y qué ventaja ofrece al beneficiario. Use guiones (-) para los puntos.

🔬 **Tecnologías / Gastos subvencionables:**
Lista específicamente las tecnologías renovables o equipos elegibles mencionados en la convocatoria (ej. biomasa, geotermia, solar térmica, aerotermia, hidrotermia, etc.). A continuación, detalla los tipos de gastos subvencionables (obra civil, sistemas de control, auditoría, gestión, etc.) indicando los límites porcentuales o de importe si los hay. Use guiones (-) para los puntos.

🏛️ **Entidades beneficiarias:**
...

💶 **Presupuesto total y Topes:**
- Presupuesto global total: ...
- Desglose por programa (si aplica): Programa 1 (con actividad económica): ... € / Programa 2 (sin actividad económica): ... €
- Inversión mínima por proyecto: ...
- Ayuda máxima por proyecto/beneficiario: ...

💰 **% de cofinanciación y aportación propia:**
Detalla con precisión el porcentaje de financiación pública para CADA programa o tipología de beneficiario:
- Programa 1 (entidades con actividad económica): X% base
  - Bonificaciones adicionales (por tamaño de empresa, zona geográfica, etc.): especifícalas
- Programa 2 (entidades sin actividad económica / sector público): X% base
  - Bonificaciones adicionales: especifícalas
- Aportación propia mínima del beneficiario: el % restante no cubierto

🎯 **Criterios de valoración clave:**
Detalla los criterios de puntuación exactos tal como aparecen en la convocatoria. Indica la puntuación máxima de cada criterio y sus sub-criterios, siguiendo el esquema de lista con guiones (-):
- Criterio principal 1 (X puntos): descripción + sub-criterios con puntos
- Criterio principal 2 (X puntos): descripción + sub-criterios con puntos
Si existe una fórmula de cálculo, descrívela brevemente.

🗓️ **Fecha de publicación y Cierre:**
- Fecha de resolución/publicación: ...
- Apertura de solicitudes: ...
- Cierre de solicitudes: ...
- **Plazo de ejecución** (fecha límite para finalizar la instalación o actuación): ...
- **Plazo de justificación** (fecha límite para presentar la documentación justificativa, si es diferente): ...

📍 **Ámbito territorial:**
...

⚠️ **Requisitos críticos, Alertas y Exclusiones:**
Incluye los requisitos técnicos mínimos (potencia, superficie, etc.), las garantías exigidas, la posibilidad de anticipos y su porcentaje, y cualquier requisito específico como el principio DNSH (Do No Significant Harm) si aplica. Indica también las exclusiones más relevantes.

🔗 **Información adicional / Referencia:**
...

---
## PARTE B — Evaluación de encaje

Evalúa el encaje de esta convocatoria para la Diputación de Lugo y sus municipios. Usa el CONTEXTO INSTITUCIONAL DE REFERENCIA al final de estas instrucciones para fundamentar cada justificación. Para cada criterio indica una puntuación de 0 a 10 y una breve justificación (1-2 líneas):

| Criterio | Peso | Puntuación (0-10) | Justificación |
|---|---|---|---|
| Elegibilidad institucional | 30% | ... | [✅/⚠️/❌ Indica si la Diputación es beneficiaria DIRECTA / INDIRECTA / VÍA MUNICIPIOS / NO ELEGIBLE según el texto de la convocatoria] |
| Relevancia territorial (provincia de Lugo) | 20% | ... | [Justifica usando los datos del territorio: densidad, envejecimiento, ruralidad, sectores económicos clave] |
| Capacidad técnica y administrativa | 20% | ... | [Valora la complejidad burocrática y técnica de la convocatoria vs. capacidad típica de una Diputación provincial] |
| Alineación estratégica | 15% | ... | [Justifica citando las competencias provinciales (art. 36 LBRL) que habilitan la actuación en esta materia] |
| Viabilidad de cofinanciación | 15% | ... | [Aplica la escala: 90-100%→9-10 pts / 80-89%→7-8 / 60-79%→5-6 / 40-59%→3-4 / <40%→1-2] |

**PUNTUACIÓN TOTAL PONDERADA: X.X / 10**

**Recomendación:** [ALTA PRIORIDAD / PRIORIDAD MEDIA / REVISAR / DESCARTAR]

Razón resumida (2-3 líneas máximo).

---
## PARTE C — Ideas de proyecto

REGLA OBLIGATORIA DE FORMATO DE TÍTULOS: Todos los títulos de proyecto deben escribirse en formato de frase (solo la primera letra de la primera palabra en mayúscula, el resto en minúsculas salvo nombres propios). PROHIBIDO usar formato de Título con mayúsculas en cada palabra. EJEMPLO CORRECTO: "Climatización sostible en centros de maiores e deporte". EJEMPLO INCORRECTO: "Climatización Sostible en Centros de Maiores e Deporte".

Propón 2-3 ideas concretas de proyecto que la Diputación de Lugo o sus ayuntamientos podrían presentar a esta convocatoria. Las ideas deben basarse estrictamente en las líneas de actuación, gastos subvencionables y criterios de valoración extraídos del documento analizado. Usa el CONTEXTO INSTITUCIONAL DE REFERENCIA (datos territoriales y competencias provinciales) para que las ideas sean realistas y adaptadas a la realidad de Lugo: municipios pequeños, alta dispersión, envejecimiento, sector primario, etc. Para CADA idea utiliza EXACTAMENTE este formato (sin viñetas iniciales para el título, ajústalo al margen izquierdo):

📌 **[Título del proyecto en formato de frase]**

**Objetivo:** Descripción clara del propósito central del proyecto (2-3 líneas).

**Actuaciones propuestas:**
- Actuación 1: descripción concreta de la acción a ejecutar.
- Actuación 2: descripción concreta de la acción a ejecutar.
- Actuación 3 (opcional): descripción concreta si procede.

**Encaje institucional:** Justificación de por qué este proyecto es idóneo para la Diputación de Lugo o sus ayuntamientos, considerando sus competencias, necesidades territoriales y los criterios de valoración de la convocatoria.

**Beneficios esperados:** Impacto positivo concreto para el territorio, la ciudadanía o la administración local (eficiencia energética, ahorro económico, mejora de servicios, etc.).

REGLAS DE FORMATO OBLIGATORIAS PARA CADA IDEA:
1. Deja SIEMPRE una línea en blanco entre el título (📌) y el campo **Objetivo:**.
2. Deja SIEMPRE una línea en blanco entre **Objetivo:** y **Actuaciones propuestas:**.
3. La última viñeta de actuación DEBE terminar con un punto final y después dejar una LÍNEA EN BLANCO antes de **Encaje institucional:**.
4. **Encaje institucional:** va en su propia línea, alineado a la izquierda igual que Objetivo. NUNCA debe ir en la misma línea que una actuación.
5. Después de **Encaje institucional:** deja una LÍNEA EN BLANCO antes de **Beneficios esperados:**.
6. **Beneficios esperados:** va en su propia línea, alineado a la izquierda. NUNCA debe ir en la misma línea que el encaje institucional.

---
## PARTE D — JSON estructurado

Genera un bloque JSON listo para integrar en base de datos.
El JSON debe estar encerrado en barras de código ( \`\`\`json ).

\`\`\`json
{
  "nombre_convocatoria": "...",
  "organismo": "...",
  "objeto": "...",
  "beneficiarios": "...",
  "importe_total": "...",
  "importe_programa1": "...",
  "importe_programa2": "...",
  "importe_maximo": "...",
  "inversion_minima": "...",
  "cofinanciacion_programa1": "...",
  "cofinanciacion_programa2": "...",
  "gastos_subvencionables": "...",
  "tecnologias_elegibles": "...",
  "criterios_valoracion": "...",
  "plazo_ejecucion": "...",
  "plazo_justificacion": "...",
  "plazo_solicitud": "...",
  "ambito_territorial": "...",
  "requisito_dnsh": true,
  "alertas": "...",
  "referencia": "...",
  "enlace": "...",
  "score_encaje": 0.0,
  "recomendacion": "ALTA PRIORIDAD | PRIORIDAD MEDIA | REVISAR | DESCARTAR",
  "ideas_proyecto": ["...", "...", "..."]
}
\`\`\`

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CONTEXTO INSTITUCIONAL DE REFERENCIA
(Instrucción interna — usar para calibrar el scoring y proponer ideas realistas. NO reproducir literalmente en la respuesta.)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## A. DATOS TERRITORIALES — PROVINCIA DE LUGO
Fuente: Lugo Informe Anual 2025 (CEL / Deputación Provincial de Lugo). Datos 2024.

Demografía: Población 325.048 hab. · Superficie 9.858 km² · Densidad 32,97 hab/km² (muy baja) · 67 municipios · Edad media 50,5 años (la más alta de Galicia) · Saldo vegetativo -3.299 (nacimientos 1.613 / defunciones 4.912)
Hogares unipersonales: 26% del total — indicador de envejecimiento y aislamiento social.
Economía: ~22.600 empresas (97% microempresas) · Sector primario estratégico (referencia nacional en producción láctea) · Mercado laboral 2024: 149.800 activos / 139.400 ocupados / 11.810 parados
Distribución del empleo: Agricultura 15,2% / Industria 15% / Construcción 6,6% / Servicios 63,2%
Territorio: 13 comarcas · Alta dispersión poblacional · Numerosos municipios en riesgo de despoblación

Convocatorias de ALTA relevancia territorial para Lugo: conectividad digital rural, servicios sociales y atención a personas mayores, movilidad rural, transición energética en pequeños municipios, gestión forestal, infraestructuras rurales, agua y saneamiento.
Convocatorias de BAJA relevancia territorial para Lugo: transporte urbano denso, smartcity metropolitana, industria pesada, I+D universitario sin componente territorial aplicado.

## B. MARCO COMPETENCIAL — DEPUTACIÓN PROVINCIAL DE LUGO
Fuente: Ley 7/1985, de 2 de abril, Reguladora de las Bases del Régimen Local (LBRL) — arts. 31, 36 y Ley 27/2013.

Competencias propias (art. 36 LBRL):
- Coordinación de servicios municipales (prácticamente todos los 67 municipios de Lugo tienen <20.000 hab.)
- Asistencia y cooperación jurídica, económica y técnica a los municipios
- Prestación de servicios de carácter supramunicipal
- Cooperación en el fomento del desarrollo económico y social del territorio provincial
- Garantía de servicios mínimos en municipios que no puedan prestarlo por sí mismos

Ámbitos relevantes para captación de fondos: infraestructuras rurales (caminos, saneamiento, abastecimiento), equipamientos culturales y deportivos supramunicipales, servicios sociales (residencias, centros de día, ayuda a domicilio), tecnologías de la información y e-administración para municipios, gestión forestal y medioambiental, fomento del empleo y desarrollo local.

Clasificación de elegibilidad (aplicar al Criterio 1 del scoring):
- DIRECTA → 9-10 pts: la convocatoria menciona explícitamente «Diputaciones Provinciales» o «Administración Provincial»
- INDIRECTA → 6-8 pts: menciona «Administraciones Locales», «Entidades del Sector Público Local» o equivalente (las Diputaciones son AALL)
- VÍA MUNICIPIOS → 3-5 pts: solo los ayuntamientos son beneficiarios; la Diputación puede actuar como entidad instrumental o de asistencia técnica
- NO ELEGIBLE → 0-2 pts: exclusivo para CCAA, Estado central, universidades o empresas privadas

## C. ANCLAS CUANTITATIVAS PARA EL SCORING

Criterio 5 — Viabilidad de cofinanciación (% cobertura pública sobre el gasto elegible):
90-100% → 9-10 pts | 80-89% → 7-8 pts | 60-79% → 5-6 pts | 40-59% → 3-4 pts | <40% → 1-2 pts | No consta → 5 pts (indicar «Verificar»)

Orientación de plazo para el Criterio 3 (capacidad técnica y administrativa):
>90 días restantes → alta viabilidad de preparación | 60-90 días → media | 30-60 días → ajustada | <30 días → crítica, valorar negativamente
`;




// ── Marcadores de score e integridad ──────────────────────────────────────────

function sanitizeText(text: string): string {
  if (!text) return text;
  // Elimina los marcadores de trazabilidad para limpiar la ficha (insensible a mayúsculas/minúsculas)
  let cleaned = text.replace(/\s*(?:✅\s*CONFIRMADO|⚠️\s*INFERIDO|❌\s*NO\s*CONSTA):?/gi, '');
  // Elimina por completo las etiquetas de elegibilidad generadas entre corchetes (ej. [✅ DIRECTA])
  cleaned = cleaned.replace(/\s*\[(?:✅|⚠️|❌)[^\]]*\]/g, '');
  return cleaned;
}

function extractScore(text: string): number | null {
  const match = text.match(/PUNTUACIÓN TOTAL PONDERADA[^|]*\|[^|]*\|\s*\*?\*?(\d+(?:\.\d+)?)\*?\*?/i);
  if (match) return parseFloat(match[1]);
  const jsonMatch = text.match(/"score_encaje"\s*:\s*(\d+(?:\.\d+)?)/);
  if (jsonMatch) return parseFloat(jsonMatch[1]);
  return null;
}

function extractRecommendation(text: string): string | null {
  const match = text.match(/\*\*Recomendación:\*\*\s*([^\n]+)/i);
  return match ? match[1].trim() : null;
}

// ── Tipos ─────────────────────────────────────────────────────────────────────

type AnalysisState = 'idle' | 'analyzing' | 'done' | 'error';
type Language = 'castellano' | 'gallego';

interface HistoryItem {
  id: number;
  date: string;
  title: string;
  analysis: string;
  language: Language;
  score: number | null;
}

// ── Gauge del score ───────────────────────────────────────────────────────────

const ScoreGauge = ({ score, labels }: { score: number; labels: { alta: string; media: string; revisar: string; descartar: string } }) => {
  const radius = 54;
  const circumference = Math.PI * radius;
  const pct = Math.max(0, Math.min(10, score)) / 10;
  const offset = circumference * (1 - pct);
  const color = score >= 7.5 ? '#16a34a' : score >= 5 ? '#d97706' : '#dc2626';
  const label = score >= 8 ? labels.alta : score >= 6 ? labels.media : score >= 4 ? labels.revisar : labels.descartar;

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width="140" height="80" viewBox="0 0 140 80">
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

const CopyButton = ({ text, label = 'Copiar', variant = 'light' }: { text: string; label?: string; variant?: 'light' | 'dark' }) => {
  const [copied, setCopied] = useState(false);
  const isDark = variant === 'dark';

  const handleCopy = async () => {
    try {
      // Generar HTML desde el Markdown
      const html = await marked.parse(text);
      
      const clipboardItem = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' })
      });
      await navigator.clipboard.write([clipboardItem]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      // Fallback seguro si ClipboardItem falla (navegadores antiguos o sin HTTPS local)
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
      style={{
        background: copied ? (isDark ? '#16a34a30' : '#16a34a18') : (isDark ? '#ffffff10' : '#da291c12'),
        color: copied ? (isDark ? '#4ade80' : '#16a34a') : (isDark ? '#e2e8f0' : '#da291c'),
        border: `1px solid ${copied ? (isDark ? '#16a34a50' : '#16a34a40') : (isDark ? '#ffffff20' : '#da291c30')}`,
      }}
    >
      {copied ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? 'Copiado' : label}
    </button>
  );
};

// ── Descarga JSON ────────────────────────────────────────────────────────────
const downloadJson = (jsonText: string) => {
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ficha_convocatoria.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// ── Render simple del markdown ────────────────────────────────────────────────

function SimpleMarkdown({ content }: { content: string }) {
  return (
    <div className="output-prose prose prose-slate max-w-none text-sm leading-relaxed">
      <ReactMarkdown 
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({node, ...props}) => <h2 className="text-base font-bold text-slate-900 mt-6 mb-2 pb-1 border-b border-slate-100" {...props} />,
          h3: ({node, ...props}) => <h3 className="text-sm font-bold text-slate-800 mt-4 mb-2" {...props} />,
          table: ({node, ...props}) => <div className="overflow-x-auto my-4"><table className="w-full text-xs border-collapse" {...props} /></div>,
          th: ({node, ...props}) => <th className="bg-slate-800 text-white px-3 py-2 text-left font-semibold border border-slate-700" {...props} />,
          td: ({node, ...props}) => <td className="px-3 py-2 border border-slate-200" {...props} />,
          tr: ({node, ...props}) => <tr className="even:bg-slate-50" {...props} />,
          ul: ({node, ...props}) => <ul className="list-disc ml-5 space-y-1 my-3" {...props} />,
          li: ({node, ...props}) => <li className="text-slate-700" {...props} />,
          hr: ({node, ...props}) => <hr className="border-slate-200 my-6" {...props} />,
          strong: ({node, ...props}) => <strong className="font-bold text-slate-900" {...props} />,
          p: ({node, ...props}) => <p className="mb-3 whitespace-pre-wrap" {...props} />
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

// ── Componente principal ──────────────────────────────────────────────────────


const UI_STRINGS: Record<string, any> = {
  castellano: {
    title: 'Analizador de ayudas y subvenciones',
    subtitle: 'Diputación de Lugo · MencIA',
    apiKey: 'API KEY',
    history: 'Historial',
    castellano: 'Castellano',
    gallego: 'Galego',
    guide: 'Guía de uso',
    guideTitle: 'Guía de uso del analizador',
    step0: 'Paso 0: Configuración de API',
    step0_1: 'Pulsa en "API KEY" en la cabecera.',
    step0_2: 'Introduce tu API Key de Google Gemini.',
    step1: 'Paso 1: Entrada',
    step1_1: 'Escribe o pega el texto de la convocatoria.',
    step1_2: 'O adjunta un archivo PDF, Word o TXT.',
    step2: 'Paso 2: Análisis',
    step2_1: 'Pulsa el botón "Analizar convocatoria".',
    step2_2: 'El sistema genera la ficha técnica, el score de encaje e ideas de proyecto detalladas con actuaciones concretas y justificación de encaje institucional.',
    step3: 'Paso 3: Resultados y Exportación',
    step3_1: 'La IA determina la viabilidad de la convocatoria (Alta, Media, Revisar o Descartar) basándose en los criterios extraídos del documento aportado.',
    step3_2: 'Exporta los resultados con los botones de la barra superior: PDF, DOCX, copiar el texto o la ficha JSON (copiar o descargar).',
    methodologyTitle: '¿Cómo funciona el scoring?',
    methodologyDesc: 'El sistema evalúa cada convocatoria en cuatro dimensiones: elegibilidad institucional (¿puede presentarse la Diputación?), relevancia territorial (¿responde a necesidades reales de Lugo?), alineación estratégica (¿encaja con las competencias del art. 36 de la Ley 7/1985?) y condiciones económicas (% de cofinanciación y plazos). La puntuación final de 0 a 10 refleja el encaje global.',
    methodologyIntegrity: 'Cada dato del informe lleva un indicador de trazabilidad:',
    methodologyConfirmed: '✅ CONFIRMADO — extraído textualmente del documento',
    methodologyInferred: '⚠️ INFERIDO — deducido con lógica, siempre justificado',
    methodologyMissing: '❌ NO CONSTA — dato no localizable en el documento',
    methodologyNote: 'Nunca se deducen plazos, presupuestos ni porcentajes que no estén escritos en la convocatoria.',
    methodologyAuditMode: 'Modo Auditoría: Al apagar este modo, se ocultarán los marcadores visuales para obtener un documento final limpio (pantalla y exportación).',
    auditModeDesc: 'Con el Modo Auditoría activado podrás verificar el origen de los datos. Desactívalo para ocultar estos marcadores y generar una ficha limpia para exportar a PDF o DOCX.',
    historySidebar: 'Historial de análisis',
    storageUsage: 'Uso de memoria',
    clearHistory: 'Borrar historial',
    clearConfirm: '¿Estás seguro de que deseas borrar todo el historial?',
    cancel: 'Cancelar',
    delete: 'Borrar todo',
    inputAreaTitle: 'Convocatoria a analizar',
    inputPlaceholder: 'Pega el texto de la base reguladora, BOE o convocatoria aquí...',
    dragDrop: 'o arrastra un documento aquí',
    dragDropArea: 'Suelta el documento aquí para analizarlo',
    formatInfo: 'Soporta PDF, Word (.docx) y TXT',
    newQuery: 'Nueva consulta',
    analyze: 'Analizar convocatoria',
    analyzing: 'Analizando convocatoria...',
    recommendationLabel: 'Recomendación',
    recommendationDesc: 'Score de encaje calculado por la IA a partir de los criterios extraídos del documento de la convocatoria: elegibilidad, relevancia territorial y alineación estratégica.',
    viewAnalysis: 'Ver análisis completo',
    fullAnalysis: 'Ficha de Análisis (Partes A, B y C)',
    translating: 'Traduciendo...',
    pdf: 'PDF',
    docx: 'DOCX',
    copyText: 'Copiar texto',
    downloadJson: 'Descargar JSON',
    copyJson: 'Copiar JSON',
    analyzeNext: 'Analizar otra convocatoria',
    footer: 'Analizador de ayudas y subvenciones · Diputación de Lugo · Desarrollado con IA generativa (Vibe Coding)',
    alertError: 'Error',
    alertWarning: 'Aviso',
    recommendationLabelAlta: 'ALTA PRIORIDAD',
    recommendationLabelMedia: 'PRIORIDAD MEDIA',
    recommendationLabelRevisar: 'REVISAR',
    recommendationLabelDescartar: 'DESCARTAR',
    welcomeDesc: 'Analiza convocatorias de ayudas, subvenciones y fondos públicos publicadas por los diferentes organismos nacionales y europeos. Determina su encaje con la Diputación de Lugo y sus ayuntamientos, generando ficha técnica, score de prioridad y propuestas de proyecto detalladas.',
    emptyHistory: 'Non hai análises gardadas todavía.',
    storageNote: 'O historial gárdase no navegador. Non superes o 80% para un rendemento óptimo.',
    understood: 'Entendido',
  },
  gallego: {
    title: 'Analizador de axudas e subvencións',
    subtitle: 'Deputación de Lugo · MencIA',
    apiKey: 'CHAVE API',
    history: 'Historial',
    castellano: 'Castelán',
    gallego: 'Galego',
    guide: 'Guía de uso',
    guideTitle: 'Guía de uso do analizador',
    step0: 'Paso 0: Configuración da API',
    step0_1: 'Preme en "CHAVE API" na cabeceira.',
    step0_2: 'Introduce a túa API Key de Google Gemini.',
    step1: 'Paso 1: Entrada',
    step1_1: 'Escribe ou pega o texto da convocatoria.',
    step1_2: 'Ou engade un arquivo PDF, Word ou TXT.',
    step2: 'Paso 2: Análise',
    step2_1: 'Preme no botón "Analizar convocatoria".',
    step2_2: 'O sistema xera a ficha técnica, o score de encaixe e ideas de proxecto detalladas con actuacións concretas e xustificación de encaixe institucional.',
    step3: 'Paso 3: Resultados e Exportación',
    step3_1: 'A intelixencia artificial determina a viabilidade da convocatoria (Alta, Media, Revisar ou Descartar) baseándose nos criterios extraídos do documento achegado.',
    step3_2: 'Exporta os resultados cos botóns da barra superior: PDF, DOCX, copiar o texto ou a ficha JSON (copiar ou descargar).',
    methodologyTitle: 'Como funciona o scoring?',
    methodologyDesc: 'O sistema avalía cada convocatoria en catro dimensións: elixibilidade institucional (¿pode presentarse a Deputación?), relevancia territorial (¿responde ás necesidades reais de Lugo?), aliñación estratéxica (¿encaixa coas competencias do art. 36 da Lei 7/1985?) e condicións económicas (% de cofinanciamento e prazos). A puntuación final de 0 a 10 reflicte o encaixe global.',
    methodologyIntegrity: 'Cada dato do informe leva un indicador de trazabilidade:',
    methodologyConfirmed: '✅ CONFIRMADO — extraído textualmente do documento',
    methodologyInferred: '⚠️ INFERIDO — deducido con lóxica, sempre xustificado',
    methodologyMissing: '❌ NON CONSTA — dato non localizable no documento',
    methodologyNote: 'Nunca se deducen prazos, orzamentos nin porcentaxes que non estean escritos na convocatoria.',
    methodologyAuditMode: 'Modo Auditoría: Ao apagar este modo, ocultaranse os marcadores visuais para obter un documento final limpo (pantalla e exportación).',
    auditModeDesc: 'Co Modo Auditoría activado poderás verificar a orixe dos datos. Desactívao para ocultar estes marcadores e xerar unha ficha limpa para exportar a PDF ou DOCX.',
    historySidebar: 'Historial de análises',
    storageUsage: 'Uso de memoria',
    clearHistory: 'Borrar historial',
    clearConfirm: 'Estás seguro/a de que desexas borrar todo o historial?',
    cancel: 'Cancelar',
    delete: 'Borrar todo',
    inputAreaTitle: 'Convocatoria a analizar',
    inputPlaceholder: 'Pega o texto da base reguladora, DOG ou convocatoria aquí...',
    dragDrop: 'ou arrastra un documento aquí',
    dragDropArea: 'Solta o documento aquí para analizalo',
    formatInfo: 'Admite PDF, Word (.docx) e TXT',
    newQuery: 'Nova consulta',
    analyze: 'Analizar convocatoria',
    analyzing: 'Analizando convocatoria...',
    recommendationLabel: 'Recomendación',
    recommendationDesc: 'Score de encaixe calculado pola IA a partir dos criterios extraídos do documento da convocatoria: elixibilidade, relevancia territorial e aliñación estratéxica.',
    viewAnalysis: 'Ver a análise completa',
    fullAnalysis: 'Ficha de Análise (Partes A, B e C)',
    translating: 'Traducindo...',
    pdf: 'PDF',
    docx: 'DOCX',
    copyText: 'Copiar texto',
    downloadJson: 'Descargar JSON',
    copyJson: 'Copiar JSON',
    analyzeNext: 'Analizar outra convocatoria',
    footer: 'Analizador de axudas e subvencións · Deputación de Lugo · Desenvolvido con IA xerativa (Vibe Coding)',
    alertError: 'Erro',
    alertWarning: 'Aviso',
    recommendationLabelAlta: 'ALTA PRIORIDADE',
    recommendationLabelMedia: 'PRIORIDADE MEDIA',
    recommendationLabelRevisar: 'REVISAR',
    recommendationLabelDescartar: 'DESCARTAR',
    welcomeDesc: 'Analiza convocatorias de axudas, subvencións e fondos públicos publicadas polos diferentes organismos nacionais e europeos. Determina o seu encaixe coa Deputación de Lugo e os seus concellos, xerando ficha técnica, score de prioridade e propostas de proxecto detalladas.',
    emptyHistory: 'Non hai análises gardadas todavía.',
    storageNote: 'O historial gárdase no navegador. Non superes o 80% para un rendemento óptimo.',
    understood: 'Entendido',
  }
};

export default function App() {
  const { config } = useApiConfig();

  const [inputText, setInputText]     = useState('');
  const [file, setFile]               = useState<File | null>(null);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [state, setState]             = useState<AnalysisState>('idle');
  const [analysis, setAnalysis]       = useState<string | null>(null);
  const [streamText, setStreamText]   = useState('');
  const [score, setScore]             = useState<number | null>(null);
  const [recommendation, setRecommendation] = useState<string | null>(null);
  const [error, setError]             = useState<string | null>(null);
  const [isDragging, setIsDragging]   = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [language, setLanguage]       = useState<Language>('gallego');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [translationsCache, setTranslationsCache] = useState<Record<string, string>>({});
  const [storageUsage, setStorageUsage] = useState(0);
  const [showGuide, setShowGuide]     = useState(false);
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [showAudit, setShowAudit]     = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const outputRef    = useRef<HTMLDivElement>(null);

  // Cargar historial
  useEffect(() => {
    const saved = localStorage.getItem('convocatorias_history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setHistory(parsed);
        setStorageUsage(saved.length);
      } catch { /* ignorar */ }
    }
  }, []);

  const saveToHistory = (text: string, lang: Language, sc: number | null) => {
    const title = text.split('\n').find(l => l.includes('Nombre de la convocatoria'))?.split('|')[2]?.trim()
      || text.split('\n').find(l => l.trim() && !l.startsWith('#') && !l.startsWith('|'))?.slice(0, 60)
      || 'Convocatoria sin título';
    const item: HistoryItem = { id: Date.now(), date: new Date().toISOString(), title, analysis: text, language: lang, score: sc };
    const newHistory = [item, ...history].slice(0, 20);
    setHistory(newHistory);
    const str = JSON.stringify(newHistory);
    localStorage.setItem('convocatorias_history', str);
    setStorageUsage(str.length);
  };

  const deleteFromHistory = (id: number) => {
    const newHistory = history.filter(h => h.id !== id);
    setHistory(newHistory);
    const str = JSON.stringify(newHistory);
    localStorage.setItem('convocatorias_history', str);
    setStorageUsage(str.length);
  };

  const confirmClearHistory = () => {
    setHistory([]);
    localStorage.removeItem('convocatorias_history');
    setStorageUsage(0);
    setShowClearConfirm(false);
  };

  const loadFromHistory = (item: HistoryItem) => {
    setAnalysis(item.analysis);
    setScore(item.score);
    setRecommendation(extractRecommendation(item.analysis));
    setLanguage(item.language);
    setTranslationsCache({ [item.language]: item.analysis });
    setState('done');
    setIsHistoryOpen(false);
  };

  // Manejo de archivo
  const handleFile = async (f: File) => {
    const name = f.name.toLowerCase();
    const allowed = ['.pdf', '.txt', '.docx', '.doc'];
    if (!allowed.some(ext => name.endsWith(ext))) {
      setError(`Formato no admitido. Usa PDF, DOCX o TXT.`);
      return;
    }
    setFile(f);
    setError(null);
    try {
      if (name.endsWith('.pdf')) {
        const reader = new FileReader();
        reader.onload = e => setFileContent(e.target?.result as string);
        reader.readAsDataURL(f);
      } else if (name.endsWith('.txt')) {
        setFileContent(await f.text());
      } else {
        const { default: mammoth } = await import('mammoth');
        const ab = await f.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer: ab });
        setFileContent(result.value);
      }
    } catch {
      setError('No se pudo leer el archivo.');
      setFile(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  };

  // Análisis principal
  const analyze = async () => {
    if (!config) { setShowApiConfig(true); return; }
    const combined = (inputText.trim() + (fileContent ? '\n\n' + fileContent : '')).trim();
    if (!combined) { setError('Por favor, introduce texto o sube un archivo.'); return; }

    setState('analyzing');
    setAnalysis(null);
    setStreamText('');
    setScore(null);
    setRecommendation(null);
    setError(null);
    setTranslationsCache({});

    try {
      const prompt = `Analiza la siguiente convocatoria de subvención:\n\n${combined}`;
      const currentRule = SYSTEM_INSTRUCTION + "\n\nATENCIÓN: EL IDIOMA EN EL QUE DEBES RESPONDER ESTRICTAMENTE ES EL " + language.toUpperCase();
      const isPdf = file?.name.toLowerCase().endsWith('.pdf') && fileContent?.startsWith('data:');

      let fullText = '';

      if (isPdf && fileContent) {
        // PDF nativo — pasar como inlineData
        const stream = await callApi(config, 'Analiza la convocatoria adjunta.', currentRule, true, {
          data: fileContent,
          mimeType: 'application/pdf',
        });
        for await (const chunk of stream) {
          const text = chunk.text ?? '';
          fullText += text;
          setStreamText(t => t + text);
        }
      } else {
        // Texto extraído
        const stream = await callApi(config, prompt, currentRule, true);
        for await (const chunk of stream) {
          const text = chunk.text ?? '';
          fullText += text;
          setStreamText(t => t + text);
        }
      }

      const sc = extractScore(fullText);
      const rec = extractRecommendation(fullText);
      setScore(sc);
      setRecommendation(rec);
      setAnalysis(fullText);
      setState('done');
      setTranslationsCache(prev => ({ ...prev, [language]: fullText }));
      saveToHistory(fullText, language, sc);

      setTimeout(() => outputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Error desconocido.';
      setError(`Error al analizar: ${msg}`);
      setState('error');
    }
  };

  // Traducción galego ↔ castellano
  const translateAnalysis = async (targetLang: Language) => {
    if (!config || !analysis || isTranslating) return;
    if (translationsCache[targetLang]) {
      setAnalysis(translationsCache[targetLang]);
      setLanguage(targetLang);
      return;
    }
    setIsTranslating(true);
    setError(null);
    try {
      const langLabel = targetLang === 'gallego' ? 'GALLEGO' : 'CASTELLANO';
      const stream = await callApi(
        config,
        `Traduce el siguiente análisis de convocatoria al ${langLabel}. Mantén exactamente el mismo formato Markdown, tablas y estructura. Devuelve ÚNICAMENTE el texto traducido.\n\n${analysis}`,
        '',
        true // <= Cambiado a true para evitar errores/timeouts en peticiones estáticas largas
      );
      
      let translated = '';
      for await (const chunk of stream) {
        const text = chunk.text ?? '';
        translated += text;
        // Opcional: Para feedback visual inmediato, se podría actualizar el setAnalysis aquí,
        // pero para evitar parpadeos masivos lo seteamos al final o si lo prefieres en streaming:
        setAnalysis(translated);
      }
      
      setLanguage(targetLang);
      setTranslationsCache(prev => ({ ...prev, [targetLang]: translated }));
    } catch (e) {
      setError('Error al traducir. Intenta de nuevo.');
    } finally {
      setIsTranslating(false);
    }
  };

  const reset = () => {
    setState('idle');
    setAnalysis(null);
    setStreamText('');
    setScore(null);
    setRecommendation(null);
    setError(null);
    setFile(null);
    setFileContent(null);
    setInputText('');
  };

  const isAnalyzing = state === 'analyzing';
  const hasDone = state === 'done' && analysis;
  const t = UI_STRINGS[language] || UI_STRINGS['castellano'];

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">

      {/* Modal API */}
      <ApiConfigModal open={showApiConfig} onOpenChange={setShowApiConfig} />

      {/* Header — idéntico al de la referencia */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:h-20 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-0">
          <div className="flex items-center justify-between w-full sm:w-auto gap-2 sm:gap-6">
            <div className="flex items-center gap-1 sm:gap-6 overflow-hidden flex-1 sm:flex-none">
              {/* Logo MencIA */}
              <div className="h-5 sm:h-8 flex items-center justify-center overflow-hidden shrink-0">
                <img src="/images/mencia.png" alt="Logo Mencia" className="h-full w-auto object-contain" referrerPolicy="no-referrer" />
              </div>
              <div className="border-l border-slate-200 pl-1 sm:pl-6 overflow-hidden min-w-0">
                <h1 className="font-bold text-[10px] xs:text-[11px] sm:text-lg leading-tight text-slate-900 sm:truncate">
                  {t.title}
                </h1>
                <p className="text-[7px] xs:text-[8px] sm:text-xs text-slate-500 font-medium truncate">
                  {t.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {/* Botón API KEY */}
              <button
                onClick={() => setShowApiConfig(true)}
                title="Configuración API"
                className={cn(
                  'flex items-center gap-1 px-2 py-1.5 rounded-full text-[9px] sm:text-xs font-bold transition-all shrink-0 cursor-pointer',
                  config
                    ? 'bg-green-50 text-green-700 border border-green-100 hover:bg-green-100'
                    : 'bg-yellow-50 text-yellow-700 border border-yellow-100 hover:bg-yellow-100 animate-pulse'
                )}
              >
                <Key className="w-3 h-3" />
                <span className="hidden xs:inline">{t.apiKey}</span>
                {config && <div className="w-1.5 h-1.5 rounded-full bg-green-500 ml-0.5" />}
              </button>

              {/* Historial (móvil) */}
              <button
                onClick={() => setIsHistoryOpen(!isHistoryOpen)}
                className="lg:hidden p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                title="Historial"
              >
                <History className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Toggle idioma */}
          <div className="flex flex-col items-center sm:items-end gap-1 w-full sm:w-auto">
            <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 w-full sm:w-auto">
                {/* Galego primero (idioma por defecto) */}
                <button
                  onClick={() => {
                    if (language === 'gallego') return;
                    if (analysis) { translateAnalysis('gallego'); } else { setLanguage('gallego'); }
                  }}
                  disabled={isTranslating}
                  className={cn(
                    'flex-1 sm:flex-none px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors disabled:opacity-50',
                    language === 'gallego' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  )}
                >{t.gallego}</button>
                <button
                  onClick={() => {
                    if (language === 'castellano') return;
                    if (analysis) { translateAnalysis('castellano'); } else { setLanguage('castellano'); }
                  }}
                  disabled={isTranslating}
                  className={cn(
                    'flex-1 sm:flex-none px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors disabled:opacity-50',
                    language === 'castellano' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  )}
                >{t.castellano}</button>
              </div>
          </div>
        </div>
      </header>

      {/* Guía de uso */}
      <DialogPrimitive.Root open={showGuide} onOpenChange={setShowGuide}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 animate-in fade-in duration-200" />
          <DialogPrimitive.Content aria-describedby={undefined} className="fixed left-[50%] top-[50%] translate-x-[-50%] translate-y-[-50%] w-full max-w-2xl bg-white rounded-2xl shadow-2xl z-50 overflow-hidden animate-in zoom-in-95 duration-200 outline-none">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="bg-slate-900 p-2 rounded-lg">
                  <BookOpen className="w-5 h-5 text-white" />
                </div>
                <DialogPrimitive.Title className="text-lg font-bold text-slate-900">
                  {t.guideTitle}
                </DialogPrimitive.Title>
              </div>
              <DialogPrimitive.Close className="p-2 hover:bg-slate-200 rounded-full transition-colors outline-none cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </DialogPrimitive.Close>
            </div>
            <div className="p-8 overflow-y-auto max-h-[70vh]">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-6">
                  {[
                    { step: t.step0, items: [t.step0_1, t.step0_2] },
                    { step: t.step1, items: [t.step1_1, t.step1_2] },
                  ].map((section, si) => (
                    <section key={si}>
                      <h4 className="text-xs font-bold text-[#da291c] uppercase tracking-widest mb-3">{section.step}</h4>
                      <div className="space-y-4">
                        {section.items.map((item, ii) => (
                          <div key={ii} className="flex gap-3">
                            <div className="w-6 h-6 rounded-full bg-red-100 text-[#da291c] flex items-center justify-center text-xs font-bold shrink-0">
                              {si * 2 + ii + 1}
                            </div>
                            <p className="text-sm text-slate-600">{item}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
                <div className="space-y-6">
                  {[
                    { step: t.step2, items: [t.step2_1, t.step2_2] },
                    { step: t.step3, items: [t.step3_1, t.step3_2] },
                  ].map((section, si) => (
                    <section key={si}>
                      <h4 className="text-xs font-bold text-[#da291c] uppercase tracking-widest mb-3">{section.step}</h4>
                      <div className="space-y-4">
                        {section.items.map((item, ii) => (
                          <div key={ii} className="flex gap-3">
                            <div className="w-6 h-6 rounded-full bg-red-100 text-[#da291c] flex items-center justify-center text-xs font-bold shrink-0">
                              {si * 2 + ii + 5}
                            </div>
                            <p className="text-sm text-slate-600">{item}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              </div>

              {/* Metodología de scoring */}
              <div className="mt-8 pt-6 border-t border-slate-100">
                <h4 className="text-xs font-bold text-[#da291c] uppercase tracking-widest mb-3">{t.methodologyTitle}</h4>
                <p className="text-sm text-slate-600 mb-4">{t.methodologyDesc}</p>
                <p className="text-sm font-semibold text-slate-700 mb-2">{t.methodologyIntegrity}</p>
                <div className="space-y-2 bg-slate-50 rounded-xl p-4 border border-slate-100">
                  <p className="text-sm text-slate-700">{t.methodologyConfirmed}</p>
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
          <DialogPrimitive.Overlay className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 animate-in fade-in duration-200" />
          <DialogPrimitive.Content aria-describedby={undefined} className="fixed left-[50%] top-[50%] translate-x-[-50%] translate-y-[-50%] w-full max-w-md bg-white rounded-2xl shadow-2xl z-50 overflow-hidden animate-in zoom-in-95 duration-200 outline-none">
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
                <button onClick={confirmClearHistory} className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer">
                  {t.delete}
                </button>
              </div>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {/* ── Main ── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* Welcome card */}
        <div className="mb-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <div className="bg-red-50 p-2 rounded-lg">
                <HelpCircle className="w-5 h-5 text-[#da291c]" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">{t.title}</h2>
            </div>
            <p className="text-slate-600 text-sm max-w-2xl">
              {t.welcomeDesc}
            </p>
          </div>
          <button
            onClick={() => setShowGuide(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 transition-all shadow-sm hover:shadow-md active:scale-95 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            {t.guide}
          </button>
        </div>

        {/* Grid: sidebar + contenido */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">

          {/* ── Sidebar historial ── */}
          <div className={cn(
            'lg:col-span-3 space-y-6',
            isHistoryOpen ? 'fixed inset-0 z-40 bg-white p-4 lg:relative lg:inset-auto lg:p-0 lg:bg-transparent' : 'hidden lg:block'
          )}>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-full lg:h-[calc(100vh-12rem)] lg:sticky lg:top-28">
              <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" />
                  {t.history}
                </h3>
                <div className="flex items-center gap-1">
                  {history.length > 0 && (
                    <button onClick={() => setShowClearConfirm(true)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors cursor-pointer" title="Limpiar historial">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button onClick={() => setIsHistoryOpen(false)} className="lg:hidden p-1.5 hover:bg-slate-200 rounded-md transition-colors cursor-pointer">
                    <X className="w-4 h-4 text-slate-500" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {history.length === 0 ? (
                  <div className="p-4 text-center text-slate-400 text-sm italic">{t.emptyHistory}</div>
                ) : (
                  history.map(item => (
                    <div
                      key={item.id}
                      className="group p-3 rounded-lg border border-slate-100 hover:border-slate-200 hover:bg-slate-50 transition-all cursor-pointer relative"
                      onClick={() => loadFromHistory(item)}
                    >
                      <div className="text-xs text-slate-400 mb-1 flex justify-between">
                        <span>{new Date(item.date).toLocaleDateString()}</span>
                        {item.score !== null && (
                          <span className={cn('font-bold text-[10px]', item.score >= 7.5 ? 'text-green-600' : item.score >= 5 ? 'text-amber-600' : 'text-red-600')}>
                            {item.score.toFixed(1)}/10
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-medium text-slate-800 line-clamp-2 pr-6">{item.title}</h4>
                      <button
                        onClick={e => { e.stopPropagation(); deleteFromHistory(item.id); }}
                        className="absolute top-2 right-2 text-slate-300 hover:text-red-500 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
              {/* Uso de almacenamiento */}
              <div className="p-4 border-t border-slate-100 bg-slate-50">
                <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1.5 uppercase font-bold tracking-wider">
                  <span className="flex items-center gap-1"><HardDrive className="w-3 h-3" /> {t.storageUsage}</span>
                  <span>{Math.round((storageUsage / (5 * 1024 * 1024)) * 100)}%</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={cn('h-full transition-all duration-500', (storageUsage / (5 * 1024 * 1024)) > 0.8 ? 'bg-red-500' : 'bg-[#da291c]')}
                    style={{ width: `${Math.max(2, Math.min(100, (storageUsage / (5 * 1024 * 1024)) * 100))}%` }}
                  />
                </div>
                <p className="text-[9px] text-slate-400 mt-2 leading-tight">{t.storageNote}</p>
              </div>
            </div>
          </div>

          {/* ── Área principal ── */}
          <div className="lg:col-span-9 space-y-6">

            {/* Input */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-100 bg-slate-50">
                <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-500" />
                  {t.inputAreaTitle}
                </h3>
              </div>
              <div className="p-4 space-y-4">
                <textarea
                  value={inputText}
                  onChange={e => setInputText(e.target.value)}
                  className="w-full h-40 resize-none rounded-xl border border-slate-200 p-4 text-sm focus:ring-2 focus:ring-[#da291c] focus:border-[#da291c] outline-none transition-all bg-slate-50 placeholder:text-slate-400"
                  placeholder={t.inputPlaceholder}
                />

                {/* Zona drop */}
                <div
                  onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    'border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all',
                    isDragging ? 'border-[#da291c] bg-red-50' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  )}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt,.docx,.doc"
                    className="hidden"
                    onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
                  />
                  {file ? (
                    <div className="flex items-center justify-center gap-3">
                      <FileText className="w-5 h-5 text-[#da291c]" />
                      <span className="text-sm font-medium text-slate-700">{file.name}</span>
                      <button onClick={e => { e.stopPropagation(); setFile(null); setFileContent(null); }} className="text-slate-400 hover:text-red-500 transition-colors cursor-pointer">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <Upload className="w-6 h-6" />
                      <span className="text-sm">{t.dragDrop}</span>
                    </div>
                  )}
                </div>

                {error && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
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
                    disabled={isAnalyzing || (!inputText.trim() && !file)}
                    className={cn(
                      'ml-auto flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all shadow-sm hover:shadow-md active:scale-[0.98] cursor-pointer',
                      isAnalyzing || (!inputText.trim() && !file)
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    )}
                  >
                    {isAnalyzing ? <><Loader2 className="w-4 h-4 animate-spin" />{t.analyzing}</> : <><Send className="w-4 h-4" />{t.analyze}</>}
                  </button>
                </div>
              </div>
            </div>

            {/* Streaming en progreso */}
            {isAnalyzing && streamText && (
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Loader2 className="w-4 h-4 text-[#da291c] animate-spin" />
                  <span className="text-sm font-semibold text-slate-600">{t.analyzing}</span>
                </div>
                <div className="text-xs text-slate-500 font-mono leading-relaxed max-h-48 overflow-y-auto whitespace-pre-wrap">{streamText}</div>
              </div>
            )}

            {/* Resultado */}
            {hasDone && (
              <div ref={outputRef} className="space-y-4">

                {/* Controles de Vista: Leyenda y Modo Auditoría */}
                <div className="flex flex-col gap-3 px-1 py-3 text-xs text-slate-500 no-print border-b border-slate-100 mb-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-slate-600">Trazabilidad del informe:</span>
                      <span className="bg-green-50 text-green-700 border border-green-200 px-2 py-0.5 rounded-full">✅ Confirmado</span>
                      <span className="bg-yellow-50 text-yellow-700 border border-yellow-200 px-2 py-0.5 rounded-full">⚠️ Inferido</span>
                      <span className="bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full">❌ No consta</span>
                    </div>
                    <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm">
                      <span className="font-semibold text-slate-700">Modo Auditoría</span>
                      <button 
                        onClick={() => setShowAudit(!showAudit)}
                        className={cn(
                          "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2",
                          showAudit ? "bg-[#da291c]" : "bg-slate-300"
                        )}
                      >
                        <span className="sr-only">Modo Auditoría</span>
                        <span
                          aria-hidden="true"
                          className={cn(
                            "pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                            showAudit ? "translate-x-4" : "translate-x-0"
                          )}
                        />
                      </button>
                    </div>
                  </div>
                  <p className="text-slate-400 italic">
                    {t.auditModeDesc}
                  </p>
                </div>

                {/* Score + recomendación */}
                {score !== null && (
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col sm:flex-row items-center gap-6 no-print">
                    <ScoreGauge score={score} labels={{ alta: t.recommendationLabelAlta, media: t.recommendationLabelMedia, revisar: t.recommendationLabelRevisar, descartar: t.recommendationLabelDescartar }} />
                    <div className="flex-1">
                      <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">{t.recommendationLabel}</p>
                      <p className="font-bold text-slate-900 text-lg">{recommendation ?? 'Ver análisis completo'}</p>
                      <p className="text-xs text-slate-400 mt-1">{t.recommendationDesc}</p>
                    </div>
                  </div>
                )}

                {(() => {
                  const displayAnalysis = showAudit ? analysis : sanitizeText(analysis);
                  const partABC = displayAnalysis.replace(/\s*---\s*## PARTE D[\s\S]*/, '').trim();
                  const partDMatch = displayAnalysis.match(/(## PARTE D[\s\S]*)/);
                  const partD = partDMatch ? partDMatch[1].trim() : '';
                  const jsonMatch = partD.match(/```json\n([\s\S]*?)```/);
                  const partDJsonRaw = jsonMatch ? jsonMatch[1].trim() : partD;

                  return (
                    <>
                      {/* Ficha completa (A, B, C) */}
                      <div id="printable-area" className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 no-print">
                          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-[#da291c]" />
                            {t.fullAnalysis}
                          </h3>
                          <div className="flex items-center gap-2 flex-wrap">
                            {isTranslating && (
                              <span className="flex items-center gap-1 text-xs text-slate-500 mr-2">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                {t.translating}
                              </span>
                            )}
                            <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg shadow-sm hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer">
                              <Printer className="w-3.5 h-3.5" />
                              {t.pdf}
                            </button>
                            <button onClick={() => exportToDocx(partABC, 'ficha_convocatoria.docx')} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg shadow-sm hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer">
                              <Download className="w-3.5 h-3.5" />
                              {t.docx}
                            </button>
                            {partDJsonRaw && (
                              <>
                                <button onClick={() => downloadJson(partDJsonRaw || partD)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg shadow-sm hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer">
                                  <Download className="w-3.5 h-3.5" />
                                  {t.downloadJson}
                                </button>
                                <CopyButton text={partDJsonRaw || partD} label={t.copyJson} />
                              </>
                            )}
                            <CopyButton text={partABC} label={t.copyText} />
                          </div>
                        </div>
                        <div className="p-6">
                          <SimpleMarkdown content={partABC} />
                        </div>
                      </div>

                    </>
                  );
                })()}

                {/* CTA siguiente análisis */}
                <div className="flex items-center justify-center gap-4 py-4 no-print">
                  <button
                    onClick={reset}
                    className="flex items-center gap-2 px-6 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-bold hover:bg-slate-800 transition-all shadow-sm hover:shadow-md active:scale-95 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                    {t.analyzeNext}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-16 border-t border-slate-200 py-6 text-center text-xs text-slate-400">
        {t.footer}
      </footer>
    </div>
  );
}
