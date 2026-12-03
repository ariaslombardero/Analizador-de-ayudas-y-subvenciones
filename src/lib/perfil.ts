// Perfil de la entidad que usa la aplicación, en tres bloques y en el orden en que se rellena:
//   1. Quiénes sois: tipo, provincia, nombre y población. Lo usa el código para saber si se puede solicitar.
//   2. Vuestro territorio: lo que no está en las estadísticas (economía, retos, planes). Los datos oficiales los
//      trae el INE y prevalecen sobre el texto.
//   3. Qué buscáis: prioridades por ámbitos, en qué se suelen pedir fondos y capacidad de gestión.
// Las competencias legales no se escriben: salen del tipo de entidad (y de la población, en un ayuntamiento).
// Se edita desde la aplicación y se puede exportar e importar. Sin perfil guardado, empieza en blanco; el de Lugo queda para las pruebas.
import { lineasIndicadores, type IndicadoresIne } from './ine';

export const TIPOS_ENTIDAD = ['diputacion', 'ayuntamiento', 'mancomunidad', 'comarca', 'consorcio', 'entidad_local_menor', 'area_metropolitana', 'otra'] as const;
export type TipoEntidad = (typeof TIPOS_ENTIDAD)[number];

export const NOMBRE_TIPO_ENTIDAD: Record<TipoEntidad, [string, string]> = {
  diputacion: ['Diputación provincial', 'Deputación provincial'],
  ayuntamiento: ['Ayuntamiento', 'Concello'],
  mancomunidad: ['Mancomunidad de municipios', 'Mancomunidade de municipios'],
  comarca: ['Comarca', 'Comarca'],
  consorcio: ['Consorcio', 'Consorcio'],
  entidad_local_menor: ['Entidad local menor', 'Entidade local menor'],
  area_metropolitana: ['Área metropolitana', 'Área metropolitana'],
  otra: ['Otra entidad', 'Outra entidade'],
};

/** Ámbitos para marcar las prioridades (alta o baja). */
export const AMBITOS = [
  'digitalizacion',
  'servicios_sociales',
  'energia',
  'agua',
  'forestal_medio',
  'infraestructuras',
  'movilidad',
  'vivienda',
  'empleo_desarrollo',
  'agroalimentario',
  'turismo',
  'cultura_patrimonio',
  'deporte',
  'educacion',
  'sanidad',
  'igualdad',
  'administracion',
] as const;
export type Ambito = (typeof AMBITOS)[number];
export type Prioridad = 'alta' | 'baja';

export const NOMBRE_AMBITO: Record<Ambito, [string, string]> = {
  digitalizacion: ['Digitalización y conectividad', 'Dixitalización e conectividade'],
  servicios_sociales: ['Servicios sociales y mayores', 'Servizos sociais e maiores'],
  energia: ['Energía y clima', 'Enerxía e clima'],
  agua: ['Agua y saneamiento', 'Auga e saneamento'],
  forestal_medio: ['Montes y medio ambiente', 'Montes e medio ambiente'],
  infraestructuras: ['Caminos e infraestructuras', 'Camiños e infraestruturas'],
  movilidad: ['Movilidad y transporte', 'Mobilidade e transporte'],
  vivienda: ['Vivienda', 'Vivenda'],
  empleo_desarrollo: ['Empleo y desarrollo local', 'Emprego e desenvolvemento local'],
  agroalimentario: ['Sector agrario y alimentario', 'Sector agrario e alimentario'],
  turismo: ['Turismo', 'Turismo'],
  cultura_patrimonio: ['Cultura y patrimonio', 'Cultura e patrimonio'],
  deporte: ['Deporte', 'Deporte'],
  educacion: ['Educación y juventud', 'Educación e mocidade'],
  sanidad: ['Salud', 'Saúde'],
  igualdad: ['Igualdad', 'Igualdade'],
  administracion: ['Administración electrónica', 'Administración electrónica'],
};

export type PersonalSubvenciones = '' | 'propio' | 'externo' | 'ninguno';
export const NOMBRE_PERSONAL: Record<Exclude<PersonalSubvenciones, ''>, [string, string]> = {
  propio: ['Personal propio dedicado a subvenciones', 'Persoal propio dedicado a subvencións'],
  externo: ['Lo llevamos con asistencia externa', 'Levámolo con asistencia externa'],
  ninguno: ['Sin personal específico', 'Sen persoal específico'],
};

export interface CapacidadGestion {
  personal: PersonalSubvenciones;
  /** Experiencia previa con fondos europeos. */
  fondos_ue: '' | 'si' | 'no';
  /** Cuánto puede aportar la entidad al año de cofinanciación, en euros. */
  cofinanciacion_anual: number | null;
}

export interface PerfilEntidad {
  nombre: string;
  tipo: TipoEntidad;
  /** Habitantes (de la entidad o del territorio que cubre). Sirve para los requisitos de población. */
  poblacion: number | null;
  /** «Provincia, comunidad» («Lugo, Galicia»). */
  ambito: string;
  /** Datos oficiales del INE del territorio, traídos con el botón «Datos del INE» (con su año y su fuente). */
  indicadores?: IndicadoresIne | null;
  /** Lo que no está en las estadísticas: economía y empleo. */
  economia: string;
  /** Retos y problemas del territorio. */
  retos: string;
  /** Planes en vigor y proyectos en cartera. */
  planes: string;
  /** Prioridad de cada ámbito (los no marcados no cuentan). */
  prioridades: Partial<Record<Ambito, Prioridad>>;
  /** Detalle de las prioridades o ámbitos que no están en la lista. */
  prioridades_otras: string;
  /** En qué suele pedir fondos la entidad (y competencias delegadas, si las tiene). */
  captacion: string;
  capacidad: CapacidadGestion;
}

export const CAPACIDAD_VACIA: CapacidadGestion = { personal: '', fondos_ue: '', cofinanciacion_anual: null };

export const PERFIL_VACIO: PerfilEntidad = {
  nombre: '',
  tipo: 'ayuntamiento',
  poblacion: null,
  ambito: '',
  economia: '',
  retos: '',
  planes: '',
  prioridades: {},
  prioridades_otras: '',
  captacion: '',
  capacidad: CAPACIDAD_VACIA,
};

export const PERFIL_LUGO: PerfilEntidad = {
  nombre: 'Diputación Provincial de Lugo (Deputación de Lugo)',
  tipo: 'diputacion',
  poblacion: 325048,
  ambito: 'Lugo, Galicia',
  economia:
    'Unas 22.600 empresas, el 97 % microempresas · sector primario estratégico (referencia nacional en producción láctea) · empleo: agricultura 15,2 %, industria 15 %, construcción 6,6 %, servicios 63,2 % (Lugo Informe Anual 2025, datos de 2024).',
  retos:
    '325.048 habitantes en 9.858 km² (32,97 hab/km²) · 67 municipios, casi todos de menos de 20.000 habitantes, en 13 comarcas · alta dispersión de la población y municipios en riesgo de despoblación · edad media 50,5 años, la más alta de Galicia · saldo vegetativo −3.299 · 26 % de hogares unipersonales (Lugo Informe Anual 2025, datos de 2024).',
  planes: '',
  prioridades: { digitalizacion: 'alta', servicios_sociales: 'alta', movilidad: 'alta', energia: 'alta', forestal_medio: 'alta', infraestructuras: 'alta', agua: 'alta' },
  prioridades_otras:
    'Alta, en concreto: conectividad digital rural, atención a mayores, movilidad rural y transición energética en municipios pequeños.\nBaja: transporte urbano denso, ciudad inteligente metropolitana, industria pesada, I+D universitaria sin aplicación territorial.',
  captacion:
    'Infraestructuras rurales (caminos, saneamiento, abastecimiento), equipamientos culturales y deportivos supramunicipales, servicios sociales, administración electrónica para municipios, gestión forestal y medioambiental, empleo y desarrollo local.',
  capacidad: CAPACIDAD_VACIA,
};

// ── Competencias según la ley ──

const SERVICIOS_MINIMOS: Array<[number, string, string]> = [
  [0, 'alumbrado público, cementerio, recogida de residuos, limpieza viaria, abastecimiento de agua potable, alcantarillado, acceso a los núcleos de población y pavimentación', 'iluminación pública, cemiterio, recollida de residuos, limpeza viaria, abastecemento de auga potable, sumidoiros, acceso aos núcleos de poboación e pavimentación'],
  [5000, 'parque público, biblioteca pública y tratamiento de residuos', 'parque público, biblioteca pública e tratamento de residuos'],
  [20000, 'protección civil, atención a personas en riesgo de exclusión social, prevención y extinción de incendios e instalaciones deportivas', 'protección civil, atención a persoas en risco de exclusión social, prevención e extinción de incendios e instalacións deportivas'],
  [50000, 'transporte colectivo urbano y medio ambiente urbano', 'transporte colectivo urbano e medio ambiente urbano'],
];

/**
 * Competencias de la entidad según la ley, por su tipo (en un ayuntamiento, los servicios obligatorios dependen de la
 * población). Orientativas: la comunidad autónoma puede atribuir otras. [castellano, gallego]; null si no aplica.
 */
export function competenciasLegales(tipo: TipoEntidad, poblacion: number | null): [string, string] | null {
  switch (tipo) {
    case 'diputacion':
      return [
        'Competencias propias (art. 36 LBRL): coordinación de los servicios municipales; asistencia y cooperación jurídica, económica y técnica a los municipios, sobre todo a los de menor capacidad; servicios supramunicipales; fomento del desarrollo económico y social; garantía de los servicios mínimos en los municipios que no puedan prestarlos; administración electrónica y contratación centralizada en los de menos de 20.000 habitantes.',
        'Competencias propias (art. 36 LBRL): coordinación dos servizos municipais; asistencia e cooperación xurídica, económica e técnica aos concellos, sobre todo aos de menor capacidade; servizos supramunicipais; fomento do desenvolvemento económico e social; garantía dos servizos mínimos nos concellos que non poidan prestalos; administración electrónica e contratación centralizada nos de menos de 20.000 habitantes.',
      ];
    case 'ayuntamiento': {
      const tramos = SERVICIOS_MINIMOS.filter(([desde]) => poblacion == null || poblacion > desde || desde === 0);
      const lista = (i: 1 | 2) =>
        tramos.map(([desde, es, gl]) => (desde === 0 ? (i === 1 ? es : gl) : poblacion == null ? `${i === 1 ? 'con más de' : 'con máis de'} ${desde.toLocaleString('es-ES')} hab.: ${i === 1 ? es : gl}` : i === 1 ? es : gl)).join(poblacion == null ? '; ' : ', ');
      return [
        `Servicios obligatorios (art. 26 LBRL)${poblacion != null ? ` para ${poblacion.toLocaleString('es-ES')} habitantes` : ''}: ${lista(1)}. Competencias propias (art. 25 LBRL): urbanismo y vivienda protegida, medio ambiente urbano, agua y saneamiento, vías públicas, atención inmediata a personas en riesgo de exclusión, policía local y protección civil, tráfico y movilidad, promoción turística, ferias y mercados, salubridad pública, deporte, cultura, conservación de centros docentes y uso de las TIC en la participación ciudadana.`,
        `Servizos obrigatorios (art. 26 LBRL)${poblacion != null ? ` para ${poblacion.toLocaleString('es-ES')} habitantes` : ''}: ${lista(2)}. Competencias propias (art. 25 LBRL): urbanismo e vivenda protexida, medio ambiente urbano, auga e saneamento, vías públicas, atención inmediata a persoas en risco de exclusión, policía local e protección civil, tráfico e mobilidade, promoción turística, feiras e mercados, salubridade pública, deporte, cultura, conservación de centros docentes e uso das TIC na participación cidadá.`,
      ];
    }
    case 'mancomunidad':
      return ['Las obras y servicios de competencia municipal que fijen sus estatutos (art. 44 LBRL).', 'As obras e servizos de competencia municipal que fixen os seus estatutos (art. 44 LBRL).'];
    case 'comarca':
      return ['Las que le atribuya la ley autonómica que la crea (art. 42 LBRL).', 'As que lle atribúa a lei autonómica que a crea (art. 42 LBRL).'];
    case 'area_metropolitana':
      return ['Las que le atribuya la ley autonómica que la crea (art. 43 LBRL).', 'As que lle atribúa a lei autonómica que a crea (art. 43 LBRL).'];
    case 'consorcio':
      return ['Las que fijen sus estatutos (arts. 118 a 127 de la Ley 40/2015).', 'As que fixen os seus estatutos (arts. 118 a 127 da Lei 40/2015).'];
    case 'entidad_local_menor':
      return ['Las que le atribuya la legislación autonómica (art. 24 bis LBRL).', 'As que lle atribúa a lexislación autonómica (art. 24 bis LBRL).'];
    default:
      return null;
  }
}

// ── Texto para el modelo ──

const ambitosCon = (p: PerfilEntidad, nivel: Prioridad) =>
  AMBITOS.filter((a) => p.prioridades[a] === nivel)
    .map((a) => NOMBRE_AMBITO[a][0].toLowerCase())
    .join(', ');

function capacidadTexto(c: CapacidadGestion): string {
  return [
    c.personal && NOMBRE_PERSONAL[c.personal][0].toLowerCase(),
    c.fondos_ue === 'si' ? 'con experiencia en fondos europeos' : c.fondos_ue === 'no' ? 'sin experiencia en fondos europeos' : '',
    c.cofinanciacion_anual ? `puede aportar hasta ${c.cofinanciacion_anual.toLocaleString('es-ES')} € al año de cofinanciación` : '',
  ]
    .filter(Boolean)
    .join('; ');
}

/**
 * El perfil como texto para el modelo. Los datos del INE van antes que el texto libre y prevalecen sobre él: son
 * oficiales, con su año, y el texto puede traer cifras de otra fuente o de otro año.
 */
export function perfilTexto(p: PerfilEntidad): string {
  const competencias = competenciasLegales(p.tipo, p.poblacion);
  const territorio = [
    p.economia && `- Economía y empleo: ${p.economia}`,
    p.retos && `- Retos del territorio: ${p.retos}`,
    p.planes && `- Planes y proyectos en cartera: ${p.planes}`,
  ].filter(Boolean);
  const alta = ambitosCon(p, 'alta');
  const baja = ambitosCon(p, 'baja');
  const prioridades = [alta && `- Relevancia ALTA: ${alta}.`, baja && `- Relevancia BAJA: ${baja}.`, p.prioridades_otras && `- Detalle: ${p.prioridades_otras}`].filter(Boolean);
  const capacidad = capacidadTexto(p.capacidad);
  return [
    `ENTIDAD: ${p.nombre} (${NOMBRE_TIPO_ENTIDAD[p.tipo][0].toLowerCase()}${p.poblacion ? `, ${p.poblacion.toLocaleString('es-ES')} habitantes` : ''}${p.ambito ? `, ${p.ambito}` : ''}).`,
    p.indicadores &&
      `Datos oficiales del INE (${p.indicadores.territorio}; consulta del ${p.indicadores.consultado}):\n${lineasIndicadores(p.indicadores).map((l) => `- ${l}`).join('\n')}\nSi una cifra del texto del territorio no coincide con estos datos, usa la del INE.`,
    competencias && `Competencias según la ley (orientativas, por el tipo de entidad): ${competencias[0]}`,
    territorio.length && `Territorio (texto de la entidad):\n${territorio.join('\n')}`,
    prioridades.length && `Prioridades:\n${prioridades.join('\n')}`,
    p.captacion && `Ámbitos en los que suele pedir fondos: ${p.captacion}`,
    capacidad && `Capacidad de gestión: ${capacidad}.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

// ── Guardar, importar y exportar ──

const CLAVE = 'analizador.perfil';

export function leerPerfil(): PerfilEntidad {
  try {
    const v = localStorage.getItem(CLAVE);
    if (v) return validarPerfil(JSON.parse(v));
  } catch {
    // Sin perfil guardado (o ilegible): en blanco, para que cada entidad ponga el suyo
  }
  return PERFIL_VACIO;
}

export function guardarPerfil(p: PerfilEntidad): void {
  localStorage.setItem(CLAVE, JSON.stringify(p));
}

const texto = (x: unknown) => (typeof x === 'string' ? x : '');

/**
 * Comprueba un perfil importado o guardado; lanza un error claro si no lo es. Los perfiles de antes (con «contexto»,
 * «prioridades» y «competencias» en texto) se pasan a los campos nuevos sin perder nada: el texto del territorio va
 * a «Economía y empleo», las prioridades al detalle y las competencias a «en qué solemos pedir fondos».
 */
export function validarPerfil(x: any): PerfilEntidad {
  const p = x?.tipo === 'perfil-analizador-ayudas' ? x.perfil : x;
  if (!p || typeof p.nombre !== 'string' || !TIPOS_ENTIDAD.includes(p.tipo)) throw new Error('El archivo no es un perfil del analizador.');
  const antiguo = typeof p.prioridades === 'string' || 'contexto' in p || 'competencias' in p;
  const prioridades: Partial<Record<Ambito, Prioridad>> = {};
  if (p.prioridades && typeof p.prioridades === 'object') {
    for (const a of AMBITOS) if (p.prioridades[a] === 'alta' || p.prioridades[a] === 'baja') prioridades[a] = p.prioridades[a];
  }
  const c = p.capacidad ?? {};
  const capacidad: CapacidadGestion = {
    personal: ['propio', 'externo', 'ninguno'].includes(c.personal) ? c.personal : '',
    fondos_ue: c.fondos_ue === 'si' || c.fondos_ue === 'no' ? c.fondos_ue : '',
    cofinanciacion_anual: typeof c.cofinanciacion_anual === 'number' && c.cofinanciacion_anual > 0 ? Math.round(c.cofinanciacion_anual) : null,
  };
  return {
    nombre: p.nombre.trim(),
    tipo: p.tipo,
    poblacion: typeof p.poblacion === 'number' && p.poblacion > 0 ? Math.round(p.poblacion) : null,
    ambito: texto(p.ambito),
    // Los indicadores del INE se conservan si tienen la forma esperada; si no, se descartan (se pueden volver a pedir)
    ...(p.indicadores && typeof p.indicadores === 'object' && typeof p.indicadores.territorio === 'string' ? { indicadores: p.indicadores } : {}),
    economia: antiguo ? [texto(p.economia), texto(p.contexto)].filter(Boolean).join('\n') : texto(p.economia),
    retos: texto(p.retos),
    planes: texto(p.planes),
    prioridades,
    prioridades_otras: antiguo && typeof p.prioridades === 'string' ? [texto(p.prioridades_otras), p.prioridades].filter(Boolean).join('\n') : texto(p.prioridades_otras),
    captacion: antiguo ? [texto(p.captacion), texto(p.competencias)].filter(Boolean).join('\n') : texto(p.captacion),
    capacidad,
  };
}

export const exportarPerfil = (p: PerfilEntidad) => JSON.stringify({ tipo: 'perfil-analizador-ayudas', version: 2, perfil: p }, null, 2);

/** Lo que se guarda del perfil con cada análisis: lo necesario para recalcular la elegibilidad y la aportación. */
export interface PerfilResumen {
  nombre: string;
  tipo: TipoEntidad;
  poblacion: number | null;
  /** Lo que la entidad puede aportar al año (si lo indicó), para avisar si la aportación lo supera. */
  cofinanciacion_anual?: number;
}
export const resumenPerfil = (p: PerfilEntidad): PerfilResumen => ({
  nombre: p.nombre,
  tipo: p.tipo,
  poblacion: p.poblacion,
  ...(p.capacidad?.cofinanciacion_anual ? { cofinanciacion_anual: p.capacidad.cofinanciacion_anual } : {}),
});

/** Cuántos campos opcionales (bloques 2 y 3) tiene rellenos el perfil, para orientar al usuario. */
export function camposRellenos(p: PerfilEntidad): { rellenos: number; total: number } {
  const campos = [p.economia, p.retos, p.planes, Object.keys(p.prioridades).length ? 'x' : p.prioridades_otras, p.captacion, capacidadTexto(p.capacidad)];
  return { rellenos: campos.filter((x) => x && x.trim()).length, total: campos.length };
}
