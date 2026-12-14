// recargar.js: botón de recarga con animación
import { recargarFeed } from './posts.js';

const boton = document.querySelector('#btn-recargar');

boton.addEventListener('click', async () => {
  boton.disabled = true;
  boton.classList.add('girando');
  const espera = new Promise((r) => setTimeout(r, 700)); // que el giro se alcance a ver
  try {
    await recargarFeed(); // pide las publicaciones al servidor
    window.dispatchEvent(new HashChangeEvent('hashchange')); // repinta la vista actual
  } finally {
    await espera;
    boton.classList.remove('girando');
    boton.disabled = false;
  }
});
