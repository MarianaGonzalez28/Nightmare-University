
// Si cambio algún archivo de la app, subo la versión (v16, v17...)
// sw.js - Service Worker de Nightmare University
// Estrategia: Cache First (primero busca en caché, si no está va a internet)

const CACHE_NAME = 'nightmare-university-shell-v31';

// Archivos que se guardan al instalar la app
const archivos = [
    './',
    'index.html',
    'css/style.css',
    'js/db.js',
    'js/app.js',
    'js/firebase-config.js',
    'js/posts.js',
    'js/recargar.js',
    'js/busqueda.js',
    'js/perfil-modal.js',
    'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js',
    'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js',
    'manifest.json',
    'images/logo192.png',
    'images/logo512.png',
    'images/Hector.png',
    'images/Mariana.png',
    'images/fondo_n1.jpeg',
    'images/fondo_n2.jpeg',
    'images/victor.png',
    'images/emiliano.png',
    'https://cdn.jsdelivr.net/npm/idb@7.1.1/build/umd.js'
];

// INSTALL: guarda los archivos en la caché
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            console.log('SW: Guardando archivos en la caché...');
            // Se guardan uno por uno para que, si falla uno, los demás sí se guarden
            return Promise.all(
                archivos.map(archivo =>
                    cache.add(new Request(archivo, { cache: 'reload' }))
                        .catch(() => console.warn('SW: No se pudo guardar ->', archivo))
                )
            );
        }).then(() => {
            console.log('SW: Archivos almacenados.');
            return self.skipWaiting();
        })
    );
});

// ACTIVATE: borra las cachés de versiones anteriores
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(nombres => {
            return Promise.all(
                nombres
                    .filter(nombre => nombre !== CACHE_NAME)
                    .map(nombre => caches.delete(nombre))
            );
        }).then(() => self.clients.claim())
    );
});

// FETCH: Cache First
self.addEventListener('fetch', event => {
    // Solo peticiones GET con http o https
    if (!event.request.url.startsWith('http') || event.request.method !== 'GET') return;

    event.respondWith(
        caches.match(event.request)
            .then(respuesta => {
                // Si está en caché, se usa; si no, se pide a internet
                return respuesta || fetch(event.request);
            })
            .catch(async () => {
                // Sin internet: si era una página, se muestra el inicio guardado
                if (event.request.mode === 'navigate') {
                    return (await caches.match('index.html')) || (await caches.match('./'));
                }
                return Response.error();
            })
    );
});

/* ===== Sincronización offline: cola sync-posts -> Cloud Firestore ===== */
const FIREBASE_PROJECT_ID = 'nightmareuniversity-4a08b';
const URL_POSTS = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/posts`;

function pedir(peticion) {
    return new Promise((ok, mal) => {
        peticion.onsuccess = () => ok(peticion.result);
        peticion.onerror = () => mal(peticion.error);
    });
}

function abrirBase() {
    const peticion = indexedDB.open('nightmare-posts-db', 2);
    peticion.onupgradeneeded = () => {
        for (const nombre of ['posts', 'sync-posts']) {
            if (!peticion.result.objectStoreNames.contains(nombre)) {
                peticion.result.createObjectStore(nombre, { keyPath: 'id' });
            }
        }
    };
    return pedir(peticion);
}

async function enviarPendientes() {
    const base = await abrirBase();
    try {
        const pendientes = await pedir(base.transaction('sync-posts').objectStore('sync-posts').getAll());
        console.log(`[SW-Sync] Publicaciones pendientes: ${pendientes.length}`);

        for (const p of pendientes) {
            // Se usa el mismo id local: si ya había llegado, no se duplica
            const respuesta = await fetch(`${URL_POSTS}?documentId=${p.id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fields: {
                        autor: { stringValue: p.autor },
                        texto: { stringValue: p.texto },
                        createdAt: { timestampValue: new Date(p.fecha).toISOString() },
                    },
                }),
            });
            if (!respuesta.ok && respuesta.status !== 409) {
                throw new Error(`[SW-Sync] Firestore respondió ${respuesta.status}`);
            }
            await pedir(base.transaction('sync-posts', 'readwrite').objectStore('sync-posts').delete(p.id));
            console.log(`[SW-Sync] Enviado a Firestore: ${p.id}`);
        }
    } finally {
        base.close();
        const ventanas = await self.clients.matchAll();
        ventanas.forEach(v => v.postMessage('cola-actualizada'));
    }
}

// Evita que dos sincronizaciones corran al mismo tiempo
let enCurso = null;
function sincronizar() {
    enCurso = enCurso || enviarPendientes().finally(() => { enCurso = null; });
    return enCurso;
}

self.addEventListener('sync', event => {
    if (event.tag === 'sync-posts') {
        console.log('[SW-Sync] Evento sync recibido');
        event.waitUntil(sincronizar());
    }
});

// Respaldo: botón del header o regreso de la conexión
self.addEventListener('message', event => {
    if (event.data === 'sincronizar') {
        event.waitUntil(sincronizar().catch(e => console.warn('[SW-Sync] Sigue pendiente:', e.message)));
    }
});
