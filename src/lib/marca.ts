// Marca común del Word y el PDF: colores, logotipo y textos de la banda y el pie. La identidad está en src/marca.
import { MARCA } from '../marca';

export const ACENTO_OSCURO = MARCA.documento.oscuro;
export const ACENTO = MARCA.documento.acento;
export const ACENTO_SUAVE = MARCA.documento.suave; // texto secundario sobre la banda de color
export const OSCURO = '0F172A';
export const GRIS = '64748B';

export interface Logo {
  bytes: Uint8Array;
  /** Alto / ancho. */
  proporcion: number;
}

/** Logotipo de la cabecera: el SVG de /public convertido a PNG con el canvas del navegador. Fuera del navegador, null. */
export async function cargarLogo(ancho = 1400): Promise<Logo | null> {
  try {
    if (typeof Image === 'undefined' || typeof document === 'undefined') return null;
    const img = new Image();
    img.src = MARCA.logo;
    await img.decode();
    const proporcion = img.naturalHeight / img.naturalWidth;
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = Math.round(ancho * proporcion);
    lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, 'image/png'));
    if (!blob) return null;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), proporcion };
  } catch {
    // Sin logotipo el documento sale igual, con el nombre de la marca escrito
    return null;
  }
}

export type IdiomaDoc = 'castellano' | 'gallego';

/** `subtitulo`: lo que va en la banda bajo el título (por defecto, el de la ficha completa). */
export const textosDocumento = (idioma: IdiomaDoc | undefined, titulo?: string, subtitulo?: string) => {
  const gl = idioma === 'gallego';
  const fecha = new Date().toLocaleDateString(gl ? 'gl-ES' : 'es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  return {
    gl,
    titulo: titulo?.trim() || (gl ? 'Análise de convocatoria' : 'Análisis de convocatoria'),
    aplicacion: gl ? 'ANALIZADOR DE AXUDAS E SUBVENCIÓNS' : 'ANALIZADOR DE AYUDAS Y SUBVENCIONES',
    pieBanda: `${subtitulo ?? (gl ? 'Ficha técnica, avaliación de encaixe e ideas de proxecto' : 'Ficha técnica, evaluación de encaje e ideas de proyecto')}  ·  ${fecha}`,
    piePagina: gl ? `Analizador de axudas e subvencións · ${MARCA.nombre} · Páxina` : `Analizador de ayudas y subvenciones · ${MARCA.nombre} · Página`,
  };
};
