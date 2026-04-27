import { GoogleGenAI } from '@google/genai';
import { ApiConfig } from '../context/ApiConfigContext';

/**
 * Llamada a Gemini (streaming o no-streaming), con soporte opcional de PDF inline.
 */
async function callGemini(
  config: ApiConfig,
  prompt: string,
  systemInstruction: string,
  isStream: boolean,
  fileData?: { data: string; mimeType: string }
): Promise<any> {
  const ai = new GoogleGenAI({ apiKey: config.apiKey! });
  const contents: any = { parts: [{ text: prompt }] };

  if (fileData) {
    contents.parts.push({
      inlineData: {
        mimeType: fileData.mimeType,
        data: fileData.data.split(',')[1],
      },
    });
  }

  if (isStream) {
    return await ai.models.generateContentStream({
      model: config.model,
      contents,
      config: { systemInstruction, temperature: 0.4 },
    });
  } else {
    return await ai.models.generateContent({
      model: config.model,
      contents,
      config: { systemInstruction, temperature: 0.4 },
    });
  }
}

/**
 * Llamada a modelo local (Ollama / llama.cpp / vLLM) via OpenAI-compatible API.
 * Devuelve un objeto con la misma interfaz que Gemini para compatibilidad con App.tsx.
 */
async function callLocal(
  config: ApiConfig,
  prompt: string,
  systemInstruction: string,
  isStream: boolean
): Promise<any> {
  const endpoint = (config.endpoint || 'http://localhost:11434').replace(/\/$/, '');
  const url = `${endpoint}/v1/chat/completions`;

  const messages = [
    ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
    { role: 'user', content: prompt },
  ];

  const body = JSON.stringify({
    model: config.model,
    messages,
    temperature: 0.4,
    stream: isStream,
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Error del modelo local (${response.status}): ${err}`);
  }

  if (!isStream) {
    // No-stream: devuelve objeto con .text para compatibilidad
    const data = await response.json();
    const text = data.choices?.[0]?.message?.content ?? '';
    return { text };
  }

  // Stream: devuelve un AsyncIterable<{ text: string }> compatible con Gemini
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();

  async function* generateChunks() {
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const raw = line.slice(6).trim();
        if (raw === '[DONE]') return;
        try {
          const json = JSON.parse(raw);
          const text = json.choices?.[0]?.delta?.content ?? '';
          if (text) yield { text };
        } catch {
          // ignorar líneas malformadas
        }
      }
    }
  }

  return generateChunks();
}

/**
 * Punto de entrada único. Detecta el proveedor y delega.
 */
export const callApi = async (
  config: ApiConfig,
  prompt: string,
  systemInstruction: string,
  isStream: boolean = true,
  fileData?: { data: string; mimeType: string }
): Promise<any> => {
  if (config.provider === 'gemini') {
    return callGemini(config, prompt, systemInstruction, isStream, fileData);
  } else {
    return callLocal(config, prompt, systemInstruction, isStream);
  }
};
