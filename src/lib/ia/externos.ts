// Servicios de IA externos (por internet) que ofrece la aplicación. Los modelos locales están en tipos.ts, las
// llamadas en conectoresExternos.ts y sus formularios en components/ia/PanelesExternos.tsx.
import type { ConfigIa } from './tipos';

export type ProveedorExterno = 'gemini' | 'anthropic' | 'compatible';

export const NOMBRES_EXTERNOS: Record<ProveedorExterno, string> = {
  gemini: 'Gemini',
  anthropic: 'Claude',
  compatible: 'Compatible con OpenAI',
};

export const ENDPOINTS_EXTERNOS: Record<ProveedorExterno, string> = {
  gemini: 'https://generativelanguage.googleapis.com',
  anthropic: 'https://api.anthropic.com',
  compatible: 'https://api.openai.com/v1',
};

export const MODELOS_EXTERNOS: Partial<Record<ProveedorExterno, string>> = {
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

/** ¿Lee el modelo el PDF directamente? Los demás reciben el texto extraído. */
export const leePdf = (p: string) => p === 'gemini' || p === 'anthropic';

/** Nombre del servicio cuando no hace falta enseñar su dirección. */
export const destinoExterno = (p: string): string | null => (p === 'anthropic' ? 'API de Anthropic' : p === 'gemini' ? 'API de Google Gemini' : null);

/** Motivo por el que no se puede usar un servidor, o null si se admite. Esta versión admite cualquiera. */
export const servidorNoAdmitido = (_c: ConfigIa): string | null => null;

/** Configuración de la versión anterior (solo Gemini, siempre en localStorage), convertida a la actual. */
export function migrarAntigua(): ConfigIa | null {
  const CLAVE_ANTIGUA = 'api_config';
  const v = localStorage.getItem(CLAVE_ANTIGUA);
  if (!v) return null;
  const a = JSON.parse(v);
  localStorage.removeItem(CLAVE_ANTIGUA);
  return a?.provider === 'gemini' && a.apiKey ? { proveedor: 'gemini', modelo: a.model || 'gemini-flash-latest', clave: a.apiKey } : null;
}
