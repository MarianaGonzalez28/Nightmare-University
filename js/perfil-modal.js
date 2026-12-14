// perfil-modal.js: perfil en IndexedDB (perfil/usuario_activo) y Firestore (perfiles)
import { db } from './firebase-config.js';
import { doc, setDoc } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const modal = document.querySelector('#modal-perfil');
const form = document.querySelector('#form-perfil');
const estado = document.querySelector('#perfil-estado');

// Primero se guarda en el dispositivo; esto lo copia a la nube
function sincronizar({ id, nombre, carrera, bio, actualizado }) {
  return setDoc(doc(db, 'perfiles', id), { nombre, carrera, bio, actualizado }, { merge: true });
}

document.querySelector('#btn-perfil').addEventListener('click', async () => {
  const perfil = await DB.leerPerfil();
  form.nombre.value = perfil?.nombre ?? '';
  form.carrera.value = perfil?.carrera ?? '';
  form.bio.value = perfil?.bio ?? '';
  estado.textContent = '';
  modal.showModal();
});
document.querySelector('#perfil-cerrar').addEventListener('click', () => modal.close());

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nombre = form.nombre.value.trim();
  if (!nombre) {
    estado.textContent = 'Escribe tu nombre.';
    return;
  }
  const anterior = await DB.leerPerfil();
  const perfil = {
    id: anterior?.id ?? crypto.randomUUID(), // un documento por dispositivo
    nombre,
    carrera: form.carrera.value.trim(),
    bio: form.bio.value.trim(),
    actualizado: Date.now(),
  };
  await DB.guardarPerfil(perfil);
  estado.textContent = 'Guardado en este dispositivo. Sincronizando…';
  sincronizar(perfil)
    .then(() => { estado.textContent = 'Perfil guardado y sincronizado.'; })
    .catch((err) => {
      console.error(err);
      estado.textContent = 'Guardado aquí, pero no en la nube. Revisa las reglas.';
    });
});

// Al abrir la app se reenvía lo que se haya guardado sin conexión
DB.leerPerfil()
  .then((p) => p && sincronizar(p))
  .catch((err) => console.error('Sincronizar perfil:', err));
