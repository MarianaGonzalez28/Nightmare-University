// busqueda.js: búsqueda y filtrado en vivo del feed
import { filtrarFeed } from './posts.js';

const boton = document.querySelector('#btn-buscar');
const barra = document.querySelector('#barra-busqueda');
const campo = document.querySelector('#campo-busqueda');

function alternar(abrir) {
  barra.hidden = !abrir;
  boton.setAttribute('aria-expanded', String(abrir));
  if (abrir) {
    location.hash = '#/muro';
    campo.focus();
  } else {
    campo.value = '';
    filtrarFeed('');
  }
}

boton.addEventListener('click', () => alternar(barra.hidden));
campo.addEventListener('input', () => filtrarFeed(campo.value));
campo.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') alternar(false);
});
