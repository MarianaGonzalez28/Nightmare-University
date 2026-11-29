'use strict';

/* ==========================================================
   app.js: navegación entre pantallas y pintado de datos.
   Los datos vienen de db.js (objeto DB).
   ========================================================== */

   // Equipo de desarrollo (cambia nombres y roles; "foto" es opcional: 'images/ana.png')
const EQUIPO = [
  { nombre: 'Emiliano Chavéz Manriquez', rol: 'Programador principal / Desarrollador' },
  { nombre: 'Hector Manuel Real Jaimes', rol: 'Segundo programador / Desarrollador', foto: 'images/Hector.png' },
  { nombre: 'Victor Hugo Gaona Tapia', rol: 'Diseñador gráfico / Ilustrador' },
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
    imagen: null,
    texto: [
      'Después de años de tareas, proyectos, desvelos y exámenes, Lira está a un paso de conseguir su título universitario. Sin embargo, esa noche, la universidad no parece ser la misma. Los edificios están sumidos en la oscuridad, los caminos parecen interminables y extrañas figuras deambulan por los alrededores.',
      'Entre fantasmas, trampas mortales y enormes precipicios, Lira deberá encontrar la manera de avanzar sin caer en las manos de aquello que ahora habita la universidad. Su única esperanza parece ser una misteriosa llave que se encuentra al final del recorrido. Pero esa llave no es una salida… es el comienzo de algo mucho peor.',
    ],
  },
  {
    id: 2,
    titulo: 'El precio de graduarse',
    resumen: 'Sobrevivir al edificio en ruinas y derrotar al profesor para conseguir el título.',
    imagen: null,
    texto: [
      'Al usar la llave, Lira es transportada al interior de uno de los edificios de la universidad. Lo que alguna vez fueron salones, pasillos y espacios de estudio ahora son ruinas. El lugar está lleno de peligros: fantasmas, zombis, trampas y abismos que parecen no tener fin.Lira tendrá que sobrevivir una vez más, enfrentándose a todo lo que se interponga en su camino. Sin embargo, al final del edificio la espera alguien que parece conocerla demasiado bien: un profesor.',
      'Él guarda el último obstáculo y, aparentemente, también su título universitario. Lira tendrá que enfrentarlo y derrotarlo si quiere terminar esta pesadilla y conseguir aquello por lo que tanto ha luchado.¿Será realmente el final de su carrera universitaria… o el examen más difícil de su vida?',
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

const formatoFecha = (ts) =>
  new Date(ts).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
const formatoPuntos = (n) => String(n).padStart(4, '0'); // 50 → "0050", como en los mockups

let temporizadorAviso;
function aviso(mensaje) {
  const caja = $('#aviso');
  caja.textContent = mensaje;
  caja.classList.add('visible');
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => caja.classList.remove('visible'), 3500);
}

/* ---------- 3. Estado ---------- */
let usuario = null;          // cuenta con sesión abierta (o null). No tiene que ver con los puntajes.
let nivelHistoria = 1;       // nivel que se está leyendo en Historia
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
  const filas = (await DB.ranking()).slice(0, 3);
  if (!filas.length) top3.append(crear('li', 'top3-vacio', 'Aún no hay puntajes.'));
  for (const f of filas) {
    const li = crear('li', 'fila-top');
    li.append(
      crear('b', 'pos', String(f.posicion)),
      crear('span', 'avatar', f.nombre[0]),
      crear('span', 'nombre', f.nombre),
      crear('b', 'puntos', formatoPuntos(f.puntos)),
    );
    top3.append(li);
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

  // Lista de niveles (columna izquierda)
  const lista = $('#historia-lista');
  lista.replaceChildren();
  for (const n of NIVELES) {
    const boton = crear('button', 'nivel-btn', `Nivel ${n.id}`);
    boton.type = 'button';
    if (n.id === nivelHistoria) boton.setAttribute('aria-current', 'true');
    boton.addEventListener('click', () => { nivelHistoria = n.id; pintarHistoria(); });
    lista.append(boton);
  }

  // Detalle del nivel
  $('#historia-escena').replaceChildren(...escenaDeNivel(nivel).childNodes);
  $('#historia-titulo').textContent = nivel.titulo;
  $('#historia-texto').replaceChildren(...nivel.texto.map((p) => crear('p', null, p)));

  $('#historia-anterior').disabled = nivelHistoria === 1;
  $('#historia-siguiente').disabled = nivelHistoria === NIVELES.length;

  // El juego se juega completo (los dos niveles seguidos), por eso solo dice "Jugar"
  const jugarBtn = $('#historia-jugar');
  jugarBtn.textContent = 'Jugar';
  jugarBtn.dataset.jugar = '';
}

async function pintarRanking() {
  const filas = await DB.ranking();

  // --- Podio: orden visual 2 · 1 · 3 (el 1.º queda en medio y más alto) ---
  const podio = $('#ranking-podio');
  podio.replaceChildren();
  for (const lugar of [2, 1, 3]) {
    const f = filas[lugar - 1]; // puede no existir si hay menos de 3 puntajes
    const li = crear('li', `podio-lugar podio-${lugar}`);
    const avatar = crear('span', 'podio-avatar', f ? f.nombre[0] : '?');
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

  // --- Tabla: del 4.º al 10.º lugar ---
  const resto = filas.slice(3, 10);
  $('#ranking-resto').hidden = resto.length === 0;
  const cuerpo = $('#ranking-filas');
  cuerpo.replaceChildren();
  for (const f of resto) {
    const tr = crear('tr');
    tr.append(celda(String(f.posicion)), celda(f.nombre), celda(formatoPuntos(f.puntos)), celda(formatoFecha(f.fecha), 'der'));
    cuerpo.append(tr);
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

// Los botones "Jugar" llaman a esta función. No hace falta tener cuenta para jugar.
function jugar() {
  iniciarJuego();
}

// >>> AQUÍ CONECTAS TU JUEGO <<<
// Debe correr el nivel 1 y luego el nivel 2. Al terminar el nivel 2,
// llama a  terminarJuego(puntosTotal)  con la suma de ambos niveles.
function iniciarJuego() {
  aviso('Aquí se abrirá el juego (nivel 1 y nivel 2).');
}

// Se llama UNA vez, cuando el jugador termina los dos niveles.
// Abre una ventana que pide solo el nombre y registra el puntaje.
// Para probarla sin el juego, escribe en la consola:  terminarJuego(2450)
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
  // Botones con data-jugar y data-instalar (se usan en varias pantallas)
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

  // Historia: anterior / siguiente
  $('#historia-anterior').addEventListener('click', () => { nivelHistoria = Math.max(1, nivelHistoria - 1); pintarHistoria(); });
  $('#historia-siguiente').addEventListener('click', () => { nivelHistoria = Math.min(NIVELES.length, nivelHistoria + 1); pintarHistoria(); });

  // Cerrar sesión
  $('#btn-salir').addEventListener('click', () => { DB.cerrarSesion(); aviso('Sesión cerrada.'); irA('inicio'); });

  // Olvidé mi contraseña (sin servidor no hay a dónde mandar un correo)
  $('#btn-olvido').addEventListener('click', () => aviso('Recuperar la contraseña requiere un servidor; aún no está disponible.'));

  // Formulario de inicio de sesión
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

  // Formulario de registro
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

  configurarDialogoNombre();
}

/* ---------- 9. Instalación de la PWA ---------- */
function configurarInstalacion() {
  // El navegador avisa que la app se puede instalar; guardamos el aviso para usarlo en el botón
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

// Si ya se está usando como app instalada, no tiene sentido mostrar "Instalar"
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

  // Service worker: permite que la app funcione sin conexión
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('sw.js');
    } catch (err) {
      console.warn('No se pudo registrar el service worker:', err);
    }
  }
}

arrancar();