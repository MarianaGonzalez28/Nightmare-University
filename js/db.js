'use strict';

/* ==========================================================
   db.js:
   - Puntajes: se leen en tiempo real desde Cloud Firestore
     (colección "scores" del proyecto nightmareuniversity-4a08b).
   - Cuentas y respaldo local: IndexedDB (idb).
   ========================================================== */
const DB = (() => {
  const FIRESTORE_PROJECT_ID = 'nightmareuniversity-4a08b';
  const FIRESTORE_SCORES_URL =
    `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents/scores`;

  const NOMBRE_DB = 'nightmare-university-db';
  const VERSION_DB = 1;
  const TABLA_PUNTAJES = 'puntajes';
  const TABLA_USUARIOS = 'usuarios';

  const CLAVE_SESION = 'sesion-correo';
  const CLAVE_ULTIMO = 'ultimo-puntaje-id';
  const MAX_NOMBRE = 20;

  const dbPromise = typeof idb !== 'undefined'
    ? idb.openDB(NOMBRE_DB, VERSION_DB, {
        upgrade(db) {
          if (!db.objectStoreNames.contains(TABLA_USUARIOS)) {
            const usuarios = db.createObjectStore(TABLA_USUARIOS, { keyPath: 'correo' });
            usuarios.createIndex('usuario', 'usuarioMin', { unique: true });
          }
          if (!db.objectStoreNames.contains(TABLA_PUNTAJES)) {
            db.createObjectStore(TABLA_PUNTAJES, { keyPath: 'id', autoIncrement: true });
          }
        },
      })
    : Promise.resolve(null);

  async function guardarEnIndexedDB(tabla, objeto) {
    const db = await dbPromise;
    if (!db) return Date.now();
    return db.put(tabla, objeto);
  }

  async function obtenerDeIndexedDB(tabla) {
    const db = await dbPromise;
    if (!db) return [];
    return db.getAll(tabla);
  }

  async function borrarDeIndexedDB(tabla, llave) {
    const db = await dbPromise;
    if (!db) return;
    return db.delete(tabla, llave);
  }

  function leerCampo(fields, clave) {
    const val = fields?.[clave];
    if (!val) return undefined;
    if ('stringValue' in val) return val.stringValue;
    if ('integerValue' in val) return Number(val.integerValue);
    if ('doubleValue' in val) return Number(val.doubleValue);
    if ('timestampValue' in val) return Date.parse(val.timestampValue);
    return undefined;
  }

  async function huella(clave, sal) {
    const datos = new TextEncoder().encode(sal + clave);
    const buffer = await crypto.subtle.digest('SHA-256', datos);
    return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  const publico = (u) => ({ correo: u.correo, usuario: u.usuario, creado: u.creado });

  /* ---------- PUNTAJES (Firestore) ---------- */
  async function guardarPuntaje(nombre, puntos) {
    nombre = String(nombre ?? '').trim().replace(/\s+/g, ' ');
    puntos = Number(puntos);
    if (!nombre || nombre.length > MAX_NOMBRE) {
      throw new Error(`Escribe tu nombre (máximo ${MAX_NOMBRE} caracteres).`);
    }
    if (!Number.isFinite(puntos) || puntos < 0) {
      throw new Error('El puntaje no es válido.');
    }
    const registro = { nombre, puntos: Math.round(puntos), fecha: Date.now() };
    registro.id = await guardarEnIndexedDB(TABLA_PUNTAJES, registro);
    localStorage.setItem(CLAVE_ULTIMO, String(registro.id));
    return registro;
  }

  async function ranking() {
    const res = await fetch(FIRESTORE_SCORES_URL);
    if (!res.ok) {
      throw new Error(`No se pudieron cargar los puntajes (${res.status}).`);
    }

    const data = await res.json();
    const docs = Array.isArray(data.documents) ? data.documents : [];

    const filas = docs
      .map((doc) => {
        const f = doc.fields || {};
        const nombre = leerCampo(f, 'playerName') ?? leerCampo(f, 'nombre') ?? 'Jugador';
        const monedas = leerCampo(f, 'coins') ?? 0;
        const vidas = leerCampo(f, 'lives') ?? 0;
        const tiempo = leerCampo(f, 'elapsedTime') ?? 0;
        const formattedTime = leerCampo(f, 'formattedTime') ?? '';
        const puntos = leerCampo(f, 'puntos') ?? (monedas * 100 + vidas * 50);
        const fecha = leerCampo(f, 'createdAt') ?? leerCampo(f, 'fecha') ?? Date.now();

        return {
          id: doc.name.split('/').pop(),
          nombre,
          puntos,
          monedas,
          vidas,
          tiempo,
          formattedTime,
          fecha,
        };
      })
      .sort((a, b) => b.puntos - a.puntos || a.tiempo - b.tiempo || a.fecha - b.fecha);

    filas.forEach((f, i) => {
      f.posicion = i + 1;
    });

    return filas;
  }

  async function miUltimoPuntaje() {
    const id = Number(localStorage.getItem(CLAVE_ULTIMO));
    if (!id) return null;
    return (await ranking()).find((f) => f.id === id) || null;
  }

  async function borrarDemo() {
    const todos = await obtenerDeIndexedDB(TABLA_PUNTAJES);
    for (const p of todos.filter((x) => x.demo)) {
      await borrarDeIndexedDB(TABLA_PUNTAJES, p.id);
    }
  }

  /* ---------- CUENTAS ---------- */
  async function registrarUsuario({ usuario, correo, clave }) {
    const db = await dbPromise;
    if (!db) throw new Error('Base de datos local no disponible.');
    correo = correo.trim().toLowerCase();
    usuario = usuario.trim();

    if (await db.get(TABLA_USUARIOS, correo)) {
      throw new Error('Ya existe una cuenta con ese correo.');
    }
    if (await db.getFromIndex(TABLA_USUARIOS, 'usuario', usuario.toLowerCase())) {
      throw new Error('Ese nombre de usuario ya está ocupado.');
    }

    const sal = crypto.randomUUID();
    const registro = {
      correo,
      usuario,
      usuarioMin: usuario.toLowerCase(),
      sal,
      clave: await huella(clave, sal),
      creado: Date.now(),
    };
    await db.add(TABLA_USUARIOS, registro);
    return publico(registro);
  }

  async function iniciarSesion(correo, clave) {
    const db = await dbPromise;
    if (!db) throw new Error('Base de datos local no disponible.');
    correo = correo.trim().toLowerCase();
    const u = await db.get(TABLA_USUARIOS, correo);
    if (!u || (await huella(clave, u.sal)) !== u.clave) {
      throw new Error('Correo o contraseña incorrectos.');
    }
    localStorage.setItem(CLAVE_SESION, correo);
    return publico(u);
  }

  function cerrarSesion() {
    localStorage.removeItem(CLAVE_SESION);
  }

  async function usuarioActual() {
    const correo = localStorage.getItem(CLAVE_SESION);
    if (!correo) return null;
    const db = await dbPromise;
    if (!db) return null;
    const u = await db.get(TABLA_USUARIOS, correo);
    if (!u) {
      cerrarSesion();
      return null;
    }
    return publico(u);
  }

  async function iniciar() {
    await dbPromise;
  }

  return {
    iniciar,
    guardarPuntaje,
    ranking,
    miUltimoPuntaje,
    borrarDemo,
    registrarUsuario,
    iniciarSesion,
    cerrarSesion,
    usuarioActual,
  };
})();