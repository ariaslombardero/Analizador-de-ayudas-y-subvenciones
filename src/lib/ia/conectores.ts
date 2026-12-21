// Conectores de IA. Cada uno recibe los documentos y devuelve el JSON de la ficha.
// Los servidores locales y los servicios con la misma API reciben el texto extraído; el esquema se pide y se valida.
// Los servicios externos con API propia están en conectoresExternos.ts.
import { textoParaModelo } from '../documentos';
import { ErrorIa, base, leerJson, pedir, type ModeloIa, type Peticion, type Respuesta } from './comun';
import { generarExterno, listarExterno } from './conectoresExternos';
import { servidorNoAdmitido } from './externos';
import { NOMBRE_PROVEEDOR, origenDe, type ConfigIa } from './tipos';

export { ErrorIa, leerJson, type ModeloIa, type Peticion, type Respuesta } from './comun';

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
  if (!origenDe(base(c))) throw new ErrorIa('La URL del servicio no es válida.');
  const problema = servidorNoAdmitido(c);
  if (problema) throw new ErrorIa(problema);
  // Se mide cuánto tarda cada respuesta: sirve para comparar modelos y ajustes
  const inicio = Date.now();
  const r = await (generarExterno(c, p) ?? (c.proveedor === 'ollama' ? conOllama(c, p) : conCompatible(c, p)));
  return { ...r, segundos: Math.round((Date.now() - inicio) / 100) / 10 };
}

// ---------------------------------------------------------------------------
// Modelos disponibles y prueba de conexión
// ---------------------------------------------------------------------------

export async function listarModelos(c: ConfigIa): Promise<ModeloIa[]> {
  const problema = servidorNoAdmitido(c);
  if (problema) throw new ErrorIa(problema);
  const externos = await listarExterno(c);
  if (externos) return externos;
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
