// posts.js: Firestore -> onSnapshot -> IndexedDB -> #feed
import { db } from './firebase-config.js';
import {
  collection, addDoc, query, orderBy, onSnapshot, serverTimestamp, getDocsFromServer,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const feed = document.querySelector('#feed');
const estado = document.querySelector('#feed-estado');
const modal = document.querySelector('#modal-post');
const form = document.querySelector('#form-post');
const error = document.querySelector('#post-error');

// Base local aparte, para no mezclarla con la de usuarios y puntajes
const local = window.idb.openDB('nightmare-posts-db', 2, {
  upgrade(base) {
    for (const nombre of ['posts', 'sync-posts']) {
      if (!base.objectStoreNames.contains(nombre)) base.createObjectStore(nombre, { keyPath: 'id' });
    }
  },
});

function crear(etiqueta, clase, texto) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto; // evita inyección de HTML
  return e;
}

let filtro = '';
const normalizar = (t) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function filtrarFeed(texto) {
  filtro = normalizar(texto.trim());
  return renderizar();
}

export async function recargarFeed() {
  try {
    const snapshot = await getDocsFromServer(query(collection(db, 'posts'), orderBy('createdAt', 'desc')));
    await guardarLocal(snapshot);
    estado.textContent = 'Contenido actualizado.';
  } catch (e) {
    console.warn('No se pudo recargar:', e);
    estado.textContent = 'Sin conexión: mostrando lo guardado.';
  }
  await renderizar();
}

// El feed SIEMPRE se dibuja con lo que hay en IndexedDB
async function renderizar() {
  const base = await local;
  const enCola = (await base.getAll('sync-posts')).map((p) => ({ ...p, sinRed: true }));
  const posts = (await base.getAll('posts')).filter((p) => !enCola.some((c) => c.id === p.id));
  posts.push(...enCola);
  posts.sort((a, b) => b.fecha - a.fecha);

  const visibles = posts.filter((p) => normalizar(`${p.autor} ${p.texto}`).includes(filtro));

  if (!visibles.length) {
    const aviso = filtro ? 'No hay publicaciones que coincidan.' : 'Aún no hay publicaciones. Escribe la primera.';
    feed.replaceChildren(crear('p', 'azul', aviso));
    return;
  }

  feed.replaceChildren(...visibles.map((p) => {
    const tarjeta = crear('article', 'tarjeta post');
    const fecha = new Date(p.fecha).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
    tarjeta.append(
      crear('b', null, p.autor),
      crear('p', null, p.texto),
      crear('span', 'azul', p.pendiente ? `${fecha} (enviando)` : fecha),
    );
    if (p.sinRed) tarjeta.append(crear('span', 'insignia', 'Pendiente de red'));
    return tarjeta;
  }));
}

// Copia la "foto" de Firestore a IndexedDB
async function guardarLocal(snapshot) {
  const tx = (await local).transaction('posts', 'readwrite');
  // Si los datos vienen del servidor se reemplaza todo (así se reflejan los borrados).
  // Sin conexión solo se agregan, para no perder lo ya guardado.
  if (!snapshot.metadata.fromCache) await tx.store.clear();
  for (const doc of snapshot.docs) {
    const d = doc.data({ serverTimestamps: 'estimate' });
    await tx.store.put({
      id: doc.id,
      autor: d.autor ?? 'Anónimo',
      texto: d.texto ?? '',
      fecha: d.createdAt?.toMillis() ?? Date.now(),
      pendiente: doc.metadata.hasPendingWrites,
    });
  }
  await tx.done;
}

// 1) Pinta de inmediato lo guardado
renderizar();

// 2) Escucha en tiempo real
let cola = Promise.resolve(); // procesa los cambios en orden
onSnapshot(
  query(collection(db, 'posts'), orderBy('createdAt', 'desc')),
  { includeMetadataChanges: true },
  (snapshot) => {
    cola = cola
      .then(() => guardarLocal(snapshot))
      .then(renderizar)
      .then(() => {
        estado.textContent = snapshot.metadata.fromCache
          ? 'Sin conexión: mostrando lo guardado.'
          : 'Sincronizado en tiempo real.';
      })
      .catch((e) => console.error('Error al actualizar el feed:', e));
  },
  (e) => {
    console.error('onSnapshot:', e);
    estado.textContent = 'No se pudo conectar con Firestore. Revisa la configuración y las reglas.';
  },
);

// 3) Modal y publicación
document.querySelector('#btn-nuevo-post').addEventListener('click', () => {
  error.textContent = '';
  modal.showModal();
});
document.querySelector('#post-cancelar').addEventListener('click', () => modal.close());

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const autor = form.autor.value.trim();
  const texto = form.texto.value.trim();
  if (!autor || !texto) {
    error.textContent = 'Escribe tu nombre y un mensaje.';
    return;
  }
  if (!navigator.onLine) {
    encolar(autor, texto).catch((err) => console.error('No se pudo encolar:', err));
    form.reset();
    modal.close();
    return;
  }
  // Sin await: onSnapshot muestra la tarjeta antes de que responda el servidor
  addDoc(collection(db, 'posts'), { autor, texto, createdAt: serverTimestamp() })
    .catch((err) => {
      console.error(err);
      estado.textContent = 'No se pudo publicar. Revisa las reglas de Firestore.';
    });
  form.reset();
  modal.close();
});

// 4) Cola sin conexión (la envía sw.js)
async function encolar(autor, texto) {
  await (await local).put('sync-posts', { id: crypto.randomUUID(), autor, texto, fecha: Date.now() });
  await renderizar();
  const registro = await navigator.serviceWorker.ready;
  await registro.sync?.register('sync-posts');
}

async function pedirSincronizacion() {
  const registro = await navigator.serviceWorker.ready;
  registro.active.postMessage('sincronizar');
}

window.addEventListener('online', pedirSincronizacion);
document.querySelector('#btn-sync').addEventListener('click', pedirSincronizacion);
navigator.serviceWorker.addEventListener('message', (e) => {
  if (e.data === 'cola-actualizada') renderizar();
});
if (navigator.onLine) pedirSincronizacion();

document.querySelector('#btn-flotante').addEventListener('click', () => {
  document.querySelector('#btn-nuevo-post').click();
});
