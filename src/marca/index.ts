// Marca de la aplicación: todo lo que cambia con la identidad (logotipo, colores, enlaces y textos) está en esta
// carpeta. Los colores de la pantalla, en marca.css; el pie de página, en Pie.tsx. El icono, en index.html.

type PorIdioma = Record<'castellano' | 'gallego', string>;

export const MARCA = {
  /** Nombre corto: propiedades de los documentos, su pie y el texto que sale si no se puede cargar el logotipo. */
  nombre: 'Arias Lombardero',
  enlace: 'https://ariaslombardero.es/',
  logo: '/brand/logo.svg',
  logoAlt: 'Arias Lombardero · Aplicaciones',
  /** Alto del logotipo en la cabecera (móvil, tableta y escritorio). */
  logoClase: 'h-[18px] min-[400px]:h-[22px] sm:h-[34px]',
  subtitulo: { castellano: 'Proyecto personal · Demo pública', gallego: 'Proxecto persoal · Demo pública' } as PorIdioma,
  /** Colores del Word y el PDF (hexadecimal sin #). */
  documento: {
    oscuro: '1E3A8A', // banda de título, títulos y cabeceras de tabla
    acento: '1D4ED8', // filetes y enlaces
    suave: 'DBEAFE', // texto secundario sobre la banda
  },
  /** Textos que dependen de los proveedores de IA que ofrece esta versión. */
  ia: {
    guia: {
      castellano:
        'Pulsa «Configurar IA» en la cabecera y elige Gemini, Claude, un servicio compatible con OpenAI o un modelo local. La clave se guarda solo en este navegador. El código es público: puedes comprobar cómo se trata tu clave.',
      gallego:
        'Preme «Configurar IA» na cabeceira e elixe Gemini, Claude, un servizo compatible con OpenAI ou un modelo local. A chave gárdase só neste navegador. O código é público: podes comprobar como se trata a túa chave.',
    } as PorIdioma,
    paso: {
      castellano: 'Elige Gemini, Claude, un servicio compatible con OpenAI o un modelo local, e introduce la clave.',
      gallego: 'Elixe Gemini, Claude, un servizo compatible con OpenAI ou un modelo local, e introduce a chave.',
    } as PorIdioma,
    analizar: {
      castellano: 'Pulsa «Analizar convocatoria». Con Gemini y Claude verás la ficha construirse mientras el modelo lee. Debajo de los detalles verás cuánto tardó y cuánto texto generó.',
      gallego: 'Preme «Analizar convocatoria». Con Gemini e Claude verás a ficha construírse mentres o modelo le. Debaixo dos detalles verás canto tardou e canto texto xerou.',
    } as PorIdioma,
    elegir: {
      castellano: 'Elige el modelo que leerá las convocatorias. Gemini y Claude leen el PDF directamente (tablas incluidas); los demás reciben el texto extraído.',
      gallego: 'Elixe o modelo que lerá as convocatorias. Gemini e Claude len o PDF directamente (táboas incluídas); os demais reciben o texto extraído.',
    } as PorIdioma,
    privacidad: {
      castellano:
        'La clave se guarda solo en este navegador (durante la sesión, salvo que marques «Recordar») y se envía únicamente al proveedor elegido. Esta aplicación no tiene servidor propio. Con Gemini, Claude u otro servicio externo, los documentos se envían a ese proveedor. Para que no salgan de tu equipo, usa un modelo local.',
      gallego:
        'A chave gárdase só neste navegador (durante a sesión, agás que marques «Lembrar») e envíase unicamente ao provedor elixido. Esta aplicación non ten servidor propio. Con Gemini, Claude ou outro servizo externo, os documentos envíanse a ese provedor. Para que non saian do teu equipo, usa un modelo local.',
    } as PorIdioma,
  },
};
