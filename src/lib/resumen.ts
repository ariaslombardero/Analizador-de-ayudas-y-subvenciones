// Resumen para decisión: lo esencial de una convocatoria en página y media, para quien decide si merece la pena
// presentarse (cuánto hay, cuánto pondría la entidad, qué se puede hacer, plazos, esfuerzo y riesgos).
// Lo arma el código con los datos ya extraídos y comprobados de la ficha completa: no hay otra llamada al modelo,
// así que sale al instante y dice lo mismo que la ficha. Las listas se enseñan enteras si caben en página y media;
// si no, se recortan poco a poco (las alertas, lo último).
import type { Analisis } from './analisis';
import { urlExtracto, urlFichaBdns, estadoBdns } from './bdns';
import type { Dato } from './esquema';
import {
  ETIQUETA_RECOMENDACION,
  NOMBRE_CRITERIO,
  NOMBRE_IVA,
  NOMBRE_PROCEDIMIENTO,
  NOMBRE_TIPO_AYUDA,
  actuacionesDe,
  aportacionEstimada,
  fechaLarga,
  fechasLegibles,
  topesPara,
  type Idioma,
} from './ficha';

const tx = (lang: Idioma, es: string, gl: string) => (lang === 'gallego' ? gl : es);
const euros = (n: number) => `${Math.round(n).toLocaleString('es-ES')} €`;
/** Un texto en una línea y sin pasar de `max` caracteres. */
const corto = (s: string, max = 220) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).replace(/[\s,;:.]+\S*$/, '')}…` : t;
};
/** Las barras rompen las tablas de Markdown. */
const celda = (s: string) => s.replace(/\|/g, '/');

/** Valor de un dato para leerlo: sin marcas ni páginas; lo deducido lleva «(estimado)». */
function valor(d: Dato | undefined, lang: Idioma, max = 220): string | null {
  if (!d || d.estado === 'no_consta' || !d.valor) return null;
  const v = corto(fechasLegibles(d.valor), max);
  return d.estado === 'inferido' ? `${v} *(${tx(lang, 'estimado', 'estimado')})*` : v;
}

/** Los primeros `n` elementos y, si hay más, «y N más». */
function primeros(items: string[], n: number, lang: Idioma): string[] {
  // «y 1 más» ocupa lo mismo que el elemento: si solo sobra uno, va entero
  if (items.length <= n + 1) return items;
  const resto = items.length - n;
  return [...items.slice(0, n), `*${tx(lang, `y ${resto} más`, `e ${resto} máis`)}*`];
}

/** Cuánto se enseña de cada lista. Se empieza sin recortar y se recorta solo si no cabe. */
interface Limites {
  actuaciones: number;
  gastos: number;
  alertas: number;
  /** Caracteres por alerta. */
  largoAlerta: number;
}
const NIVELES: Limites[] = [
  { actuaciones: 99, gastos: 99, alertas: 99, largoAlerta: 260 },
  { actuaciones: 99, gastos: 6, alertas: 99, largoAlerta: 220 },
  { actuaciones: 10, gastos: 5, alertas: 8, largoAlerta: 200 },
  { actuaciones: 8, gastos: 5, alertas: 6, largoAlerta: 180 },
  { actuaciones: 6, gastos: 5, alertas: 5, largoAlerta: 160 },
  { actuaciones: 5, gastos: 4, alertas: 4, largoAlerta: 150 },
  { actuaciones: 4, gastos: 4, alertas: 3, largoAlerta: 130 },
];

/**
 * Renglones aproximados que ocupa el resumen en el PDF (A4, letra de 9 puntos): unos 105 caracteres por renglón
 * en el texto y unos 75 en la columna ancha del cuadro; los títulos y los espacios entre bloques también cuentan.
 */
export function renglonesResumen(md: string): number {
  let total = 0;
  for (const linea of md.split('\n')) {
    const t = linea.replace(/\*\*|\*|\[|\]\([^)]*\)/g, '').trim();
    if (!t) total += 0.4;
    else if (t.startsWith('###')) total += 2.6;
    else if (t.startsWith('|---')) continue;
    else if (t.startsWith('|')) {
      const [, concepto = '', dato = ''] = t.split('|');
      total += Math.max(Math.ceil(dato.trim().length / 75), Math.ceil(concepto.trim().length / 28)) + 0.5;
    } else total += Math.ceil(t.length / 105) + 0.15;
  }
  return total;
}

/** Página y media (medido con el PDF: 89 renglones estimados acaban hacia la mitad de la segunda página). */
export const RENGLONES_MAXIMOS = 89;

export function resumenDecision(a: Analisis, lang: Idioma): string {
  // Se enseña todo lo que quepa en página y media; solo si no cabe, se recortan las listas (las alertas, lo último)
  let md = '';
  for (const lim of NIVELES) {
    md = armarResumen(a, lang, lim);
    if (renglonesResumen(md) <= RENGLONES_MAXIMOS) return md;
  }
  return md;
}

function armarResumen(a: Analisis, lang: Idioma, lim: Limites): string {
  const f = a.ficha;
  const c = a.calculo;
  const nc = tx(lang, 'No consta', 'Non consta');
  const s: string[] = [];
  const entidad = a.perfil?.nombre?.trim() || tx(lang, 'la entidad', 'a entidade');

  // ── Situación: estado del plazo y valoración ──
  const estado =
    c.recomendacion === 'CERRADA'
      ? tx(lang, 'Plazo cerrado', 'Prazo pechado')
      : c.recomendacion === 'PROBABLEMENTE_CERRADA'
        ? tx(lang, 'Probablemente cerrada', 'Probablemente pechada')
        : c.dias_restantes != null
          ? tx(lang, `Abierta: quedan ${c.dias_restantes} días`, `Aberta: quedan ${c.dias_restantes} días`)
          : a.bdns && estadoBdns(a.bdns, c.hoy) === 'abierta'
            ? tx(lang, 'Abierta según la BDNS', 'Aberta segundo a BDNS')
            : tx(lang, 'Plazo sin fecha de cierre exacta', 'Prazo sen data de peche exacta');
  const cabecera = [
    `**${tx(lang, 'Estado', 'Estado')}:** ${estado}`,
    `**${tx(lang, 'Valoración', 'Valoración')}:** ${c.total.toFixed(1)}/10 · ${tx(lang, ...ETIQUETA_RECOMENDACION[c.recomendacion])}`,
    ...(a.bdns ? [`**BDNS:** ${a.bdns.codigo}`] : []),
  ];
  s.push(cabecera.join('  ·  '));
  if (valor(f.organismo, lang)) s.push(`**${tx(lang, 'Convoca', 'Convoca')}:** ${valor(f.organismo, lang)}`);

  // ── En pocas palabras ──
  s.push(`### ${tx(lang, 'En pocas palabras', 'En poucas palabras')}`);
  s.push(valor(f.objeto, lang, 320) ?? nc);

  // ── Cifras clave ──
  const topes = topesPara(f, a.perfil ?? undefined);
  // Puede solicitar directamente (elegibilidad 9-10): los topes y la aportación son los suyos
  const puedeSolicitar = (c.filas.find((r) => r.clave === 'elegibilidad')?.puntos ?? 0) >= 9;
  const ayuda =
    topes.minimo != null && topes.maximo != null
      ? tx(lang, `de ${euros(topes.minimo)} a ${euros(topes.maximo)}`, `de ${euros(topes.minimo)} a ${euros(topes.maximo)}`)
      : topes.maximo != null
        ? tx(lang, `hasta ${euros(topes.maximo)}`, `ata ${euros(topes.maximo)}`)
        : nc;
  const tipo = f.cofinanciacion?.tipo_ayuda;
  const pct = f.cofinanciacion?.porcentaje_maximo;
  const financiacion = [
    tipo && tipo !== 'no_consta' ? tx(lang, ...NOMBRE_TIPO_AYUDA[tipo]) : null,
    pct != null && tipo !== 'reparto' ? tx(lang, `hasta el ${pct} % del gasto subvencionable`, `ata o ${pct} % do gasto subvencionable`) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const aportacion = aportacionEstimada(f, topes);
  const filas: Array<[string, string]> = [
    [tx(lang, 'Presupuesto total', 'Orzamento total'), valor(f.presupuesto_total?.detalle, lang) ?? nc],
    [
      // Si la entidad no puede solicitar directamente, el tope es el de cualquier solicitud, no el suyo
      puedeSolicitar ? tx(lang, `Ayuda posible para ${entidad}`, `Axuda posible para ${entidade(entidad)}`) : tx(lang, 'Ayuda por solicitud', 'Axuda por solicitude'),
      `${ayuda}${topes.grupo ? ` *(${tx(lang, 'tope para', 'tope para')} ${corto(topes.grupo, 80)})*` : ''}`,
    ],
    ...(valor(f.inversion_minima, lang) ? [[tx(lang, 'Proyecto mínimo', 'Proxecto mínimo'), valor(f.inversion_minima, lang)!] as [string, string]] : []),
    [tx(lang, 'Financiación', 'Financiamento'), financiacion || valor(f.cofinanciacion?.detalle, lang, 160) || nc],
    [
      puedeSolicitar ? tx(lang, 'Aportación de la entidad', 'Achega da entidade') : tx(lang, 'Aportación del solicitante', 'Achega do solicitante'),
      `${tx(lang, ...aportacion.texto)}${aportacion.importe != null && aportacion.importe > 0 ? ` *(${tx(lang, 'calculado', 'calculado')})*` : ''}${
        // Aviso si supera lo que la entidad dijo en su perfil que puede aportar al año
        puedeSolicitar && aportacion.importe != null && a.perfil?.cofinanciacion_anual && aportacion.importe > a.perfil.cofinanciacion_anual
          ? ` ⚠️ ${tx(lang, `supera lo que la entidad puede aportar en un año (${euros(a.perfil.cofinanciacion_anual)})`, `supera o que a entidade pode achegar nun ano (${euros(a.perfil.cofinanciacion_anual)})`)}`
          : ''
      }`,
    ],
    ...(valor(f.tramitacion?.pago, lang, 160) ? [[tx(lang, 'Pago', 'Pagamento'), valor(f.tramitacion?.pago, lang, 160)!] as [string, string]] : []),
    ...(f.tramitacion?.iva && f.tramitacion.iva !== 'no_consta' ? [[tx(lang, 'IVA subvencionable', 'IVE subvencionable'), tx(lang, ...NOMBRE_IVA[f.tramitacion.iva])] as [string, string]] : []),
  ];
  s.push(`### ${tx(lang, 'Cifras clave', 'Cifras clave')}`);
  s.push([`| ${tx(lang, 'Concepto', 'Concepto')} | ${tx(lang, 'Dato', 'Dato')} |`, '|---|---|', ...filas.map(([k, v]) => `| ${celda(k)} | ${celda(v)} |`)].join('\n'));

  // ── Calendario ──
  const fe = f.fechas;
  const finFecha = fe?.fin_solicitud_fecha ?? a.bdns?.fechaFin ?? null;
  const inicio = valor(fe?.inicio_solicitud, lang, 120) ?? (a.bdns?.fechaInicio ? fechaLarga(a.bdns.fechaInicio, lang) : null);
  // Si el fin solo está como texto («un mes desde…»), la fecha que sale de contarlo según la Ley 39/2015
  const pe = c.plazo_estimado;
  const finSoloTexto = !finFecha && !!pe?.fin && !/\d{2}\/\d{2}\/\d{4}/.test(fechasLegibles(fe?.fin_solicitud?.valor ?? ''));
  const solicitud = finFecha
    ? `${inicio ? `${inicio} – ` : ''}${fechaLarga(finFecha, lang)}`
    : finSoloTexto
      ? `${inicio ? `${inicio} – ` : ''}${pe!.finAproximado ? tx(lang, 'hacia el ', 'cara ao ') : ''}${fechasLegibles(pe!.fin!)} *(${tx(lang, `calculado: ${pe!.plazo} desde el ${pe!.finAproximado ? 'día de publicación' : 'extracto'}`, `calculado: ${pe!.plazo} desde ${pe!.finAproximado ? 'o día de publicación' : 'o extracto'}`)})*`
      : [inicio, valor(fe?.fin_solicitud, lang, 140)].filter(Boolean).join(' – ') || nc;
  s.push(`### ${tx(lang, 'Calendario', 'Calendario')}`);
  s.push(
    [
      `- **${tx(lang, 'Solicitud', 'Solicitude')}:** ${solicitud}`,
      `- **${tx(lang, 'Ejecución', 'Execución')}:** ${valor(fe?.ejecucion, lang, 160) ?? nc}`,
      `- **${tx(lang, 'Justificación', 'Xustificación')}:** ${valor(fe?.justificacion, lang, 160) ?? nc}`,
      ...(valor(f.tramitacion?.resolucion, lang, 120) ? [`- **${tx(lang, 'Resolución', 'Resolución')}:** ${valor(f.tramitacion?.resolucion, lang, 120)}`] : []),
    ].join('\n')
  );

  // ── Qué se puede financiar ──
  const actuaciones = actuacionesDe(f).map((d) => corto(fechasLegibles(d.valor ?? ''), 110)).filter(Boolean);
  const gastos = (f.gastos_subvencionables ?? []).map((d) => corto(d.valor ?? '', 70)).filter(Boolean);
  s.push(`### ${tx(lang, 'Qué se puede financiar', 'Que se pode financiar')}`);
  s.push(actuaciones.length ? primeros(actuaciones, lim.actuaciones, lang).map((x) => `- ${x}`).join('\n') : nc);
  if (gastos.length) s.push(`**${tx(lang, 'Gastos que cubre', 'Gastos que cobre')}:** ${primeros(gastos, lim.gastos, lang).join(' · ')}`);

  // ── Quién puede pedirla ──
  const eleg = c.filas.find((r) => r.clave === 'elegibilidad');
  s.push(`### ${tx(lang, '¿Podemos pedirla?', 'Podemos pedila?')}`);
  s.push(
    [
      `- ${eleg?.justificacion ?? nc}`,
      ...(valor(f.tramitacion?.participacion, lang, 120) ? [`- **${tx(lang, 'Participación', 'Participación')}:** ${valor(f.tramitacion?.participacion, lang, 120)}`] : []),
      ...(valor(f.tramitacion?.solicitudes_por_entidad, lang, 120) ? [`- **${tx(lang, 'Solicitudes por entidad', 'Solicitudes por entidade')}:** ${valor(f.tramitacion?.solicitudes_por_entidad, lang, 120)}`] : []),
    ].join('\n')
  );

  // ── Cómo se gana ──
  const proc = f.tramitacion?.procedimiento;
  const criterios = [...(f.criterios_valoracion ?? [])]
    .filter((k) => k?.criterio)
    .sort((x, y) => (y.puntos_maximos ?? 0) - (x.puntos_maximos ?? 0))
    .slice(0, 3)
    .map((k) => `${corto(k.criterio, 70)}${k.puntos_maximos != null ? ` (${k.puntos_maximos})` : ''}`);
  const minima = f.tramitacion?.puntuacion_minima;
  const gana = [
    proc && proc !== 'no_consta' ? `- **${tx(lang, 'Procedimiento', 'Procedemento')}:** ${tx(lang, ...NOMBRE_PROCEDIMIENTO[proc])}${minima != null ? tx(lang, ` · puntuación mínima ${minima}`, ` · puntuación mínima ${minima}`) : ''}` : null,
    criterios.length ? `- **${tx(lang, 'Lo que más puntúa', 'O que máis puntúa')}:** ${criterios.join(' · ')}` : null,
  ].filter(Boolean);
  if (gana.length) {
    s.push(`### ${tx(lang, 'Cómo se gana', 'Como se gaña')}`);
    s.push(gana.join('\n'));
  }

  // ── Esfuerzo y riesgos ──
  const alertas = (f.requisitos_y_alertas ?? []).map((d) => valor(d, lang, lim.largoAlerta)).filter((x): x is string => !!x);
  const docs = f.tramitacion?.documentacion?.filter((d) => d?.valor).length ?? 0;
  if (alertas.length || docs) {
    s.push(`### ${tx(lang, 'Esfuerzo y riesgos', 'Esforzo e riscos')}`);
    s.push(
      [
        ...primeros(alertas, lim.alertas, lang).map((x) => `- ${x}`),
        ...(docs ? [`- ${tx(lang, `Documentación con la solicitud: ${docs} ${docs === 1 ? 'documento' : 'documentos'}.`, `Documentación coa solicitude: ${docs} ${docs === 1 ? 'documento' : 'documentos'}.`)}`] : []),
      ].join('\n')
    );
  }

  // ── Valoración ──
  s.push(`### ${tx(lang, 'Valoración', 'Valoración')}`);
  s.push(c.filas.map((r) => `${tx(lang, ...(NOMBRE_CRITERIO[r.clave] ?? [r.clave, r.clave]))}: **${r.puntos.toFixed(1)}**`).join(' · '));
  const razones = c.filas.filter((r) => r.origen === 'modelo' && r.clave !== 'capacidad').map((r) => corto(r.justificacion, 170));
  if (razones.length) s.push(razones.map((x) => `- ${x}`).join('\n'));
  // Con la fecha de cierre ya calculada desde el extracto, el aviso de «el plazo depende de otra fecha» sobra
  const avisos = c.avisos.filter((x) => !(pe?.fin && !pe.finAproximado && /depende de otra fecha|depende doutra data/.test(x)));
  if (avisos.length) s.push(avisos.slice(0, 1).map((x) => `- ⚠️ ${x}`).join('\n'));

  // ── Pie ──
  const enlaces = [
    ...(a.bdns ? [`[${tx(lang, 'Ficha en la BDNS', 'Ficha na BDNS')}](${urlFichaBdns(a.bdns.codigo)})`] : []),
    ...((a.bdns?.urlsBases?.length ? a.bdns.urlsBases : a.bdns?.urlBases ? [a.bdns.urlBases] : []).slice(0, 2).map((u, i) => `[${i === 0 ? tx(lang, 'Bases reguladoras', 'Bases reguladoras') : tx(lang, 'Modificación de las bases', 'Modificación das bases')}](${u})`)),
    ...(a.bdns?.anuncios?.[0] && urlExtracto(a.bdns.anuncios[0]) ? [`[${tx(lang, 'Extracto', 'Extracto')}](${urlExtracto(a.bdns.anuncios[0])})`] : []),
  ];
  if (enlaces.length) s.push(`**${tx(lang, 'Enlaces', 'Ligazóns')}:** ${enlaces.join(' · ')}`);
  s.push(
    `*${tx(
      lang,
      `Resumen automático del analizador para ${entidad}. Cada dato tiene su cita y su página en la ficha completa; lo marcado «estimado» o «calculado» no está escrito literalmente en la convocatoria.`,
      `Resumo automático do analizador para ${entidade(entidad)}. Cada dato ten a súa cita e a súa páxina na ficha completa; o marcado «estimado» ou «calculado» non está escrito literalmente na convocatoria.`
    )}*`
  );
  return s.join('\n\n');
}

/** En gallego «a entidade» va igual; el nombre propio no cambia. */
const entidade = (nombre: string) => nombre.replace(/^la entidad$/, 'a entidade');
