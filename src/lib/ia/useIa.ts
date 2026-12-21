import { useCallback, useEffect, useState } from 'react';
import { migrarAntigua } from './externos';
import { NOMBRE_PROVEEDOR, type ConfigIa } from './tipos';

// Configuración de IA en el navegador: sessionStorage por defecto (se borra al cerrar la pestaña)
// o localStorage si el usuario marca «Recordar». La lectura y escritura pueden fallar (navegación privada).

const CLAVE = 'analizador.ia';

function leer(): { config: ConfigIa | null; recordar: boolean } {
  for (const [almacen, recordar] of [
    [() => localStorage, true],
    [() => sessionStorage, false],
  ] as const) {
    try {
      const v = almacen().getItem(CLAVE);
      if (!v) continue;
      const config = JSON.parse(v);
      if (config?.proveedor in NOMBRE_PROVEEDOR) return { config, recordar };
      // Un proveedor que esta versión no ofrece: se borra, con su clave
      almacen().removeItem(CLAVE);
    } catch {
      // almacenamiento no disponible
    }
  }
  try {
    const config = migrarAntigua();
    if (config) {
      localStorage.setItem(CLAVE, JSON.stringify(config));
      return { config, recordar: true };
    }
  } catch {
    // almacenamiento no disponible
  }
  return { config: null, recordar: false };
}

export function guardarIa(config: ConfigIa | null, recordar: boolean) {
  for (const almacen of [() => localStorage, () => sessionStorage]) {
    try {
      almacen().removeItem(CLAVE);
    } catch {
      // almacenamiento no disponible
    }
  }
  if (config) {
    try {
      (recordar ? localStorage : sessionStorage).setItem(CLAVE, JSON.stringify(config));
    } catch {
      // almacenamiento no disponible: la configuración dura hasta recargar la página
    }
  }
  window.dispatchEvent(new CustomEvent('ia-cambiada', { detail: config }));
}

/** Configuración de IA elegida en este navegador (null si no hay ninguna). */
export function useIa() {
  const [estado, setEstado] = useState(leer);
  useEffect(() => {
    const alCambiar = (e: Event) => setEstado({ config: (e as CustomEvent<ConfigIa | null>).detail, recordar: leer().recordar });
    window.addEventListener('ia-cambiada', alCambiar);
    return () => window.removeEventListener('ia-cambiada', alCambiar);
  }, []);
  const guardar = useCallback((config: ConfigIa | null, recordar: boolean) => guardarIa(config, recordar), []);
  return { config: estado.config, recordar: estado.recordar, guardar };
}
