// Pestañas y formularios de los servicios de IA externos: Gemini, Claude y compatibles con OpenAI.
import type React from 'react';
import { Globe2, Plug, Sparkles } from 'lucide-react';
import { ENDPOINTS_EXTERNOS, MODELOS_EXTERNOS, SERVICIOS_COMPATIBLES } from '../../lib/ia/externos';
import { origenDe, type ConfigIa } from '../../lib/ia/tipos';
import { CampoClave, SelectorModelo, enlace, entrada, etiqueta, nota, tx, type Idioma } from './Campos';

export interface PestanaExterna {
  id: ConfigIa['proveedor'];
  texto: string;
  Icono: React.ElementType;
  inicial: ConfigIa;
}

export const PESTANAS_EXTERNAS: PestanaExterna[] = [
  { id: 'gemini', texto: 'Google Gemini', Icono: Globe2, inicial: { proveedor: 'gemini', modelo: MODELOS_EXTERNOS.gemini!, clave: '' } },
  { id: 'anthropic', texto: 'Claude (Anthropic)', Icono: Sparkles, inicial: { proveedor: 'anthropic', modelo: MODELOS_EXTERNOS.anthropic!, clave: '' } },
  { id: 'compatible', texto: 'Compatible con OpenAI', Icono: Plug, inicial: { proveedor: 'compatible', modelo: '', clave: '', endpoint: ENDPOINTS_EXTERNOS.compatible } },
];

export function PanelExterno({ ia, onCambio, lang }: { ia: ConfigIa; onCambio: (c: ConfigIa) => void; lang: Idioma }) {
  const servicio = SERVICIOS_COMPATIBLES.find((s) => s.endpoint && origenDe(s.endpoint) === origenDe(ia.endpoint || '')) ?? SERVICIOS_COMPATIBLES[SERVICIOS_COMPATIBLES.length - 1];
  return (
    <>
      {ia.proveedor === 'gemini' && (
        <>
          <div>
            <label className={etiqueta}>{tx(lang, 'Clave API (API Key) de Google AI Studio', 'Chave API (API Key) de Google AI Studio')}</label>
            <CampoClave valor={ia.clave || ''} onCambio={(v) => onCambio({ ...ia, clave: v })} placeholder="AIzaSy..." />
          </div>
          {nota(
            tx(
              lang,
              'En el nivel gratuito de la API de Gemini, Google puede usar tus peticiones para mejorar sus productos y someterlas a revisión humana. No subas documentos con datos personales ni información reservada.',
              'No nivel gratuíto da API de Gemini, Google pode usar as túas peticións para mellorar os seus produtos e sometelas a revisión humana. Non subas documentos con datos persoais nin información reservada.'
            ),
            'ambar'
          )}
          <SelectorModelo ia={ia} listo={(ia.clave?.trim().length ?? 0) >= 30} lang={lang} onElegir={(m) => onCambio({ ...ia, modelo: m })} permiteManual={true} />
          {enlace('https://aistudio.google.com/app/apikey', tx(lang, 'Obtener clave en Google AI Studio', 'Obter chave en Google AI Studio'))}
        </>
      )}

      {ia.proveedor === 'anthropic' && (
        <>
          <div>
            <label className={etiqueta}>{tx(lang, 'Clave API (API Key) de Anthropic', 'Chave API (API Key) de Anthropic')}</label>
            <CampoClave valor={ia.clave || ''} onCambio={(v) => onCambio({ ...ia, clave: v })} placeholder="sk-ant-..." />
          </div>
          <SelectorModelo ia={ia} listo={(ia.clave?.trim().length ?? 0) > 20} lang={lang} onElegir={(m) => onCambio({ ...ia, modelo: m })} permiteManual={true} />
          {nota(
            tx(
              lang,
              'Los documentos se procesan en los servidores de Anthropic. Claude Opus es el más preciso; Sonnet y Haiku son más rápidos y baratos.',
              'Os documentos procésanse nos servidores de Anthropic. Claude Opus é o máis preciso; Sonnet e Haiku son máis rápidos e baratos.'
            )
          )}
          {enlace('https://console.anthropic.com/settings/keys', tx(lang, 'Obtener clave en la consola de Anthropic', 'Obter chave na consola de Anthropic'))}
        </>
      )}

      {ia.proveedor === 'compatible' && (
        <>
          <div>
            <label className={etiqueta}>{tx(lang, 'Servicio', 'Servizo')}</label>
            <select
              value={servicio.id}
              onChange={(e) => {
                const s = SERVICIOS_COMPATIBLES.find((x) => x.id === e.target.value)!;
                onCambio({ ...ia, endpoint: s.endpoint, clave: '', modelo: '' });
              }}
              className={entrada}
            >
              {SERVICIOS_COMPATIBLES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={etiqueta}>{tx(lang, 'URL del servicio', 'URL do servizo')}</label>
            <input
              value={ia.endpoint || ''}
              onChange={(e) => {
                const cambiaOrigen = origenDe(e.target.value) !== origenDe(ia.endpoint || '');
                onCambio({ ...ia, endpoint: e.target.value, ...(cambiaOrigen ? { clave: '' } : {}) });
              }}
              className={`${entrada} font-mono`}
              placeholder="https://…/v1"
            />
          </div>
          <div>
            <label className={etiqueta}>
              {tx(lang, 'Clave API (API Key)', 'Chave API (API Key)')}{' '}
              {origenDe(ia.endpoint || '') && (
                <span className="font-normal text-slate-500">
                  ({tx(lang, 'solo se envía a', 'só se envía a')} {origenDe(ia.endpoint || '')})
                </span>
              )}
            </label>
            <CampoClave valor={ia.clave || ''} onCambio={(v) => onCambio({ ...ia, clave: v })} placeholder="sk-..." />
          </div>
          <SelectorModelo
            ia={ia}
            listo={Boolean(origenDe(ia.endpoint || '')) && Boolean(ia.clave?.trim())}
            lang={lang}
            onElegir={(m) => onCambio({ ...ia, modelo: m })}
            permiteManual={true}
          />
          {nota(
            tx(
              lang,
              'Estos servicios reciben el texto extraído del documento, no el PDF. Algunos no admiten peticiones desde el navegador; si falla la conexión, prueba otro.',
              'Estes servizos reciben o texto extraído do documento, non o PDF. Algúns non admiten peticións desde o navegador; se falla a conexión, proba outro.'
            )
          )}
          {servicio.claves && enlace(servicio.claves, `${tx(lang, 'Obtener clave en', 'Obter chave en')} ${servicio.nombre}`)}
        </>
      )}
    </>
  );
}
