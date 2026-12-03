// Almacén del navegador (IndexedDB) para lo que no cabe en el historial: los documentos de cada análisis y el
// registro permanente. Todo queda en este navegador; el registro se puede copiar a un archivo.
import type { Documento } from './documentos';

const BD = 'analizador-ayudas';
const VERSION = 1;
export const DOCUMENTOS = 'documentos';
export const REGISTRO = 'registro';

let abierta: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Este navegador no permite guardar datos (IndexedDB).'));
  if (!abierta) {
    abierta = new Promise((ok, mal) => {
      const p = indexedDB.open(BD, VERSION);
      p.onupgradeneeded = () => {
        const db = p.result;
        if (!db.objectStoreNames.contains(DOCUMENTOS)) db.createObjectStore(DOCUMENTOS, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(REGISTRO)) db.createObjectStore(REGISTRO, { keyPath: 'clave' });
      };
      p.onsuccess = () => ok(p.result);
      p.onerror = () => {
        abierta = null;
        mal(p.error ?? new Error('No se pudo abrir el almacén del navegador.'));
      };
    });
  }
  return abierta;
}

function peticion<T>(almacen: string, modo: IDBTransactionMode, hacer: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return abrir().then(
    (db) =>
      new Promise<T>((ok, mal) => {
        const t = db.transaction(almacen, modo);
        const r = hacer(t.objectStore(almacen));
        t.oncomplete = () => ok(r.result);
        t.onerror = () => mal(t.error ?? r.error);
        t.onabort = () => mal(t.error ?? new Error('Operación cancelada: puede que el navegador no tenga espacio.'));
      })
  );
}

export const leer = <T>(almacen: string, clave: IDBValidKey) => peticion<T | undefined>(almacen, 'readonly', (s) => s.get(clave));
export const leerTodo = <T>(almacen: string) => peticion<T[]>(almacen, 'readonly', (s) => s.getAll());
export const guardar = <T>(almacen: string, valor: T) => peticion(almacen, 'readwrite', (s) => s.put(valor));
export const borrar = (almacen: string, clave: IDBValidKey) => peticion(almacen, 'readwrite', (s) => s.delete(clave));
export const claves = (almacen: string) => peticion<IDBValidKey[]>(almacen, 'readonly', (s) => s.getAllKeys());

// ── Documentos del historial ──

/** Tamaño máximo de los documentos de un análisis para guardarlos (los muy grandes no se guardan). */
export const MAX_GUARDADO = 60 * 1024 * 1024;

interface DocumentosGuardados {
  id: number;
  fuentes: Documento[];
  bytes: number;
}

/** Guarda los documentos de un análisis del historial. Devuelve false si no se guardan (demasiado grandes o sin espacio). */
export async function guardarDocumentos(id: number, fuentes: Documento[]): Promise<boolean> {
  const bytes = fuentes.reduce((s, f) => s + f.bytes, 0);
  if (!fuentes.length || bytes > MAX_GUARDADO) return false;
  try {
    await guardar<DocumentosGuardados>(DOCUMENTOS, { id, fuentes, bytes });
    return true;
  } catch {
    return false;
  }
}

export async function leerDocumentos(id: number): Promise<Documento[] | null> {
  try {
    return (await leer<DocumentosGuardados>(DOCUMENTOS, id))?.fuentes ?? null;
  } catch {
    return null;
  }
}

/** Borra los documentos de los análisis que ya no están en el historial. */
export async function podarDocumentos(idsVigentes: number[]): Promise<void> {
  try {
    const vigentes = new Set(idsVigentes);
    for (const k of await claves(DOCUMENTOS)) if (!vigentes.has(Number(k))) await borrar(DOCUMENTOS, k);
  } catch {
    // Si el almacén no está disponible no hay nada que podar
  }
}

/** Cuánto ocupan los documentos guardados. */
export async function ocupacionDocumentos(): Promise<{ analisis: number; bytes: number }> {
  try {
    const todo = await leerTodo<DocumentosGuardados>(DOCUMENTOS);
    return { analisis: todo.length, bytes: todo.reduce((s, d) => s + d.bytes, 0) };
  } catch {
    return { analisis: 0, bytes: 0 };
  }
}
