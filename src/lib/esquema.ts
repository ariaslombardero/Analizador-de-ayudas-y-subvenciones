// Esquema de la ficha que devuelve el modelo. El modelo solo extrae datos con su cita y valora lo que
// requiere juicio; la elegibilidad, la puntuación, los días restantes y la recomendación los calcula el código.
//
// Versión 3 (17-11-2026): campos mejor definidos (importes en euros frente a porcentajes, dotación de cada línea,
// extracto frente a convocatoria), tipo de ayuda, tramitación (procedimiento, IVA, pago, puntuación mínima…) y
// beneficiarios como lista de tipos de entidad, para que la elegibilidad se calcule según el perfil de quien usa
// la aplicación. Los campos nuevos son opcionales en el tipo: los análisis guardados antes no los tienen.
//
// 18-11-2026: «actuaciones» (qué se puede hacer con la ayuda, siempre al menos una) separadas de «lineas» (cómo se
// reparte el crédito: dotación, tope y porcentaje por línea o tramo, que no todas las convocatorias tienen).

export type EstadoDato = 'confirmado' | 'inferido' | 'no_consta';

/** Un dato extraído del documento, con su origen. */
export interface Dato {
  valor: string | null;
  estado: EstadoDato;
  /** Fragmento literal del documento del que sale el dato (para comprobarlo). */
  cita: string | null;
  pagina: number | null;
  /** Solo si es inferido: por qué se deduce. */
  razon: string | null;
}

export type CategoriaFondo =
  | 'FEDER' | 'FSE+' | 'FEADER' | 'FEMPA' | 'MRR' | 'Horizonte Europa' | 'LIFE' | 'Interreg' | 'Otro fondo UE'
  | 'Estatal' | 'Autonómico' | 'Provincial' | 'Otro' | 'No consta';

/** Clasificación antigua (versión 2), pensada para una diputación. Se conserva para leer análisis guardados. */
export type CategoriaBeneficiario = 'diputacion_expresa' | 'entidades_locales' | 'agrupaciones' | 'solo_municipios' | 'no_elegible' | 'no_consta';

/** Quién puede solicitar, tal como lo dice la convocatoria. */
export const TIPOS_BENEFICIARIO = [
  'entidades_locales', // «entidades locales», «administraciones locales» o «sector público local», sin más precisión
  'municipios',
  'provincias',
  'islas',
  'comarcas',
  'areas_metropolitanas',
  'mancomunidades',
  'entidades_locales_menores',
  'agrupaciones', // agrupaciones de entidades locales sin personalidad propia
  'consorcios',
  'otras_administraciones', // Estado, comunidades autónomas, organismos públicos no locales
  'universidades',
  'empresas',
  'entidades_sin_animo_de_lucro',
  'personas_fisicas',
  'otros',
] as const;
export type TipoBeneficiario = (typeof TIPOS_BENEFICIARIO)[number];

export const TIPOS_AYUDA = ['porcentaje', 'importe_fijo', 'total', 'reparto', 'no_consta'] as const;
/** porcentaje del gasto · importe fijo · 100 % del gasto · reparto del crédito por criterios · no consta */
export type TipoAyuda = (typeof TIPOS_AYUDA)[number];

export const PROCEDIMIENTOS = ['concurrencia_competitiva', 'concurrencia_no_competitiva', 'orden_de_llegada', 'concesion_directa', 'no_consta'] as const;
export type Procedimiento = (typeof PROCEDIMIENTOS)[number];

export const IVA = ['si', 'no', 'parcial', 'no_consta'] as const;
export type IvaSubvencionable = (typeof IVA)[number];

export interface Valoracion {
  puntos: number; // 0 a 10
  justificacion: string;
}

export interface Linea {
  nombre: string;
  descripcion: string;
  /** Crédito o presupuesto asignado a la línea. */
  dotacion?: Dato;
  intensidad: Dato; // % de ayuda sobre el gasto de la línea
  tope: Dato; // importe máximo por solicitud o proyecto en la línea (euros)
}

export interface TopePorTipo {
  /** Quién, tal como lo dice la convocatoria («diputaciones provinciales, cabildos y consejos insulares»). */
  solicitantes: string;
  tipos: TipoBeneficiario[];
  /** Ayuda mínima que se puede conceder a ese tipo de entidad, en euros. */
  ayuda_minima: Dato;
  /** Ayuda máxima para ese tipo de entidad, en euros. */
  ayuda_maxima: Dato;
}

export interface Criterio {
  criterio: string;
  puntos_maximos: number | null;
  detalle: string | null;
  /**
   * De dónde sale el criterio (01-12-2026): valor = sus puntos («25 puntos»), cita = el nombre con sus puntos tal
   * como aparece en el documento. El código comprueba la cita y que los puntos coinciden. Los análisis anteriores no la tienen.
   */
  fuente?: Dato;
}

export interface Idea {
  titulo: string;
  objetivo: string;
  /** Actuación subvencionable de la convocatoria en la que encaja la idea. */
  encaja_en?: string;
  actuaciones: string[];
  encaje: string;
  beneficios: string;
  /** Quién la solicitaría: la propia entidad, sus municipios, una agrupación… */
  solicitante?: string;
  /** Importe orientativo dentro de los topes de la convocatoria. */
  importe_orientativo?: string;
}

export interface Tramitacion {
  procedimiento: Procedimiento;
  procedimiento_detalle: Dato;
  iva: IvaSubvencionable;
  iva_detalle: Dato;
  /** Forma de pago: anticipo, pagos parciales, garantías. */
  pago: Dato;
  /** Puntuación mínima para ser beneficiario, si la hay. */
  puntuacion_minima: number | null;
  puntuacion_minima_detalle: Dato;
  /** Cuántas solicitudes o proyectos puede presentar cada entidad. */
  solicitudes_por_entidad: Dato;
  /** Individual, en agrupación, ambas. */
  participacion: Dato;
  /** Dónde y cómo se presenta (sede electrónica, registro). */
  presentacion: Dato;
  /** Documentos que hay que presentar con la solicitud. Una entrada por documento. */
  documentacion: Dato[];
  /** Plazo para resolver y sentido del silencio. */
  resolucion: Dato;
}

export interface FichaModelo {
  nombre: Dato;
  organismo: Dato;
  objeto: Dato;
  fondo: { categoria: CategoriaFondo; detalle: Dato };
  /** Qué se puede hacer con la ayuda: tipos de proyecto o actuaciones subvencionables. Siempre al menos una. */
  actuaciones?: Dato[];
  /** Cómo se reparte el crédito: líneas, programas o tramos con su dotación, tope o porcentaje (si los hay). */
  lineas: Linea[];
  gastos_subvencionables: Dato[];
  beneficiarios: {
    /** Versión 2: clasificación pensada para una diputación (análisis antiguos). */
    categoria?: CategoriaBeneficiario;
    /** Versión 3: quién puede solicitar, según la convocatoria. */
    tipos?: TipoBeneficiario[];
    /** Límites de población del solicitante, si los hay (habitantes). */
    poblacion_minima?: number | null;
    poblacion_maxima?: number | null;
    detalle: Dato;
  };
  presupuesto_total: { importe: number | null; detalle: Dato };
  /** Importe máximo de ayuda por solicitud o proyecto, en euros (no un porcentaje). */
  ayuda_maxima: Dato;
  /**
   * Topes distintos según quién solicita (p. ej. diputaciones 50.000-300.000 €, ayuntamientos 25.000-75.000 €).
   * Vacío si los topes son iguales para todos. El código elige el que corresponde al perfil.
   */
  topes_por_tipo?: TopePorTipo[];
  /** Importe mínimo del proyecto o del gasto subvencionable, en euros (no un requisito de población). */
  inversion_minima: Dato;
  cofinanciacion: {
    tipo_ayuda?: TipoAyuda;
    porcentaje_maximo: number | null;
    detalle: Dato;
    aportacion_propia: Dato;
    compatibilidad: Dato;
  };
  criterios_valoracion: Criterio[];
  fechas: {
    /** Fecha de la convocatoria o de su publicación íntegra. */
    publicacion: Dato;
    /** Publicación del extracto en el boletín (BOE, DOG, BOP): suele ser la fecha desde la que cuenta el plazo. */
    extracto?: Dato;
    inicio_solicitud: Dato;
    /** Fecha exacta (AAAA-MM-DD) solo si el documento la escribe; si el plazo se cuenta desde otra fecha, null. */
    fin_solicitud_fecha: string | null;
    fin_solicitud: Dato;
    ejecucion: Dato;
    justificacion: Dato;
  };
  ambito: Dato;
  tramitacion?: Tramitacion;
  requisitos_y_alertas: Dato[];
  referencia: Dato;
  valoracion: {
    relevancia_territorial: Valoracion;
    alineacion_estrategica: Valoracion;
    capacidad_tecnica: Valoracion;
  };
  ideas: Idea[];
}

// ---------------------------------------------------------------------------
// JSON Schema (subconjunto que admiten los proveedores con salida estructurada: sin mínimos ni máximos)
// ---------------------------------------------------------------------------

// `anyOf` con null es la forma de admitir «sin dato» que aceptan todos.
const texto = { type: 'string' };
const textoONulo = { anyOf: [{ type: 'string' }, { type: 'null' }] };
const numeroONulo = { anyOf: [{ type: 'number' }, { type: 'null' }] };
const enteroONulo = { anyOf: [{ type: 'integer' }, { type: 'null' }] };
const enumerado = (valores: readonly string[], description?: string) => ({ type: 'string', enum: [...valores], ...(description ? { description } : {}) });

const datoCon = (description: string) => ({
  type: 'object',
  additionalProperties: false,
  description,
  required: ['valor', 'estado', 'cita', 'pagina', 'razon'],
  properties: {
    valor: { ...textoONulo, description: 'El dato tal como lo dice el documento, resumido si es largo. null si no consta.' },
    estado: { type: 'string', enum: ['confirmado', 'inferido', 'no_consta'] },
    cita: { ...textoONulo, description: 'Fragmento LITERAL y corto (8-20 palabras) del documento que contiene el dato, copiado sin cambiar ni una palabra. null si no consta.' },
    pagina: { ...enteroONulo, description: 'Página del PDF donde está la cita; null si no se sabe.' },
    razon: { ...textoONulo, description: 'Solo si es inferido: por qué se deduce. Si no, null.' },
  },
});
const dato = datoCon('Dato extraído del documento.');

const valoracion = {
  type: 'object',
  additionalProperties: false,
  required: ['puntos', 'justificacion'],
  properties: { puntos: { type: 'number', description: 'De 0 a 10.' }, justificacion: texto },
};

const objeto = (props: Record<string, unknown>, description?: string) => ({
  type: 'object',
  additionalProperties: false,
  ...(description ? { description } : {}),
  required: Object.keys(props),
  properties: props,
});

export const ESQUEMA_FICHA = objeto({
  nombre: dato,
  organismo: dato,
  objeto: dato,
  fondo: objeto({
    categoria: enumerado(['FEDER', 'FSE+', 'FEADER', 'FEMPA', 'MRR', 'Horizonte Europa', 'LIFE', 'Interreg', 'Otro fondo UE', 'Estatal', 'Autonómico', 'Provincial', 'Otro', 'No consta']),
    detalle: dato,
  }),
  actuaciones: {
    type: 'array',
    description: 'Qué se puede hacer con la ayuda: los tipos de proyecto o actuaciones subvencionables, una entrada por cada uno con su cita. Siempre al menos una (si no hay lista, el objeto de la convocatoria).',
    items: dato,
  },
  lineas: {
    type: 'array',
    description: 'Reparto del crédito por líneas, programas, modalidades o tramos con dotación, tope o porcentaje propios. Lista vacía si el crédito no se divide.',
    items: objeto({
      nombre: texto,
      descripcion: texto,
      dotacion: datoCon('Crédito o presupuesto asignado a esta línea, en euros.'),
      intensidad: datoCon('Porcentaje máximo de ayuda sobre el gasto de esta línea.'),
      tope: datoCon('Importe máximo de ayuda por solicitud o proyecto en esta línea, en euros. No la dotación de la línea.'),
    }),
  },
  gastos_subvencionables: { type: 'array', description: 'Una entrada por concepto o partida de gasto, cada una con su cita.', items: dato },
  beneficiarios: objeto({
    tipos: { type: 'array', description: 'Tipos de entidad que pueden solicitar, según la convocatoria.', items: enumerado(TIPOS_BENEFICIARIO) },
    poblacion_minima: { ...numeroONulo, description: 'Población mínima del solicitante en habitantes, si la convocatoria la exige. null si no.' },
    poblacion_maxima: { ...numeroONulo, description: 'Población máxima del solicitante en habitantes, si la convocatoria la limita. null si no.' },
    detalle: dato,
  }),
  presupuesto_total: objeto({ importe: { ...numeroONulo, description: 'Crédito total de la convocatoria en euros, como número.' }, detalle: dato }),
  ayuda_maxima: datoCon('Importe máximo de ayuda por solicitud o proyecto, en EUROS. Si el documento solo da un porcentaje, eso va en cofinanciacion; aquí no_consta.'),
  topes_por_tipo: {
    type: 'array',
    description: 'Solo si la ayuda mínima o máxima cambia según el tipo de entidad que solicita. Una entrada por grupo. Lista vacía si los topes son iguales para todos.',
    items: objeto({
      solicitantes: texto,
      tipos: { type: 'array', items: enumerado(TIPOS_BENEFICIARIO) },
      ayuda_minima: datoCon('Ayuda mínima para este grupo, en euros.'),
      ayuda_maxima: datoCon('Ayuda máxima para este grupo, en euros.'),
    }),
  },
  inversion_minima: datoCon('Importe mínimo del proyecto o del gasto subvencionable, en EUROS. Los requisitos de población u otros no van aquí.'),
  cofinanciacion: objeto({
    tipo_ayuda: enumerado(TIPOS_AYUDA, 'porcentaje: un % del gasto · importe_fijo: una cantidad por beneficiario o proyecto · total: financia el 100 % del gasto · reparto: el crédito se reparte por criterios (población, puntuación) · no_consta.'),
    porcentaje_maximo: { ...numeroONulo, description: 'Porcentaje máximo de ayuda sobre el gasto subvencionable para la entidad (0-100). null si no hay porcentaje.' },
    detalle: dato,
    aportacion_propia: datoCon('Aportación que debe hacer el beneficiario, si se exige.'),
    compatibilidad: datoCon('Compatibilidad con otras ayudas.'),
  }),
  criterios_valoracion: {
    type: 'array',
    items: objeto({
      criterio: texto,
      puntos_maximos: numeroONulo,
      detalle: textoONulo,
      fuente: datoCon('Los puntos del criterio («25 puntos») con la cita literal del documento donde aparece el criterio con sus puntos.'),
    }),
  },
  fechas: objeto({
    publicacion: datoCon('Fecha de la convocatoria (firma o publicación íntegra).'),
    extracto: datoCon('Fecha de publicación del extracto en el boletín oficial (BOE, DOG, BOP), si consta. Suele ser la fecha desde la que cuenta el plazo.'),
    inicio_solicitud: dato,
    fin_solicitud_fecha: { ...textoONulo, description: 'AAAA-MM-DD solo si el documento escribe la fecha exacta de cierre. Si el plazo se cuenta desde otra fecha («un mes desde la publicación»), null.' },
    fin_solicitud: dato,
    ejecucion: dato,
    justificacion: dato,
  }),
  ambito: dato,
  tramitacion: objeto({
    procedimiento: enumerado(PROCEDIMIENTOS),
    procedimiento_detalle: dato,
    iva: enumerado(IVA, 'Si el IVA es gasto subvencionable para el beneficiario.'),
    iva_detalle: dato,
    pago: datoCon('Forma de pago: anticipo (y su porcentaje), pagos parciales, pago tras justificar, garantías.'),
    puntuacion_minima: { ...numeroONulo, description: 'Puntuación mínima para obtener la ayuda, si la hay.' },
    puntuacion_minima_detalle: dato,
    solicitudes_por_entidad: datoCon('Cuántas solicitudes o proyectos puede presentar cada entidad.'),
    participacion: datoCon('Si se puede solicitar de forma individual, en agrupación o de las dos formas.'),
    presentacion: datoCon('Dónde y cómo se presenta la solicitud (sede electrónica, aplicación, registro).'),
    documentacion: { type: 'array', description: 'Documentos que hay que presentar con la solicitud (memoria, certificados, anexos…). Una entrada por documento.', items: dato },
    resolucion: datoCon('Plazo para resolver y notificar, y sentido del silencio.'),
  }),
  requisitos_y_alertas: { type: 'array', items: dato },
  referencia: dato,
  valoracion: objeto({
    relevancia_territorial: valoracion,
    alineacion_estrategica: valoracion,
    capacidad_tecnica: valoracion,
  }),
});

/**
 * Ideas de proyecto: se piden aparte y solo cuando se quieren (botón en la parte C), a partir de la ficha ya hecha.
 * Así el análisis principal es más corto y rápido.
 */
export const ESQUEMA_IDEAS = objeto({
  ideas: {
    type: 'array',
    items: objeto({
      titulo: texto,
      objetivo: texto,
      encaja_en: { type: 'string', description: 'La actuación subvencionable de la convocatoria en la que encaja, tal como aparece en la ficha.' },
      actuaciones: { type: 'array', items: texto },
      encaje: texto,
      beneficios: texto,
      solicitante: { type: 'string', description: 'Quién la solicitaría: la propia entidad, sus municipios, una agrupación…' },
      importe_orientativo: { type: 'string', description: 'Importe orientativo dentro de los topes de la convocatoria.' },
    }),
  }
});

/** Comprueba la forma mínima de lo que devuelve el modelo (los modelos sin salida estructurada pueden fallar). */
export function validarFicha(x: unknown): FichaModelo {
  const f = x as FichaModelo;
  const faltan = ['nombre', 'organismo', 'fondo', 'beneficiarios', 'cofinanciacion', 'fechas', 'valoracion'].filter((k) => !(f as any)?.[k]);
  if (faltan.length) throw new Error(`La respuesta del modelo no tiene el formato esperado (faltan: ${faltan.join(', ')}).`);
  for (const k of ['actuaciones', 'topes_por_tipo', 'lineas', 'gastos_subvencionables', 'criterios_valoracion', 'requisitos_y_alertas', 'ideas'] as const) {
    if (!Array.isArray(f[k])) (f as any)[k] = [];
  }
  if (f.tramitacion && !Array.isArray(f.tramitacion.documentacion)) f.tramitacion.documentacion = [];
  if (f.beneficiarios.tipos && !Array.isArray(f.beneficiarios.tipos)) f.beneficiarios.tipos = [];
  return f;
}
