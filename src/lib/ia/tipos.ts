// Proveedores de IA. Aquí no hay servidor: el navegador llama directamente al proveedor con la clave del usuario,
// que se guarda solo en este navegador.
import { ENDPOINTS_EXTERNOS, MODELOS_EXTERNOS, NOMBRES_EXTERNOS, destinoExterno, type ProveedorExterno } from './externos';

export { leePdf } from './externos';

export type ProveedorLocal = 'ollama' | 'llamacpp' | 'vllm';
export type ProveedorIa = ProveedorExterno | ProveedorLocal;

export interface ConfigIa {
  proveedor: ProveedorIa;
  modelo: string;
  clave?: string;
  /** URL base del servicio o del servidor local. */
  endpoint?: string;
}

export const ENDPOINTS_POR_DEFECTO: Record<ProveedorIa, string> = {
  ...ENDPOINTS_EXTERNOS,
  ollama: 'http://localhost:11434/v1',
  llamacpp: 'http://localhost:8080/v1',
  vllm: 'http://localhost:8000/v1',
};

export const MODELO_POR_DEFECTO: Partial<Record<ProveedorIa, string>> = MODELOS_EXTERNOS;

export const SERVIDORES_LOCALES: Array<{ id: ProveedorLocal; nombre: string }> = [
  { id: 'ollama', nombre: 'Ollama' },
  { id: 'llamacpp', nombre: 'llama.cpp' },
  { id: 'vllm', nombre: 'vLLM' },
];

export const esLocal = (p: ProveedorIa) => p === 'ollama' || p === 'llamacpp' || p === 'vllm';

export const NOMBRE_PROVEEDOR: Record<ProveedorIa, string> = {
  ...NOMBRES_EXTERNOS,
  ollama: 'Ollama',
  llamacpp: 'llama.cpp',
  vllm: 'vLLM',
};

/** Origen (esquema + host + puerto) de una URL http(s), o cadena vacía si no es válida. */
export function origenDe(url: string): string {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : '';
  } catch {
    return '';
  }
}

/** Dónde se procesa el documento, para decírselo al usuario. */
export function destinoDe(c: ConfigIa): string {
  const externo = destinoExterno(c.proveedor);
  if (externo) return externo;
  const base = (c.endpoint || ENDPOINTS_POR_DEFECTO[c.proveedor]).replace(/\/+$/, '');
  return `${NOMBRE_PROVEEDOR[c.proveedor]} en ${origenDe(base) || base}`;
}
