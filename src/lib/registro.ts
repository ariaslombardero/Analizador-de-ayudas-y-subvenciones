// Registro permanente de convocatorias analizadas: lo que decidiste sobre cada una (estudiando, se presenta,
// descartada…), los importes y tus notas. A diferencia del historial (20 análisis, solo para volver a verlos), el
// registro no tiene límite, se puede copiar a un archivo y descargar en CSV, y alimenta el panel.
// Una convocatoria es la misma si tiene el mismo código BDNS o, sin código, el mismo título.
import type { Analisis } from './analisis';
import { borrar, guardar, leer, leerTodo, REGISTRO } from './almacen';
import { normalizar, type Recomendacion } from './ficha';

export const ESTADOS = ['estudiando', 'se_presenta', 'descartada', 'presentada', 'concedida', 'denegada'] as const;
export type EstadoRegistro = (typeof ESTADOS)[number];

export const NOMBRE_ESTADO: Record<EstadoRegistro, [string, string]> = {
  estudiando: ['Estudiando', 'Estudando'],
  se_presenta: ['Se presenta', 'Preséntase'],
  descartada: ['Descartada', 'Descartada'],
  presentada: ['Presentada', 'Presentada'],
  concedida: ['Concedida', 'Concedida'],
  denegada: ['Denegada', 'Denegada'],
};

/** Estados en los que el plazo todavía importa (avisos de plazos próximos). */
const EN_MARCHA: EstadoRegistro[] = ['estudiando', 'se_presenta'];

export interface EntradaRegistro {
  clave: string;
  codigoBdns: string | null;
  titulo: string;
  organismo: string | null;
  presupuesto: number | null;
  /** Fecha de cierre (AAAA-MM-DD), del documento o de la BDNS. */
  finSolicitud: string | null;
  /** El plazo como lo escribe la convocatoria, cuando no hay fecha. */
  plazoTexto: string | null;
  recomendacion: Recomendacion;
  puntuacion: number;
  // Lo que decide y anota la persona (no se pisa al volver a analizar)
  estado: EstadoRegistro;
  motivo: string;
  importeSolicitado: number | null;
  importeConcedido: number | null;
  notas: string;
  analizadoEn: string;
  actualizadoEn: string;
  /** El último análisis, sin documentos, para poder abrirlo desde el registro. */
  analisis: Analisis;
}

export function claveDe(a: Analisis): string {
  if (a.bdns?.codigo) return `bdns:${a.bdns.codigo}`;
  return `titulo:${normalizar(a.ficha.nombre?.valor ?? a.documentos[0]?.nombre ?? 'sin título').slice(0, 160)}`;
}

/** Entrada a partir de un análisis; si ya existía, conserva lo que decidió y anotó la persona. */
export function entradaDesde(a: Analisis, previa?: EntradaRegistro | null, ahora = new Date().toISOString()): EntradaRegistro {
  const { paginas: _p, fuentes: _f, ...ligero } = a;
  const f = a.ficha;
  return {
    clave: claveDe(a),
    codigoBdns: a.bdns?.codigo ?? previa?.codigoBdns ?? null,
    titulo: f.nombre?.valor || a.bdns?.titulo || a.documentos[0]?.nombre || 'Convocatoria sin título',
    organismo: f.organismo?.valor ?? a.bdns?.organo ?? null,
    presupuesto: f.presupuesto_total?.importe ?? a.bdns?.presupuesto ?? null,
    finSolicitud: f.fechas?.fin_solicitud_fecha ?? a.bdns?.fechaFin ?? null,
    plazoTexto: f.fechas?.fin_solicitud?.valor ?? a.bdns?.textoFin ?? null,
    recomendacion: a.calculo.recomendacion,
    puntuacion: a.calculo.total,
    estado: previa?.estado ?? 'estudiando',
    motivo: previa?.motivo ?? '',
    importeSolicitado: previa?.importeSolicitado ?? null,
    importeConcedido: previa?.importeConcedido ?? null,
    notas: previa?.notas ?? '',
    analizadoEn: ahora,
    actualizadoEn: ahora,
    analisis: ligero,
  };
}

// ── Almacén ──

export async function registrarAnalisis(a: Analisis): Promise<EntradaRegistro> {
  const previa = (await leer<EntradaRegistro>(REGISTRO, claveDe(a))) ?? null;
  const e = entradaDesde(a, previa);
  await guardar(REGISTRO, e);
  return e;
}

export const leerEntrada = (clave: string) => leer<EntradaRegistro>(REGISTRO, clave);
export const listarRegistro = async () => (await leerTodo<EntradaRegistro>(REGISTRO)).sort((a, b) => b.actualizadoEn.localeCompare(a.actualizadoEn));
export const borrarEntrada = (clave: string) => borrar(REGISTRO, clave);

export async function actualizarEntrada(clave: string, cambios: Partial<Pick<EntradaRegistro, 'estado' | 'motivo' | 'importeSolicitado' | 'importeConcedido' | 'notas'>>): Promise<EntradaRegistro | null> {
  const e = await leer<EntradaRegistro>(REGISTRO, clave);
  if (!e) return null;
  const nueva = { ...e, ...cambios, actualizadoEn: new Date().toISOString() };
  await guardar(REGISTRO, nueva);
  return nueva;
}

// ── Copia de seguridad ──

export function copiaRegistro(entradas: EntradaRegistro[]): string {
  return JSON.stringify({ tipo: 'registro-analizador-ayudas', version: 1, exportado: new Date().toISOString(), entradas }, null, 2);
}

/** Lee una copia. No borra nada: añade o actualiza (si la misma convocatoria está en las dos, gana la más reciente). */
export function leerCopia(texto: string): EntradaRegistro[] {
  let datos: any;
  try {
    datos = JSON.parse(texto);
  } catch {
    throw new Error('El archivo no es una copia del registro (no es JSON).');
  }
  if (datos?.tipo !== 'registro-analizador-ayudas' || !Array.isArray(datos.entradas)) throw new Error('El archivo no es una copia del registro del analizador.');
  return datos.entradas.filter((e: any) => typeof e?.clave === 'string' && typeof e?.titulo === 'string' && e?.analisis?.ficha && ESTADOS.includes(e.estado));
}

export async function importarCopia(entradas: EntradaRegistro[]): Promise<{ nuevas: number; actualizadas: number; sinCambios: number }> {
  const r = { nuevas: 0, actualizadas: 0, sinCambios: 0 };
  for (const e of entradas) {
    const actual = await leer<EntradaRegistro>(REGISTRO, e.clave);
    if (!actual) r.nuevas++;
    else if (e.actualizadoEn > actual.actualizadoEn) r.actualizadas++;
    else {
      r.sinCambios++;
      continue;
    }
    await guardar(REGISTRO, e);
  }
  return r;
}

// ── CSV (Excel) ──

export function registroCsv(entradas: EntradaRegistro[], lang: 'castellano' | 'gallego'): string {
  const gl = lang === 'gallego';
  const cab = gl
    ? ['Código BDNS', 'Convocatoria', 'Organismo', 'Orzamento total', 'Fin de solicitudes', 'Prazo (texto)', 'Puntuación', 'Recomendación', 'Estado', 'Motivo', 'Importe solicitado', 'Importe concedido', 'Notas', 'Analizada', 'Actualizada']
    : ['Código BDNS', 'Convocatoria', 'Organismo', 'Presupuesto total', 'Fin de solicitudes', 'Plazo (texto)', 'Puntuación', 'Recomendación', 'Estado', 'Motivo', 'Importe solicitado', 'Importe concedido', 'Notas', 'Analizada', 'Actualizada'];
  // Formato español para Excel: punto y coma, coma decimal y BOM para que abra bien los acentos
  const num = (n: number | null) => (n == null ? '' : String(n).replace('.', ','));
  const celda = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const filas = entradas.map((e) => [
    e.codigoBdns ?? '',
    e.titulo,
    e.organismo ?? '',
    num(e.presupuesto),
    e.finSolicitud ?? '',
    e.finSolicitud ? '' : e.plazoTexto ?? '',
    num(e.puntuacion),
    e.recomendacion,
    NOMBRE_ESTADO[e.estado][gl ? 1 : 0],
    e.motivo,
    num(e.importeSolicitado),
    num(e.importeConcedido),
    e.notas,
    e.analizadoEn.slice(0, 10),
    e.actualizadoEn.slice(0, 10),
  ]);
  return '﻿' + [cab, ...filas].map((f) => f.map(celda).join(';')).join('\r\n');
}

// ── Panel ──

const sumarDias = (f: string, n: number) => {
  const d = new Date(`${f}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export interface ResumenPanel {
  total: number;
  porEstado: Record<EstadoRegistro, number>;
  /** En estudio o para presentar, con cierre en los próximos 30 días (lo más urgente primero). */
  proximas: EntradaRegistro[];
  /** En estudio o para presentar, pero con el plazo ya cerrado o probablemente cerrado: hay que actualizarlas. */
  cerradasEnMarcha: EntradaRegistro[];
  solicitado: number;
  concedido: number;
}

export function resumenPanel(entradas: EntradaRegistro[], hoy: string): ResumenPanel {
  const porEstado = Object.fromEntries(ESTADOS.map((e) => [e, 0])) as Record<EstadoRegistro, number>;
  for (const e of entradas) porEstado[e.estado]++;
  const limite = sumarDias(hoy, 30);
  const enMarcha = entradas.filter((e) => EN_MARCHA.includes(e.estado));
  return {
    total: entradas.length,
    porEstado,
    proximas: enMarcha.filter((e) => e.finSolicitud && e.finSolicitud >= hoy && e.finSolicitud <= limite).sort((a, b) => a.finSolicitud!.localeCompare(b.finSolicitud!)),
    cerradasEnMarcha: enMarcha.filter((e) => (e.finSolicitud && e.finSolicitud < hoy) || e.recomendacion === 'CERRADA' || e.recomendacion === 'PROBABLEMENTE_CERRADA'),
    solicitado: entradas.reduce((s, e) => s + (e.importeSolicitado ?? 0), 0),
    concedido: entradas.reduce((s, e) => s + (e.importeConcedido ?? 0), 0),
  };
}
