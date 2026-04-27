import React, { useState, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useApiConfig } from '../context/ApiConfigContext';
import { X, Key, ExternalLink, Info, ShieldCheck, Loader2 } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';
import { cn } from '../lib/utils';

// ── Modelos disponibles ────────────────────────────────────────────────────────

const GEMINI_MODELS = [
  { id: 'gemini-3.1-flash-lite-preview', name: 'Gemini 3.1 Flash Lite Preview (Recomendado)' },
  { id: 'gemini-3-flash-preview',        name: 'Gemini 3 Flash Preview' },
  { id: 'gemini-flash-latest',           name: 'Gemini Flash Latest' },
];

// ── Props ──────────────────────────────────────────────────────────────────────

interface ApiConfigModalProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

// ── Componente ─────────────────────────────────────────────────────────────────

export const ApiConfigModal: React.FC<ApiConfigModalProps> = ({ open, onOpenChange }) => {
  const { config, setConfig } = useApiConfig();

  // --- Estado Gemini ---
  const [apiKey, setApiKey]           = useState(config?.provider === 'gemini' ? (config.apiKey ?? '') : '');
  const [geminiModel, setGeminiModel] = useState(
    config?.provider === 'gemini' ? config.model : GEMINI_MODELS[0].id
  );
  const [customGeminiModel, setCustomGeminiModel] = useState('');

  const [showKey, setShowKey]           = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [error, setError]               = useState<string | null>(null);

  // Sync desde config externa (ej. al reabrir el modal)
  useEffect(() => {
    if (!config) return;
    if (config.provider === 'gemini') {
      setApiKey(config.apiKey ?? '');
      setGeminiModel(config.model);
    }
  }, [config]);

  // Modelo definitivo a guardar
  const resolvedGeminiModel = geminiModel === 'custom' ? customGeminiModel : geminiModel;

  const handleSave = async () => {
    setIsValidating(true);
    setError(null);

    try {
      if (!apiKey.trim()) { setError('Introduce una API Key.'); return; }
      if (!resolvedGeminiModel.trim()) { setError('Introduce un nombre de modelo válido.'); return; }
      // Validar clave contra Gemini
      const ai = new GoogleGenAI({ apiKey });
      await ai.models.generateContent({ model: resolvedGeminiModel, contents: 'test' });
      setConfig({ provider: 'gemini', apiKey, model: resolvedGeminiModel });
      onOpenChange?.(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error de conexión.');
    } finally {
      setIsValidating(false);
    }
  };

  const isConfigured = !!config;

  // ── Estilos inline compartidos ──────────────────────────────────────────────
  const inputCls = cn(
    'w-full bg-slate-50 border rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#da291c] focus:border-[#da291c] outline-none transition-all'
  );
  const selectCls = cn(
    'w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#da291c] focus:border-[#da291c] outline-none transition-all'
  );

  return (
    <Dialog.Root open={open !== undefined ? open : !isConfigured} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 animate-in fade-in duration-300" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white p-0 rounded-2xl shadow-2xl z-50 w-[95%] max-w-md max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-300">

          {/* Cabecera */}
          <div className="p-6 border-b border-slate-100 bg-slate-50/50 shrink-0">
            <div className="flex items-center justify-between mb-1">
              <Dialog.Title className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Key className="w-5 h-5 text-[#da291c]" />
                Configuración de API
              </Dialog.Title>
              {onOpenChange && (
                <button
                  onClick={() => onOpenChange(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
            <Dialog.Description className="text-sm text-slate-500">
              Configura tu clave de Google Gemini para que la aplicación pueda funcionar.
            </Dialog.Description>
          </div>

          {/* Cuerpo */}
          <div className="p-6 space-y-4 overflow-y-auto flex-1">

            {/* Banner informativo */}
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex gap-3">
              <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <p className="text-xs text-blue-800 leading-relaxed">
                Tu clave se guarda localmente en tu navegador. Nunca se envía a nuestros servidores ni se comparte con nadie.
              </p>
            </div>

            {/* API Key */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-1">
                API KEY
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={e => { setApiKey(e.target.value); setError(null); }}
                  className={cn(inputCls, error ? 'border-red-500' : 'border-slate-200', 'pr-10')}
                  placeholder="Introduce tu API Key de Google AI Studio"
                />
                {isValidating ? (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 animate-spin" />
                ) : (
                  <Key
                    className={cn(
                      'absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 cursor-pointer transition-colors',
                      error ? 'text-red-500' : 'text-slate-400 hover:text-[#da291c]'
                    )}
                    onMouseEnter={() => setShowKey(true)}
                    onMouseLeave={() => setShowKey(false)}
                  />
                )}
              </div>
            </div>

            {/* Modelo Gemini */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-1">
                MODELO
              </label>
              <select
                value={geminiModel}
                onChange={e => { setGeminiModel(e.target.value); setError(null); }}
                className={selectCls}
              >
                {GEMINI_MODELS.map(m => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
                <option value="custom">Otro (Personalizado)</option>
              </select>
              {geminiModel === 'custom' && (
                <input
                  type="text"
                  value={customGeminiModel}
                  onChange={e => setCustomGeminiModel(e.target.value)}
                  className={cn(inputCls, 'border-slate-200 mt-2 font-mono')}
                  placeholder="ej: gemini-2.5-pro-preview-03-25"
                />
              )}
            </div>

            {/* Enlace AI Studio */}
            <div className="pt-1">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-3">
                <Info className="w-3.5 h-3.5 text-[#da291c]" />
                ¿Cómo obtener una API Key gratuita?
              </h4>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors group"
              >
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-slate-900">Google AI Studio</span>
                  <span className="text-[10px] text-slate-500">Uso gratuito con límites de velocidad</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#da291c] transition-colors" />
              </a>
            </div>

            {/* Error */}
            {error && (
              <p className="text-xs text-red-500 ml-1">{error}</p>
            )}
          </div>

          {/* Footer */}
          <div className="p-6 bg-slate-50 border-t border-slate-100 shrink-0 space-y-3">
            <button
              onClick={handleSave}
              disabled={isValidating || !apiKey.trim()}
              className="w-full bg-slate-900 text-white rounded-xl py-3 font-bold hover:bg-slate-800 transition-all shadow-sm hover:shadow-md active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isValidating && <Loader2 className="w-4 h-4 animate-spin" />}
              {isValidating ? 'Validando conexión...' : 'Guardar configuración'}
            </button>
            {isConfigured && (
              <button
                onClick={() => {
                  setConfig(null);
                  setApiKey('');
                  onOpenChange?.(false);
                }}
                className="w-full text-slate-500 text-sm font-medium hover:text-red-600 transition-colors"
              >
                Borrar configuración
              </button>
            )}
          </div>

        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
