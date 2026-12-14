'use strict';

/* ==========================================================
   app.js: navegación entre pantallas y pintado de datos.
   Los datos de puntajes vienen de db.js (Firestore + caché IndexedDB).
   ========================================================== */

// Equipo de desarrollo (cambia nombres y roles; "foto" es opcional: 'images/ana.png')
const EQUIPO = [
  { nombre: 'Emiliano Chavéz Manriquez', rol: 'Programador principal / Desarrollador', foto: 'images/emiliano.png' },
  { nombre: 'Hector Manuel Real Jaimes', rol: 'Segundo programador / Desarrollador', foto: 'images/Hector.png' },
  { nombre: 'Victor Hugo Gaona Tapia', rol: 'Diseñador gráfico / Ilustrador', foto: 'images/victor.png' },
  { nombre: 'Mariana Edith González Ponce', rol: 'Programadora web y móvil', foto: 'images/Mariana.png' },
];

/* ---------- 1. CONTENIDO DEL JUEGO (edítalo aquí) ----------
   - imagen: ruta de una imagen dentro de /images, por ejemplo 'images/nivel1.png'.
     Si es null se muestra el recuadro azul de relleno de los mockups. */
const NIVELES = [
  {
    id: 1,
    titulo: 'El último recorrido',
    resumen: 'Sobrevivir al exterior de la UTM y encontrar la llave misteriosa.',
    imagen: 'images/fondo_n1.jpeg',
    texto: [
      'Después de años de tareas, proyectos, desvelos y exámenes, Lira está a un paso de conseguir su título universitario. Sin embargo, esa noche, la universidad no parece ser la misma. Los edificios están sumidos en la oscuridad, los caminos parecen interminables y extrañas figuras deambulan por los alrededores.',
      'Entre fantasmas, trampas mortales y enormes precipicios, Lira deberá encontrar la manera de avanzar sin caer en las manos de aquello que ahora habita la universidad. Su única esperanza parece ser una misteriosa llave que se encuentra al final del recorrido. Pero esa llave no es una salida… es el comienzo de algo mucho peor.',
    ],
  },
  {
    id: 2,
    titulo: 'El precio de graduarse',
    resumen: 'Sobrevivir al edificio en ruinas y derrotar al profesor para conseguir el título.',
    imagen: 'images/fondo_n2.jpeg',
    texto: [
      'Al usar la llave, Lira es transportada al interior de uno de los edificios de la universidad. Lo que alguna vez fueron salones, pasillos y espacios de estudio ahora son ruinas. El lugar está lleno de peligros: fantasmas, zombis, trampas y abismos que parecen no tener fin. Lira tendrá que sobrevivir una vez más, enfrentándose a todo lo que se interponga en su camino. Sin embargo, al final del edificio la espera alguien que parece conocerla demasiado bien: un profesor.',
      'Él guarda el último obstáculo y, aparentemente, también su título universitario. Lira tendrá que enfrentarlo y derrotarlo si quiere terminar esta pesadilla y conseguir aquello por lo que tanto ha luchado. ¿Será realmente el final de su carrera universitaria… o el examen más difícil de su vida?',
    ],
  },
];

/* ---------- 2. Utilidades ---------- */
const $ = (selector, raiz = document) => raiz.querySelector(selector);
const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];

// Crea un elemento. Usamos textContent (nunca innerHTML) para que un
// nombre raro no pueda meter código en la página.
function crear(etiqueta, clase, texto) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

const formatoFecha = (ts) => {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatoPuntos = (n) => String(Math.max(0, Math.round(Number(n) || 0))).padStart(4, '0');

const formatoTiempo = (fila) => {
  if (fila.formattedTime && String(fila.formattedTime).trim()) {
    return String(fila.formattedTime).trim();
  }
  const seg = Number(fila.tiempo);
  if (!Number.isFinite(seg) || seg < 0) return '—';
  const mins = Math.floor(seg / 60);
  const secs = Math.floor(seg % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

let temporizadorAviso;
function aviso(mensaje) {
  const caja = $('#aviso');
  caja.textContent = mensaje;
  caja.classList.add('visible');
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => caja.classList.remove('visible'), 3500);
}

/* ---------- 3. Estado ---------- */
let usuario = null;
let nivelHistoria = 1;
let promptInstalacion = null;

/* ---------- 4. Piezas de interfaz reutilizables ---------- */
function escenaDeNivel(nivel) {
  const escena = crear('div', 'escena');
  if (nivel.imagen) {
    const img = crear('img');
    img.src = nivel.imagen;
    img.alt = `Escena del nivel ${nivel.id}`;
    escena.append(img);
  } else {
    escena.textContent = `Escena del nivel ${nivel.id}`;
  }
  return escena;
}

function celda(texto, clase) {
  return crear('td', clase, texto);
}

function filaVacia(columnas, mensaje) {
  const fila = crear('tr');
  const td = crear('td', 'vacio', mensaje);
  td.colSpan = columnas;
  fila.append(td);
  return fila;
}

/* ---------- 5. Pantallas ---------- */
async function pintarInicio() {
  pintarEquipo();
  const niveles = $('#inicio-niveles');
  niveles.replaceChildren();
  for (const n of NIVELES) {
    const tarjeta = crear('article', 'tarjeta nivel-card');
    const fila = crear('div', 'fila');
    fila.append(crear('b', null, `Nivel ${n.id}`));
    tarjeta.append(escenaDeNivel(n), fila, crear('span', 'resumen', n.resumen));
    niveles.append(tarjeta);
  }

  const top3 = $('#inicio-top3');
  top3.replaceChildren();
  try {
    const filas = (await DB.ranking()).slice(0, 3);
    if (!filas.length) {
      top3.append(crear('li', 'top3-vacio', 'Aún no hay puntajes.'));
      return;
    }
    for (const f of filas) {
      const inicial = (f.nombre || '?')[0].toUpperCase();
      const li = crear('li', 'fila-top');
      li.append(
        crear('b', 'pos', String(f.posicion)),
        crear('span', 'avatar', inicial),
        crear('span', 'nombre', f.nombre),
        crear('b', 'puntos', formatoPuntos(f.puntos)),
      );
      top3.append(li);
    }
    if (DB.esDesdeCache()) {
      aviso('Sin conexión: mostrando Top 3 desde caché.');
    }
  } catch (err) {
    console.error('Error al cargar Top 3:', err);
    top3.append(crear('li', 'top3-vacio', 'No se pudo cargar el Top 3.'));
  }
}

function pintarEquipo() {
  const lista = $('#inicio-equipo');
  lista.replaceChildren();
  for (const p of EQUIPO) {
    const li = crear('li', 'tarjeta integrante');
    let avatar;
    if (p.foto) {
      avatar = crear('span', 'avatar avatar-grande');
      const img = crear('img');
      img.src = p.foto;
      img.alt = '';
      avatar.append(img);
    } else {
      avatar = crear('span', 'avatar avatar-grande', p.nombre[0]);
    }
    avatar.setAttribute('aria-hidden', 'true');
    li.append(avatar, crear('b', 'integrante-nombre', p.nombre), crear('span', 'integrante-rol', p.rol));
    lista.append(li);
  }
}

function pintarHistoria() {
  const nivel = NIVELES.find((n) => n.id === nivelHistoria);

  const lista = $('#historia-lista');
  lista.replaceChildren();
  for (const n of NIVELES) {
    const boton = crear('button', 'nivel-btn', `Nivel ${n.id}`);
    boton.type = 'button';
    if (n.id === nivelHistoria) boton.setAttribute('aria-current', 'true');
    boton.addEventListener('click', () => { nivelHistoria = n.id; pintarHistoria(); });
    lista.append(boton);
  }

  $('#historia-escena').replaceChildren(...escenaDeNivel(nivel).childNodes);
  $('#historia-titulo').textContent = nivel.titulo;
  $('#historia-texto').replaceChildren(...nivel.texto.map((p) => crear('p', null, p)));

  $('#historia-anterior').disabled = nivelHistoria === 1;
  $('#historia-siguiente').disabled = nivelHistoria === NIVELES.length;

  const jugarBtn = $('#historia-jugar');
  jugarBtn.textContent = 'Jugar';
  jugarBtn.dataset.jugar = '';
}

async function pintarRanking() {
  const podio = $('#ranking-podio');
  const tablaCaja = $('#ranking-resto');
  const cuerpo = $('#ranking-filas');
  podio.replaceChildren();
  cuerpo.replaceChildren();

  let filas = [];
  try {
    filas = await DB.ranking();
  } catch (err) {
    console.error('Error al cargar ranking:', err);
    tablaCaja.hidden = false;
    cuerpo.append(filaVacia(6, 'No se pudieron cargar los puntajes desde Firebase ni desde caché.'));
    return;
  }

  // --- Podio: orden visual 2 · 1 · 3 ---
  for (const lugar of [2, 1, 3]) {
    const f = filas[lugar - 1];
    const inicial = f && f.nombre ? f.nombre[0].toUpperCase() : '?';
    const li = crear('li', `podio-lugar podio-${lugar}`);
    const avatar = crear('span', 'podio-avatar', inicial);
    avatar.setAttribute('aria-hidden', 'true');
    const nombre = crear('span', 'podio-nombre', f ? f.nombre : 'Sin jugador');
    const base = crear('div', 'podio-base');
    base.append(
      crear('b', 'podio-num', String(lugar)),
      crear('span', 'podio-pts', f ? formatoPuntos(f.puntos) : '----'),
    );
    li.append(avatar, nombre, base);
    podio.append(li);
  }

  // --- Tabla: del 1.º al 15.º lugar (cambia a filas.slice(0, 20) si quieres ver todos) ---
  const resto = filas.slice(0, 15);
  tablaCaja.hidden = resto.length === 0;
  for (const f of resto) {
    const tr = crear('tr');
    tr.append(
      celda(String(f.posicion)),
      celda(f.nombre),
      celda(String(f.monedas ?? 0), 'der'),
      celda(String(f.vidas ?? 0), 'der'),
      celda(formatoTiempo(f), 'der'),
      celda(formatoFecha(f.fecha), 'der'),
    );
    cuerpo.append(tr);
  }

  if (DB.esDesdeCache()) {
    aviso('Sin conexión: mostrando puntajes guardados en caché.');
  }
}

function pintarPerfil() {
  $('#perfil-avatar').textContent = usuario.usuario[0];
  $('#perfil-nombre').textContent = usuario.usuario;
  $('#perfil-correo').textContent = usuario.correo;
  $('#perfil-desde').textContent = `Miembro desde ${formatoFecha(usuario.creado)}`;
}

/* ---------- 6. Router (navegación por #/ruta) ---------- */
const RUTAS = {
  inicio: pintarInicio,
  historia: pintarHistoria,
  ranking: pintarRanking,
  muro: null, // lo pinta posts.js
  perfil: pintarPerfil,
  login: null,
  registro: null,
};
const PRIVADAS = ['perfil'];

function irA(ruta) {
  if (location.hash === `#/${ruta}`) navegar();
  else location.hash = `#/${ruta}`;
}

async function navegar() {
  let ruta = location.hash.replace('#/', '') || 'inicio';
  if (!Object.hasOwn(RUTAS, ruta)) ruta = 'inicio';

  usuario = await DB.usuarioActual();
  if (PRIVADAS.includes(ruta) && !usuario) { irA('login'); return; }
  if ((ruta === 'login' || ruta === 'registro') && usuario) { irA('perfil'); return; }

  $$('.vista').forEach((v) => { v.hidden = v.id !== `vista-${ruta}`; });
  document.body.classList.toggle('auth', ruta === 'login' || ruta === 'registro');
  $$('.menu a').forEach((a) => {
    if (a.dataset.ruta === ruta) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  const pintar = RUTAS[ruta];
  if (pintar) await pintar();

  document.title = `${$(`#vista-${ruta}`).dataset.titulo} · Nightmare University`;
  window.scrollTo(0, 0);
  $('#contenido').focus({ preventScroll: true });
}

/* ---------- 7. JUEGO: aquí se conecta ---------- */
function jugar() {
  iniciarJuego();
}

function iniciarJuego() {
  aviso('Aquí se abrirá el juego (nivel 1 y nivel 2).');
}

function terminarJuego(puntosTotal) {
  const dialogo = $('#dialogo-nombre');
  $('#dialogo-puntos').textContent = formatoPuntos(puntosTotal);
  $('#nombre-error').textContent = '';
  $('#form-nombre').reset();
  dialogo.dataset.puntos = String(puntosTotal);
  dialogo.showModal();
  $('#form-nombre input').focus();
}

function configurarDialogoNombre() {
  const dialogo = $('#dialogo-nombre');

  $('#form-nombre').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = new FormData(e.target).get('nombre');
    try {
      await DB.guardarPuntaje(nombre, Number(dialogo.dataset.puntos));
      dialogo.close();
      aviso('¡Puntaje registrado!');
      irA('ranking');
    } catch (ex) {
      $('#nombre-error').textContent = ex.message;
    }
  });

  $('#nombre-cancelar').addEventListener('click', () => dialogo.close());
}

/* ---------- 8. Eventos ---------- */
function configurarEventos() {
  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-jugar]')) { jugar(); return; }

    if (e.target.closest('[data-instalar]')) {
      if (promptInstalacion) {
        promptInstalacion.prompt();
        await promptInstalacion.userChoice;
        promptInstalacion = null;
      } else {
        aviso('Usa la opción "Instalar" del menú de tu navegador (o "Agregar a pantalla de inicio" en el móvil).');
      }
    }
  });

  $('#historia-anterior').addEventListener('click', () => { nivelHistoria = Math.max(1, nivelHistoria - 1); pintarHistoria(); });
  $('#historia-siguiente').addEventListener('click', () => { nivelHistoria = Math.min(NIVELES.length, nivelHistoria + 1); pintarHistoria(); });

  $('#btn-salir').addEventListener('click', async () => {
    await DB.cerrarSesion();
    aviso('Sesión cerrada.');
    irA('inicio');
  });
  $('#btn-olvido').addEventListener('click', () => aviso('Recuperar la contraseña requiere un servidor; aún no está disponible.'));

  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const error = $('#login-error');
    error.textContent = '';
    const datos = Object.fromEntries(new FormData(e.target));
    if (!datos.correo.trim() || !datos.clave) {
      error.textContent = 'Escribe tu correo y tu contraseña.';
      return;
    }
    try {
      const u = await DB.iniciarSesion(datos.correo, datos.clave);
      e.target.reset();
      aviso(`Hola de nuevo, ${u.usuario}.`);
      irA('inicio');
    } catch (ex) {
      error.textContent = ex.message;
    }
  });

  $('#form-registro').addEventListener('submit', async (e) => {
    e.preventDefault();
    const error = $('#registro-error');
    error.textContent = '';
    const d = Object.fromEntries(new FormData(e.target));
    const nombre = d.usuario.trim();
    const correo = d.correo.trim().toLowerCase();

    if (nombre.length < 3) { error.textContent = 'El nombre de usuario necesita al menos 3 caracteres.'; return; }
    if (!/^\S+@\S+\.\S+$/.test(correo)) { error.textContent = 'Escribe un correo válido.'; return; }
    if (d.clave.length < 6) { error.textContent = 'La contraseña necesita al menos 6 caracteres.'; return; }
    if (d.clave !== d.clave2) { error.textContent = 'Las contraseñas no coinciden.'; return; }

    try {
      await DB.registrarUsuario({ usuario: nombre, correo, clave: d.clave });
      await DB.iniciarSesion(correo, d.clave);
      e.target.reset();
      aviso(`Bienvenido, ${nombre}.`);
      irA('inicio');
    } catch (ex) {
      error.textContent = ex.message;
    }
  });

  window.addEventListener('online', async () => {
    aviso('Conexión restablecida. Actualizando puntajes...');
    const rutaActual = location.hash.replace('#/', '') || 'inicio';
    if (rutaActual === 'ranking') await pintarRanking();
    if (rutaActual === 'inicio') await pintarInicio();
  });

  configurarDialogoNombre();
}

/* ---------- 9. Instalación de la PWA ---------- */
function configurarInstalacion() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    promptInstalacion = e;
  });
  window.addEventListener('appinstalled', () => {
    promptInstalacion = null;
    ocultarInstalar();
    aviso('App instalada.');
  });
  if (window.matchMedia('(display-mode: standalone)').matches) ocultarInstalar();
}

function ocultarInstalar() {
  $$('[data-instalar]').forEach((b) => { b.hidden = true; });
  $('#tarjeta-instalar').hidden = true;
}

/* ---------- 10. Arranque ---------- */
async function arrancar() {
  await DB.iniciar();
  configurarEventos();
  configurarInstalacion();
  window.addEventListener('hashchange', navegar);
  await navegar();

  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('sw.js');
    } catch (err) {
      console.warn('No se pudo registrar el service worker:', err);
    }
  }
}

arrancar();

// Al dar clic en un nivel de Inicio, abre ese nivel en Historia
document.getElementById('inicio-niveles').addEventListener('click', (e) => {
  const tarjeta = e.target.closest('#inicio-niveles > *');
  if (!tarjeta) return;
  const indice = [...tarjeta.parentNode.children].indexOf(tarjeta);
  location.hash = '#/historia';
  setTimeout(() => {
    const niveles = document.querySelectorAll('#historia-lista > *');
    if (niveles[indice]) niveles[indice].click();
  }, 50);
});

// Ojito para mostrar/ocultar contraseña
const OJO_ABIERTO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const OJO_CERRADO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/><line x1="3" y1="3" x2="21" y2="21"/></svg>';

document.querySelectorAll('input[type="password"]').forEach((input) => {
  const caja = document.createElement('span');
  caja.className = 'caja-clave';
  input.parentNode.insertBefore(caja, input);
  caja.appendChild(input);

  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'ojito';
  boton.setAttribute('aria-label', 'Mostrar contraseña');
  boton.innerHTML = OJO_ABIERTO;
  caja.appendChild(boton);

  boton.addEventListener('click', () => {
    const estaOculta = input.type === 'password';
    input.type = estaOculta ? 'text' : 'password';
    boton.innerHTML = estaOculta ? OJO_CERRADO : OJO_ABIERTO;
    boton.setAttribute('aria-label', estaOculta ? 'Ocultar contraseña' : 'Mostrar contraseña');
  });
});