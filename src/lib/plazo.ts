// Plazos escritos como texto («un mes desde el día siguiente a la publicación del extracto»). No se inventa la
// fecha de cierre: se calcula un límite GENEROSO (publicación + plazo + margen) y, si hasta ese límite ya pasó,
// se avisa de que la convocatoria probablemente está cerrada. Lo demás sigue siendo «compruébalo en el boletín».

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  // En gallego, marzo, abril y agosto se escriben igual
  xaneiro: 1, febreiro: 2, maio: 5, xuño: 6, xullo: 7, setembro: 9, outubro: 10, novembro: 11, decembro: 12,
};

const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const valida = (a: number, m: number, d: number) => a >= 1990 && a <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;

/** Todas las fechas completas de un texto, como AAAA-MM-DD: «2026-07-07», «07/07/2026», «7 de julio de 2026», «15 de xuño de 2026». */
export function fechasDe(texto: string | null | undefined): string[] {
  if (!texto) return [];
  const t = texto.toLowerCase();
  const out: string[] = [];
  for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) if (valida(+m[1], +m[2], +m[3])) out.push(iso(+m[1], +m[2], +m[3]));
  for (const m of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g)) if (valida(+m[3], +m[2], +m[1])) out.push(iso(+m[3], +m[2], +m[1]));
  for (const m of t.matchAll(/\b(\d{1,2})\s+de\s+([a-zñ]+)\s+(?:de|do)\s+(\d{4})\b/g)) {
    const mes = MESES[m[2]];
    if (mes && valida(+m[3], mes, +m[1])) out.push(iso(+m[3], mes, +m[1]));
  }
  return out;
}

const NUMEROS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, dous: 2, duas: 2, 'dúas': 2, tres: 3, cuatro: 4, catro: 4, cinco: 5, seis: 6, siete: 7, sete: 7, ocho: 8, oito: 8,
  nueve: 9, nove: 9, diez: 10, dez: 10, quince: 15, veinte: 20, vinte: 20, treinta: 30, trinta: 30, cuarenta: 40, corenta: 40,
};

export interface PlazoTexto {
  cantidad: number;
  unidad: 'dias_habiles' | 'dias' | 'meses';
}

/** Lee un plazo como «un mes», «20 días hábiles», «quince días naturales», «dous meses». null si no hay uno claro. */
export function plazoDe(texto: string | null | undefined): PlazoTexto | null {
  if (!texto) return null;
  const t = texto.toLowerCase();
  // Si depende de otra cosa que no es una fecha («hasta agotar el crédito»), no se calcula
  if (/agotar|agotamento|esgotar|esgotamento|hasta el cierre|abierto de forma permanente/.test(t)) return null;
  const m = t.match(/\b(\d{1,3}|un|una|uno|dos|dous|duas|dúas|tres|cuatro|catro|cinco|seis|siete|sete|ocho|oito|nueve|nove|diez|dez|quince|veinte|vinte|treinta|trinta|cuarenta|corenta)\s+(mes(?:es)?|d[ií]as?(?:\s+(h[aá]biles|naturais|naturales))?)\b/);
  if (!m) return null;
  const cantidad = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMEROS[m[1]];
  if (!cantidad || cantidad > 400) return null;
  if (m[2].startsWith('mes')) return { cantidad, unidad: 'meses' };
  return { cantidad, unidad: m[3] && /h[aá]biles/.test(m[3]) ? 'dias_habiles' : 'dias' };
}

const sumarDias = (f: string, n: number) => {
  const d = new Date(`${f}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const diaSemana = (f: string) => new Date(`${f}T00:00:00Z`).getUTCDay(); // 0 domingo, 6 sábado
const findeSemana = (f: string) => diaSemana(f) === 0 || diaSemana(f) === 6;

/**
 * Último día del plazo contado desde la publicación, como lo cuenta la Ley 39/2015 (art. 30):
 * - en meses, termina el mismo día del mes de vencimiento (o el último día de ese mes si no lo tiene);
 * - en días naturales, publicación + N;
 * - en días hábiles, sin sábados ni domingos;
 * - si el último día es sábado o domingo, pasa al lunes.
 * Los festivos no se conocen: con días hábiles el resultado es aproximado.
 */
export function finDePlazo(publicacion: string, plazo: PlazoTexto): { fecha: string; aproximado: boolean } {
  let fecha: string;
  if (plazo.unidad === 'meses') {
    const [a, m, d] = publicacion.split('-').map(Number);
    const total = m - 1 + plazo.cantidad;
    const anio = a + Math.floor(total / 12);
    const mes = (total % 12) + 1;
    const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    fecha = iso(anio, mes, Math.min(d, ultimo));
  } else if (plazo.unidad === 'dias') {
    fecha = sumarDias(publicacion, plazo.cantidad);
  } else {
    fecha = publicacion;
    for (let n = 0; n < plazo.cantidad; ) {
      fecha = sumarDias(fecha, 1);
      if (!findeSemana(fecha)) n++;
    }
  }
  while (findeSemana(fecha)) fecha = sumarDias(fecha, 1);
  return { fecha, aproximado: plazo.unidad === 'dias_habiles' };
}

/** Margen para lo que no sabemos: el extracto puede publicarse días después de la convocatoria. */
export const MARGEN_DIAS = 30;

/**
 * Límite generoso: publicación + plazo + margen. Los días hábiles se cuentan como 1,5 naturales (fines de semana
 * y festivos). Si incluso este límite ya pasó, la convocatoria casi seguro está cerrada.
 */
export function limiteGeneroso(publicacion: string, plazo: PlazoTexto): string {
  const dias = plazo.unidad === 'meses' ? Math.ceil(plazo.cantidad * 31) : plazo.unidad === 'dias_habiles' ? Math.ceil(plazo.cantidad * 1.5) : plazo.cantidad;
  return sumarDias(publicacion, dias + MARGEN_DIAS);
}
