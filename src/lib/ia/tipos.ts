// Proveedores de IA (adaptado del selector de Contrat@). Aquí no hay servidor: el navegador llama directamente
// al proveedor con la clave del usuario, que se guarda solo en este navegador.

export type ProveedorIa = 'gemini' | 'anthropic' | 'compatible' | 'ollama' | 'llamacpp' | 'vllm';

export interface ConfigIa {
  proveedor: ProveedorIa;
  modelo: string;
  clave?: string;
  /** URL base del servicio (compatibles con OpenAI y servidores locales). */
  endpoint?: string;
}

export const ENDPOINTS_POR_DEFECTO: Record<ProveedorIa, string> = {
  gemini: 'https://generativelanguage.googleapis.com',
  anthropic: 'https://api.anthropic.com',
  compatible: 'https://api.openai.com/v1',
  ollama: 'http://localhost:11434/v1',
  llamacpp: 'http://localhost:8080/v1',
  vllm: 'http://localhost:8000/v1',
};

export const MODELO_POR_DEFECTO: Partial<Record<ProveedorIa, string>> = {
  gemini: 'gemini-flash-latest',
  anthropic: 'claude-opus-5-5',
};

export const SERVICIOS_COMPATIBLES = [
  { id: 'openai', nombre: 'OpenAI', endpoint: 'https://api.openai.com/v1', claves: 'https://platform.openai.com/api-keys' },
  { id: 'mistral', nombre: 'Mistral AI (UE)', endpoint: 'https://api.mistral.ai/v1', claves: 'https://console.mistral.ai/api-keys' },
  { id: 'openrouter', nombre: 'OpenRouter', endpoint: 'https://openrouter.ai/api/v1', claves: 'https://openrouter.ai/keys' },
  { id: 'deepseek', nombre: 'DeepSeek', endpoint: 'https://api.deepseek.com/v1', claves: 'https://platform.deepseek.com/api_keys' },
  { id: 'groq', nombre: 'Groq', endpoint: 'https://api.groq.com/openai/v1', claves: 'https://console.groq.com/keys' },
  { id: 'otro', nombre: 'Otro servicio (URL propia)', endpoint: '', claves: '' },
];

export const SERVIDORES_LOCALES: Array<{ id: ProveedorIa; nombre: string }> = [
  { id: 'ollama', nombre: 'Ollama' },
  { id: 'llamacpp', nombre: 'llama.cpp' },
  { id: 'vllm', nombre: 'vLLM' },
];

export const esLocal = (p: ProveedorIa) => p === 'ollama' || p === 'llamacpp' || p === 'vllm';

export const NOMBRE_PROVEEDOR: Record<ProveedorIa, string> = {
  gemini: 'Gemini',
  anthropic: 'Claude',
  compatible: 'Compatible con OpenAI',
  ollama: 'Ollama',
  llamacpp: 'llama.cpp',
  vllm: 'vLLM',
};

/** ¿Lee el modelo el PDF directamente? Los demás reciben el texto extraído. */
export const leePdf = (p: ProveedorIa) => p === 'gemini' || p === 'anthropic';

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
  if (c.proveedor === 'anthropic') return 'API de Anthropic';
  if (c.proveedor === 'gemini') return 'API de Google Gemini';
  const base = (c.endpoint || ENDPOINTS_POR_DEFECTO[c.proveedor]).replace(/\/+$/, '');
  return `${NOMBRE_PROVEEDOR[c.proveedor]} en ${origenDe(base) || base}`;
}
