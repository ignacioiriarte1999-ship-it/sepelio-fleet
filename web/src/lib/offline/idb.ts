"use client";
import type { Almacen, ItemCola } from "./cola";

const BD = "sepelio-fleet";
const STORE = "cola-combustible";

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, mal) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: "id" }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
}

const tx = async <T,>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await abrir();
  return new Promise((ok, mal) => {
    const r = f(db.transaction(STORE, modo).objectStore(STORE));
    r.onsuccess = () => { ok(r.result); db.close(); };
    r.onerror = () => { mal(r.error); db.close(); };
  });
};

/** Almacén en IndexedDB del navegador. Guarda solo datos de la carga (sin datos personales). */
export const almacenIndexedDB = (): Almacen => ({
  listar: () => tx<ItemCola[]>("readonly", (s) => s.getAll()),
  guardar: async (i) => void (await tx("readwrite", (s) => s.put(i))),
  borrar: async (id) => void (await tx("readwrite", (s) => s.delete(id))),
});
