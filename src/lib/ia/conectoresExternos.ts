// Conectores de los servicios externos con API propia: Gemini y Claude. Leen el PDF tal cual (ven tablas y
// maquetación) y garantizan el esquema (salida estructurada).
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenAI } from '@google/genai';
import { textoParaModelo } from '../documentos';
import { ErrorIa, leerJson, pedir, type ModeloIa, type Peticion, type Respuesta } from './comun';
import { ENDPOINTS_POR_DEFECTO, type ConfigIa } from './tipos';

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
// Entrada
// ---------------------------------------------------------------------------

/** Genera la ficha con un servicio externo de API propia, o null si el proveedor no es de estos. */
export function generarExterno(c: ConfigIa, p: Peticion): Promise<Respuesta> | null {
  if (c.proveedor === 'gemini') return conGemini(c, p);
  if (c.proveedor === 'anthropic') return conClaude(c, p);
  return null;
}

const EXCLUIDOS_GEMINI = /-(image|tts|audio|embedding|robotics|computer-use|veo|imagen|lyria)|^gemini-2\.0/i;
const ALIAS_GEMINI: Record<string, string> = {
  'gemini-flash-latest': 'Gemini Flash: rápido, recomendado (alias estable)',
  'gemini-pro-latest': 'Gemini Pro: mayor razonamiento (alias estable)',
  'gemini-flash-lite-latest': 'Gemini Flash-Lite: ligero y con más cuota gratuita',
};

/** Modelos disponibles en un servicio externo de API propia, o null si el proveedor no es de estos. */
export async function listarExterno(c: ConfigIa): Promise<ModeloIa[] | null> {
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
  return null;
}
