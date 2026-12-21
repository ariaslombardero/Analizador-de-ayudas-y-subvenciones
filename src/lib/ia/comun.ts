// Lo que comparten los conectores de IA: tipos, lectura del JSON y peticiones.
import type { Documento } from '../documentos';
import { ENDPOINTS_POR_DEFECTO, origenDe, type ConfigIa } from './tipos';

export class ErrorIa extends Error {}

export interface Peticion {
  sistema: string;
  mensaje: string;
  documentos: Documento[];
  esquema: Record<string, unknown>;
  /** Recibe el texto acumulado mientras llega (si el conector lo admite); sirve para enseñar la ficha a medio escribir. */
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

export interface ModeloIa {
  id: string;
  nombre: string;
}

export const base = (c: ConfigIa) => (c.endpoint || ENDPOINTS_POR_DEFECTO[c.proveedor]).replace(/\/+$/, '');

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

export async function pedir(url: string, init: RequestInit, servicio: string): Promise<any> {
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
