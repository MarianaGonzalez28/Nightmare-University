'use strict';

/* ==========================================================
   db.js:
   - Puntajes: se leen desde Cloud Firestore (colección "scores"
     del proyecto nightmareuniversity-4a08b) con respaldo en
     IndexedDB para funcionar sin conexión y actualizarse al
     recuperar red.
   - Cuentas, sesión y caché local: IndexedDB (idb) + respaldo
     en localStorage para funcionamiento offline.
   ========================================================== */
const DB = (() => {
  const FIRESTORE_PROJECT_ID = 'nightmareuniversity-4a08b';
  const FIRESTORE_SCORES_URL =
    `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents/scores`;

  const NOMBRE_DB = 'nightmare-university-db';
  const VERSION_DB = 5;
  const TABLA_PERFIL = 'perfil';
  const TABLA_PUNTAJES = 'puntajes';
  const TABLA_USUARIOS = 'usuarios';
  const TABLA_CACHE_SCORES = 'cacheScores';
  const TABLA_CACHE_SESION = 'cacheSesion';

  const CLAVE_SESION = 'sesion-correo';
  const CLAVE_CACHE_USUARIO = 'cache-usuario-activo';
  const CLAVE_CACHE_USUARIOS_FALLBACK = 'cache-usuarios-fallback';
  const CLAVE_ULTIMO = 'ultimo-puntaje-id';
  const MAX_NOMBRE = 20;

  let ultimoRankingDesdeCache = false;

  const dbPromise = typeof idb !== 'undefined'
    ? idb.openDB(NOMBRE_DB, VERSION_DB, {
        upgrade(db) {
          if (!db.objectStoreNames.contains(TABLA_PERFIL)) {
            db.createObjectStore(TABLA_PERFIL);
          }
          if (!db.objectStoreNames.contains(TABLA_USUARIOS)) {
            const usuarios = db.createObjectStore(TABLA_USUARIOS, { keyPath: 'correo' });
            usuarios.createIndex('usuario', 'usuarioMin', { unique: true });
          }
          if (!db.objectStoreNames.contains(TABLA_PUNTAJES)) {
            db.createObjectStore(TABLA_PUNTAJES, { keyPath: 'id', autoIncrement: true });
          }
          if (!db.objectStoreNames.contains(TABLA_CACHE_SCORES)) {
            db.createObjectStore(TABLA_CACHE_SCORES, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(TABLA_CACHE_SESION)) {
            db.createObjectStore(TABLA_CACHE_SESION, { keyPath: 'clave' });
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

  function leerUsuariosFallback() {
    try {
      const raw = localStorage.getItem(CLAVE_CACHE_USUARIOS_FALLBACK);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function guardarUsuariosFallback(lista) {
    try {
      localStorage.setItem(CLAVE_CACHE_USUARIOS_FALLBACK, JSON.stringify(lista));
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }

  async function guardarCacheScores(filas) {
    const db = await dbPromise;
    if (!db) return;
    const tx = db.transaction(TABLA_CACHE_SCORES, 'readwrite');
    await tx.store.clear();
    for (const fila of filas) {
      await tx.store.put(fila);
    }
    await tx.done;
  }

  async function leerCacheScores() {
    const filas = await obtenerDeIndexedDB(TABLA_CACHE_SCORES);
    return [...filas]
      .sort((a, b) => b.puntos - a.puntos || a.tiempo - b.tiempo || a.fecha - b.fecha)
      .map((f, i) => ({ ...f, posicion: i + 1 }));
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

  function normalizarFilasFirestore(docs) {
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

  async function huella(clave, sal) {
    const datos = new TextEncoder().encode(sal + clave);
    const buffer = await crypto.subtle.digest('SHA-256', datos);
    return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  const publico = (u) => ({
    correo: u.correo,
    usuario: u.usuario,
    creado: u.creado,
    ultimoAcceso: u.ultimoAcceso ?? u.creado,
  });

  async function guardarCacheSesion(usuarioPublico) {
    try {
      localStorage.setItem(CLAVE_CACHE_USUARIO, JSON.stringify(usuarioPublico));
    } catch {
      // Ignorar si no hay localStorage
    }
    await guardarEnIndexedDB(TABLA_CACHE_SESION, {
      clave: 'activa',
      usuario: usuarioPublico,
      actualizado: Date.now(),
    });
  }

  async function limpiarCacheSesion() {
    localStorage.removeItem(CLAVE_SESION);
    localStorage.removeItem(CLAVE_CACHE_USUARIO);
    await borrarDeIndexedDB(TABLA_CACHE_SESION, 'activa');
  }

  async function leerCacheSesion() {
    const db = await dbPromise;
    if (db) {
      const registro = await db.get(TABLA_CACHE_SESION, 'activa');
      if (registro?.usuario) return registro.usuario;
    }
    try {
      const raw = localStorage.getItem(CLAVE_CACHE_USUARIO);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  /* ---------- PUNTAJES (Firestore + caché IndexedDB) ---------- */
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
    try {
      const res = await fetch(FIRESTORE_SCORES_URL);
      if (!res.ok) {
        throw new Error(`No se pudieron cargar los puntajes (${res.status}).`);
      }

      const data = await res.json();
      const docs = Array.isArray(data.documents) ? data.documents : [];
      const filas = normalizarFilasFirestore(docs);

      await guardarCacheScores(filas);
      ultimoRankingDesdeCache = false;
      return filas;
    } catch (err) {
      const cacheadas = await leerCacheScores();
      if (cacheadas.length) {
        ultimoRankingDesdeCache = true;
        return cacheadas;
      }
      ultimoRankingDesdeCache = false;
      throw err;
    }
  }

  function esDesdeCache() {
    return ultimoRankingDesdeCache;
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

  /* ---------- CUENTAS Y CACHÉ DE SESIÓN ---------- */
  async function registrarUsuario({ usuario, correo, clave }) {
    correo = String(correo ?? '').trim().toLowerCase();
    usuario = String(usuario ?? '').trim().replace(/\s+/g, ' ');
    clave = String(clave ?? '');

    if (usuario.length < 3) {
      throw new Error('El nombre de usuario necesita al menos 3 caracteres.');
    }
    if (!/^\S+@\S+\.\S+$/.test(correo)) {
      throw new Error('Escribe un correo válido.');
    }
    if (clave.length < 6) {
      throw new Error('La contraseña necesita al menos 6 caracteres.');
    }

    const db = await dbPromise;
    const sal = crypto.randomUUID();
    const ahora = Date.now();
    const registro = {
      correo,
      usuario,
      usuarioMin: usuario.toLowerCase(),
      sal,
      clave: await huella(clave, sal),
      creado: ahora,
      ultimoAcceso: ahora,
    };

    if (db) {
      if (await db.get(TABLA_USUARIOS, correo)) {
        throw new Error('Ya existe una cuenta con ese correo.');
      }
      if (await db.getFromIndex(TABLA_USUARIOS, 'usuario', usuario.toLowerCase())) {
        throw new Error('Ese nombre de usuario ya está ocupado.');
      }
      await db.add(TABLA_USUARIOS, registro);
    }

    const fallback = leerUsuariosFallback();
    if (fallback.some((x) => x.correo === correo)) {
      throw new Error('Ya existe una cuenta con ese correo.');
    }
    if (fallback.some((x) => x.usuarioMin === usuario.toLowerCase())) {
      throw new Error('Ese nombre de usuario ya está ocupado.');
    }
    fallback.push(registro);
    guardarUsuariosFallback(fallback);

    const perfilPublico = publico(registro);
    await guardarCacheSesion(perfilPublico);
    return perfilPublico;
  }

  async function iniciarSesion(correo, clave) {
    correo = String(correo ?? '').trim().toLowerCase();
    clave = String(clave ?? '');

    if (!correo || !clave) {
      throw new Error('Escribe tu correo y tu contraseña.');
    }

    const db = await dbPromise;
    let u = db ? await db.get(TABLA_USUARIOS, correo) : null;

    if (!u) {
      u = leerUsuariosFallback().find((x) => x.correo === correo) || null;
    }

    if (!u || (await huella(clave, u.sal)) !== u.clave) {
      throw new Error('Correo o contraseña incorrectos.');
    }

    const actualizado = { ...u, ultimoAcceso: Date.now() };
    if (db) {
      await db.put(TABLA_USUARIOS, actualizado);
    }

    const fallback = leerUsuariosFallback();
    const idx = fallback.findIndex((x) => x.correo === correo);
    if (idx >= 0) {
      fallback[idx] = actualizado;
      guardarUsuariosFallback(fallback);
    }

    localStorage.setItem(CLAVE_SESION, correo);
    const perfilPublico = publico(actualizado);
    await guardarCacheSesion(perfilPublico);
    return perfilPublico;
  }

  async function cerrarSesion() {
    await limpiarCacheSesion();
  }

  async function usuarioActual() {
    const correo = localStorage.getItem(CLAVE_SESION);
    if (!correo) {
      return leerCacheSesion();
    }

    const db = await dbPromise;
    let u = db ? await db.get(TABLA_USUARIOS, correo) : null;
    if (!u) {
      u = leerUsuariosFallback().find((x) => x.correo === correo) || null;
    }

    if (!u) {
      const cacheada = await leerCacheSesion();
      if (cacheada?.correo === correo) return cacheada;
      await limpiarCacheSesion();
      return null;
    }

    const perfilPublico = publico(u);
    await guardarCacheSesion(perfilPublico);
    return perfilPublico;
  }

  async function iniciar() {
    await dbPromise;
  }

  /* ---------- PERFIL DEL APP SHELL ---------- */
  async function guardarPerfil(perfil) {
    const db = await dbPromise;
    await db.put(TABLA_PERFIL, perfil, 'usuario_activo');
  }

  async function leerPerfil() {
    const db = await dbPromise;
    return db.get(TABLA_PERFIL, 'usuario_activo');
  }

  return {
    guardarPerfil,
    leerPerfil,
    iniciar,
    guardarPuntaje,
    ranking,
    esDesdeCache,
    miUltimoPuntaje,
    borrarDemo,
    registrarUsuario,
    iniciarSesion,
    cerrarSesion,
    usuarioActual,
  };
})();