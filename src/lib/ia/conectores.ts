// Conectores de IA. Cada uno recibe los documentos y devuelve el JSON de la ficha.
// - Gemini y Claude leen el PDF tal cual (ven tablas y maquetación) y garantizan el esquema (salida estructurada).
// - Los compatibles con OpenAI y los servidores locales reciben el texto extraído; el esquema se pide y se valida.
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenAI } from '@google/genai';
import { textoParaModelo, type Documento } from '../documentos';
import { ENDPOINTS_POR_DEFECTO, MODELO_POR_DEFECTO, NOMBRE_PROVEEDOR, esLocal, origenDe, type ConfigIa } from './tipos';

export class ErrorIa extends Error {}

export interface Peticion {
  sistema: string;
  mensaje: string;
  documentos: Documento[];
  esquema: Record<string, unknown>;
  /** Recibe el texto acumulado mientras llega (Gemini y Claude); sirve para enseñar la ficha a medio escribir. */
  alAvanzar?: (texto: string) => void;
}

export interface Respuesta {
  datos: unknown;
  modelo: string;
  /** Texto generado (tokens de salida), si el proveedor lo informa. */
  tokens?: number | null;
  /** Segundos que tardó la respuesta. */
  segundos?: number;
}

const base = (c: ConfigIa) => (c.endpoint || ENDPOINTS_POR_DEFECTO[c.proveedor]).replace(/\/+$/, '');

/** Quita las vallas ```json que añaden algunos modelos y lee el JSON. */
export function leerJson(texto: string): unknown {
  const limpio = texto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(limpio);
  } catch {
    const i = limpio.indexOf('{');
    const j = limpio.lastIndexOf('}');
    if (i >= 0 && j > i) return JSON.parse(limpio.slice(i, j + 1));
    throw new ErrorIa('El modelo no devolvió un JSON válido. Prueba otra vez o elige otro modelo.');
  }
}

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------

/** El esquema sin las descripciones de los campos: Gemini limita la complejidad del esquema y esas explicaciones ya van en el prompt. */
export function sinDescripciones(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(sinDescripciones);
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'description').map(([k, v]) => [k, sinDescripciones(v)]));
  return x;
}

/** Gemini rechaza los esquemas que, para él, tienen «demasiados estados». */
export const esquemaDemasiadoGrande = (msg: string) => /too many states|schema.*(too (large|complex)|complex)|nesting depth/i.test(msg);

/**
 * Para extraer datos, el razonamiento previo de Gemini apenas aporta y hace esperar: se reduce al mínimo útil.
 * Gemini 3 usa niveles; la familia 2.5 Flash, un presupuesto (0 = sin razonar). Otros modelos, sin tocar.
 */
export function pensamientoGemini(modelo: string): Record<string, unknown> | null {
  const m = modelo.toLowerCase();
  if (/gemini-3|latest/.test(m)) return { thinkingLevel: 'LOW' };
  if (/gemini-2\.5-flash/.test(m)) return { thinkingBudget: 0 };
  return null;
}

/** Modelos que han rechazado el esquema en esta sesión: van directos al modo JSON, sin el intento fallido. */
const sinEsquema = new Set<string>();

async function conGemini(c: ConfigIa, p: Peticion): Promise<Respuesta> {
  if (!c.clave) throw new ErrorIa('Falta la clave de Google Gemini.');
  if (sinEsquema.has(c.modelo)) return conGeminiModo(c, p, 'json');
  try {
    return await conGeminiModo(c, p, 'esquema');
  } catch (e: any) {
    // Si el esquema es demasiado complejo para Gemini, se pide JSON libre con el esquema en el mensaje y se valida
    // después (como con los servicios compatibles con OpenAI). Las citas se comprueban igual.
    if (e instanceof ErrorIa && (e as any).esquema) {
      sinEsquema.add(c.modelo);
      return conGeminiModo(c, p, 'json');
    }
    throw e;
  }
}

async function conGeminiModo(c: ConfigIa, p: Peticion, modo: 'esquema' | 'json', conPensamientoReducido = true): Promise<Respuesta> {
  const partes: any[] = [];
  for (const d of p.documentos) {
    if (d.tipo === 'pdf' && d.base64) partes.push({ inlineData: { mimeType: 'application/pdf', data: d.base64 } });
    else partes.push({ text: textoParaModelo([d]) });
  }
  partes.push({
    text: modo === 'esquema' ? p.mensaje : `${p.mensaje}\n\nResponde SOLO con un objeto JSON que cumpla este esquema (todos los campos son obligatorios):\n${JSON.stringify(p.esquema)}`,
  });
  const pensar = conPensamientoReducido ? pensamientoGemini(c.modelo) : null;
  try {
    // En streaming: el resultado es el mismo, pero la ficha se puede enseñar mientras llega
    const flujo = await new GoogleGenAI({ apiKey: c.clave! }).models.generateContentStream({
      model: c.modelo,
      contents: [{ role: 'user', parts: partes }],
      config: {
        systemInstruction: p.sistema,
        temperature: 0.1,
        maxOutputTokens: 32768,
        responseMimeType: 'application/json',
        ...(modo === 'esquema' ? { responseJsonSchema: sinDescripciones(p.esquema) } : {}),
        ...(pensar ? { thinkingConfig: pensar } : {}),
      },
    });
    let texto = '';
    let fin: string | undefined;
    let tokens: number | null = null;
    for await (const trozo of flujo) {
      texto += trozo.text ?? '';
      fin = trozo.candidates?.[0]?.finishReason ?? fin;
      tokens = trozo.usageMetadata?.candidatesTokenCount ?? tokens;
      p.alAvanzar?.(texto);
    }
    if (fin === 'MAX_TOKENS') throw new ErrorIa('La respuesta de Gemini se cortó por longitud. Prueba con menos documentos o con otro modelo.');
    if (fin && fin !== 'STOP') throw new ErrorIa(`Gemini no terminó la respuesta (${fin}).`);
    return { datos: leerJson(texto), modelo: c.modelo, tokens };
  } catch (e: any) {
    if (e instanceof ErrorIa) throw e;
    const msg = String(e?.message || e);
    // Un modelo que no admite el ajuste de razonamiento: se repite sin él
    if (pensar && /thinking/i.test(msg)) return conGeminiModo(c, p, modo, false);
    if (/API key not valid|API_KEY_INVALID/i.test(msg)) throw new ErrorIa('La clave de Google Gemini no es válida.');
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) throw new ErrorIa('Se ha superado la cuota de Gemini. Espera un minuto o usa otro modelo.');
    if (modo === 'esquema' && esquemaDemasiadoGrande(msg)) {
      const err = new ErrorIa('El esquema es demasiado complejo para Gemini.');
      (err as any).esquema = true;
      throw err;
    }
    throw new ErrorIa(`Error de Google Gemini: ${msg.slice(0, 300)}`);
  }
}

// ---------------------------------------------------------------------------
// Claude
// ---------------------------------------------------------------------------

function clienteAnthropic(c: ConfigIa) {
  if (!c.clave) throw new ErrorIa('Falta la clave de Anthropic.');
  // La clave es del propio usuario y no sale de su navegador salvo hacia la API de Anthropic.
  return new Anthropic({ apiKey: c.clave, dangerouslyAllowBrowser: true });
}

function errorAnthropic(e: unknown): never {
  if (e instanceof ErrorIa) throw e;
  if (e instanceof Anthropic.AuthenticationError) throw new ErrorIa('La clave de la API de Anthropic no es válida o falta.');
  if (e instanceof Anthropic.NotFoundError) throw new ErrorIa('El modelo indicado no existe en la API de Anthropic.');
  if (e instanceof Anthropic.RateLimitError) throw new ErrorIa('Se ha superado el límite de peticiones de la API de Anthropic. Prueba en un minuto.');
  if (e instanceof Anthropic.BadRequestError) throw new ErrorIa(`La API de Anthropic rechazó la petición: ${e.message.slice(0, 300)}`);
  if (e instanceof Anthropic.APIConnectionError) throw new ErrorIa('No se puede conectar con la API de Anthropic.');
  if (e instanceof Anthropic.APIError) throw new ErrorIa(`Error de la API de Anthropic (${e.status}): ${e.message.slice(0, 300)}`);
  throw e;
}

/** Modelos con reintento automático en otro modelo si declinan por un falso positivo de seguridad. */
const CON_FALLBACK = /^claude-(opus-5|sonnet-5-5|fable-5)/;

async function conClaude(c: ConfigIa, p: Peticion): Promise<Respuesta> {
  const contenido: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const d of p.documentos) {
    if (d.tipo === 'pdf' && d.base64) {
      contenido.push({ type: 'document', title: d.nombre, source: { type: 'base64', media_type: 'application/pdf', data: d.base64 } });
    } else {
      contenido.push({ type: 'document', title: d.nombre, source: { type: 'text', media_type: 'text/plain', data: textoParaModelo([d]) } });
    }
  }
  contenido.push({ type: 'text', text: p.mensaje });
  try {
    const conFallback = CON_FALLBACK.test(c.modelo);
    const flujo = clienteAnthropic(c).beta.messages.stream({
      model: c.modelo,
      max_tokens: 64000,
      ...(conFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      output_config: { effort: 'high', format: { type: 'json_schema', schema: p.esquema } },
      system: p.sistema,
      messages: [{ role: 'user', content: contenido }],
    });
    if (p.alAvanzar) {
      let acumulado = '';
      flujo.on('text', (delta) => {
        acumulado += delta;
        p.alAvanzar!(acumulado);
      });
    }
    const r = await flujo.finalMessage();
    if (r.stop_reason === 'refusal') throw new ErrorIa('El modelo no ha querido analizar este documento.');
    if (r.stop_reason === 'max_tokens') throw new ErrorIa('La respuesta de Claude se cortó por longitud. Prueba con menos documentos.');
    const texto = r.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('');
    return { datos: leerJson(texto), modelo: r.model, tokens: r.usage?.output_tokens ?? null };
  } catch (e) {
    errorAnthropic(e);
  }
}

// ---------------------------------------------------------------------------
// Compatibles con OpenAI y servidores locales
// ---------------------------------------------------------------------------

async function pedir(url: string, init: RequestInit, servicio: string): Promise<any> {
  let r: Response;
  try {
    r = await fetch(url, init);
  } catch {
    throw new ErrorIa(
      `No se puede conectar con ${servicio} (${origenDe(url) || url}). Si es un servidor local, comprueba que está en marcha y que admite peticiones desde el navegador (en Ollama, variable OLLAMA_ORIGINS).`
    );
  }
  if (!r.ok) {
    const cuerpo = await r.text();
    let detalle = cuerpo.slice(0, 300);
    try {
      detalle = JSON.parse(cuerpo)?.error?.message || JSON.parse(cuerpo)?.error || detalle;
    } catch {
      // respuesta no JSON
    }
    const e = new ErrorIa(`${servicio} respondió ${r.status}: ${detalle}`);
    (e as any).estado = r.status;
    throw e;
  }
  return r.json();
}

function mensajeConTexto(p: Peticion): string {
  return `${textoParaModelo(p.documentos)}\n\n${p.mensaje}\n\nResponde SOLO con un objeto JSON que cumpla este esquema:\n${JSON.stringify(p.esquema)}`;
}

async function conCompatible(c: ConfigIa, p: Peticion): Promise<Respuesta> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (c.clave) headers.Authorization = `Bearer ${c.clave}`;
  const cuerpo = (formato: unknown) =>
    JSON.stringify({
      model: c.modelo,
      temperature: 0.1,
      messages: [
        { role: 'system', content: p.sistema },
        { role: 'user', content: mensajeConTexto(p) },
      ],
      response_format: formato,
    });
  const servicio = NOMBRE_PROVEEDOR[c.proveedor];
  let datos: any;
  try {
    datos = await pedir(`${base(c)}/chat/completions`, { method: 'POST', headers, body: cuerpo({ type: 'json_schema', json_schema: { name: 'ficha', schema: p.esquema, strict: true } }) }, servicio);
  } catch (e: any) {
    // Algunos servicios no admiten esquemas: se pide JSON libre y se valida después
    if (e?.estado !== 400 && e?.estado !== 422) throw e;
    datos = await pedir(`${base(c)}/chat/completions`, { method: 'POST', headers, body: cuerpo({ type: 'json_object' }) }, servicio);
  }
  const eleccion = datos?.choices?.[0];
  if (eleccion?.finish_reason === 'length') throw new ErrorIa('La respuesta se cortó por longitud. Prueba con menos documentos o con un modelo de más contexto.');
  return { datos: leerJson(String(eleccion?.message?.content || '')), modelo: datos?.model || c.modelo, tokens: datos?.usage?.completion_tokens ?? null };
}

/** Ollama por su API propia: admite el esquema en `format` y una ventana de contexto mayor. */
async function conOllama(c: ConfigIa, p: Peticion): Promise<Respuesta> {
  const raiz = base(c).replace(/\/v1$/, '');
  const datos = await pedir(
    `${raiz}/api/chat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(c.clave ? { Authorization: `Bearer ${c.clave}` } : {}) },
      body: JSON.stringify({
        model: c.modelo,
        stream: false,
        format: p.esquema,
        options: { temperature: 0.1, num_ctx: 65536 },
        messages: [
          { role: 'system', content: p.sistema },
          { role: 'user', content: mensajeConTexto(p) },
        ],
      }),
    },
    'Ollama'
  );
  if (datos?.done_reason === 'length') throw new ErrorIa('La respuesta de Ollama se cortó por longitud.');
  return { datos: leerJson(String(datos?.message?.content || '')), modelo: c.modelo, tokens: datos?.eval_count ?? null };
}

// ---------------------------------------------------------------------------
// Entrada única
// ---------------------------------------------------------------------------

export async function generarJson(c: ConfigIa | null, p: Peticion): Promise<Respuesta> {
  if (!c) throw new ErrorIa('No hay ningún proveedor de IA configurado.');
  if (!c.modelo) throw new ErrorIa('Indica el modelo de IA.');
  if (!esLocal(c.proveedor) && c.proveedor === 'compatible' && !origenDe(base(c))) throw new ErrorIa('La URL del servicio no es válida.');
  // Se mide cuánto tarda cada respuesta: sirve para comparar modelos y ajustes
  const inicio = Date.now();
  const r = await (c.proveedor === 'gemini' ? conGemini(c, p) : c.proveedor === 'anthropic' ? conClaude(c, p) : c.proveedor === 'ollama' ? conOllama(c, p) : conCompatible(c, p));
  return { ...r, segundos: Math.round((Date.now() - inicio) / 100) / 10 };
}

// ---------------------------------------------------------------------------
// Modelos disponibles y prueba de conexión
// ---------------------------------------------------------------------------

export interface ModeloIa {
  id: string;
  nombre: string;
}

const EXCLUIDOS_GEMINI = /-(image|tts|audio|embedding|robotics|computer-use|veo|imagen|lyria)|^gemini-2\.0/i;
const ALIAS_GEMINI: Record<string, string> = {
  'gemini-flash-latest': 'Gemini Flash: rápido, recomendado (alias estable)',
  'gemini-pro-latest': 'Gemini Pro: mayor razonamiento (alias estable)',
  'gemini-flash-lite-latest': 'Gemini Flash-Lite: ligero y con más cuota gratuita',
};

export async function listarModelos(c: ConfigIa): Promise<ModeloIa[]> {
  if (c.proveedor === 'anthropic') {
    try {
      const modelos: ModeloIa[] = [];
      for await (const m of clienteAnthropic(c).models.list()) modelos.push({ id: m.id, nombre: `${m.display_name} (${m.id})` });
      return modelos;
    } catch (e) {
      errorAnthropic(e);
    }
  }
  if (c.proveedor === 'gemini') {
    if (!c.clave) return [];
    const datos = await pedir(`${ENDPOINTS_POR_DEFECTO.gemini}/v1beta/models?pageSize=200`, { headers: { 'x-goog-api-key': c.clave } }, 'Google Gemini');
    const orden = Object.keys(ALIAS_GEMINI);
    return (datos.models || [])
      .filter((m: any) => {
        const id = String(m.name || '').replace('models/', '');
        return id.startsWith('gemini-') && (m.supportedGenerationMethods || []).includes('generateContent') && !EXCLUIDOS_GEMINI.test(id);
      })
      .map((m: any) => {
        const id = m.name.replace('models/', '');
        return { id, nombre: ALIAS_GEMINI[id] || `${m.displayName || id} (${id})` };
      })
      .sort((a: ModeloIa, b: ModeloIa) => {
        const ia = orden.indexOf(a.id);
        const ib = orden.indexOf(b.id);
        if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        return b.id.localeCompare(a.id);
      });
  }
  const headers: Record<string, string> = c.clave ? { Authorization: `Bearer ${c.clave}` } : {};
  try {
    const datos = await pedir(`${base(c)}/models`, { headers }, NOMBRE_PROVEEDOR[c.proveedor]);
    const lista = datos.data || datos.models || (Array.isArray(datos) ? datos : []);
    const modelos = (lista as any[]).map((m) => ({ id: m.id || m.name || m.model, nombre: m.id || m.name || m.model })).filter((m) => m.id);
    if (modelos.length) return modelos;
  } catch (e) {
    if (c.proveedor !== 'ollama') throw e;
  }
  if (c.proveedor === 'ollama') {
    const datos = await pedir(`${base(c).replace(/\/v1$/, '')}/api/tags`, {}, 'Ollama');
    return (datos.models || []).map((m: any) => ({ id: m.name, nombre: `${m.name}${m.details?.parameter_size ? ` (${m.details.parameter_size})` : ''}` }));
  }
  return [];
}

/** Prueba la conexión con una petición mínima con salida estructurada (comprueba también que el modelo la admite). */
export async function probarConexion(c: ConfigIa): Promise<void> {
  const esquema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } };
  const r = await generarJson(c, { sistema: 'Responde con {"ok": true}.', mensaje: 'Prueba de conexión.', documentos: [], esquema });
  if (!(r.datos as any)?.ok) throw new ErrorIa('El modelo respondió, pero no con el formato esperado. Elige otro modelo.');
}

export { MODELO_POR_DEFECTO };
