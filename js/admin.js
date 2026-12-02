// js/admin.js
// Lógica de admin.html (solo administradores): dashboard de caja, reservas del día,
// horarios de los turnos y alta de admins.
// Endpoints:
//   GET    /api/admin/dashboard?fecha=
//   GET    /api/admin/reservas?fecha=
//   PUT    /api/reservas/:id/pagar-saldo   (el admin puede cobrar el saldo de cualquier reserva)
//   PUT    /api/reservas/:id/cancelar
//   GET    /api/admin/horarios
//   POST   /api/admin/horarios
//   DELETE /api/admin/horarios/:id
//   POST   /api/admin/usuarios
// Los horarios que se cargan acá son los que muestra la grilla de reservar.html (js/reservar.js).
// Usa js/config.js y js/api.js (apiFetch, formatearPlata, escaparHTML, etc.).

const inputFecha = document.getElementById('fecha'); //busca en el HTML el elemento con id="fecha": 
// el <input type="date"> del panel. Lo guarda en inputFecha para no tener que buscarlo cada vez.
const mensaje = document.getElementById('mensaje'); //es el mensaje donde se muestran los errores o avisos del dashboard.

// Usuario logueado y si es admin. Se usa para decidir qué partes del panel se muestran.
// (Si no hay sesión, exigirRol más abajo lo manda al login)
const usuarioLogueado = obtenerUsuario();
const esAdmin = usuarioLogueado !== null && usuarioLogueado.rol === 'admin';

// ---------- Tarjetas de recaudación (cambio por la corrección del profesor) ----------
// Las 6 tarjetas de arriba del panel (Total recaudado, Pagos totales, Señas, Saldos,
// Pagos parciales pendientes y Retenido por cancelaciones) confundían al usuario. Por eso:
//   - el administrador ya no las ve;
//   - el dueño de club las ve solo si la fecha elegida es la de hoy
//     (por ejemplo, el 2/12 las ve con la fecha 2/12, pero si elige el 3/12 se ocultan).

// Devuelve true si las tarjetas se tienen que mostrar
function tarjetasVisibles() {
  // fechaHoy() (js/api.js) devuelve la fecha de hoy como 'YYYY-MM-DD', el mismo formato del <input type="date">
  return !esAdmin && inputFecha.value === fechaHoy();
}

// Muestra u oculta las tarjetas, y el aviso para el dueño cuando la fecha no es la de hoy
function mostrarTarjetasSegunFecha() {
  document.getElementById('tarjetas-dashboard').hidden = !tarjetasVisibles();
  // El aviso solo lo ve el dueño (al admin no se le muestran nunca, así que no hace falta avisarle)
  document.getElementById('aviso-tarjetas').hidden = esAdmin || tarjetasVisibles();
}

// Texto "N pagos" / "1 pago" para debajo de cada monto
function cantidad(n, singular, plural) {
  return `${n} ${n === 1 ? singular : plural}`; //Si n es 1 usa singular, sino, plural.
}

async function cargarDashboard() { //le pide al back los números de caja del día elegido y 
  //los escribe en los 6 cuadrados y en la tabla “Ingresos por cancha”.
  // Cambio por la corrección: mientras se cargan los datos nuevos, las tarjetas se ocultan,
  // para que nunca se vean con los números de otra fecha.
  document.getElementById('tarjetas-dashboard').hidden = true;
  const d = await apiFetch(`/admin/dashboard?fecha=${inputFecha.value}`); //Asigna los valores segun la fecha seleccionada en panel administracion.

  document.getElementById('d-total').textContent = formatearPlata(d.total_recaudado);
  document.getElementById('d-totales').textContent = formatearPlata(d.pagos_totales.monto);
  document.getElementById('d-totales-cant').textContent = cantidad(d.pagos_totales.cantidad, 'pago', 'pagos');
  document.getElementById('d-senas').textContent = formatearPlata(d.senas_cobradas.monto);
  document.getElementById('d-senas-cant').textContent = cantidad(d.senas_cobradas.cantidad, 'seña', 'señas');
  document.getElementById('d-saldos').textContent = formatearPlata(d.saldos_cobrados.monto);
  document.getElementById('d-saldos-cant').textContent = cantidad(d.saldos_cobrados.cantidad, 'saldo', 'saldos');
  document.getElementById('d-pendientes').textContent = formatearPlata(d.pendientes.monto);
  document.getElementById('d-pendientes-cant').textContent = cantidad(d.pendientes.cantidad, 'reserva adeuda', 'reservas adeudan');
  document.getElementById('d-retenidos').textContent = formatearPlata(d.retenidos.monto);
  document.getElementById('d-retenidos-cant').textContent = cantidad(d.retenidos.cantidad, 'cancelación', 'cancelaciones');

  document.getElementById('sin-ingresos').hidden = d.ingresos_por_cancha.length > 0; //muestra mensaje sin movimientos (definido en admin.html 39).
  document.getElementById('tabla-ingresos').innerHTML = d.ingresos_por_cancha.map((fila) => `
    <tr>
      <td>${escaparHTML(fila.club)}</td>
      <td>${escaparHTML(fila.cancha)}</td>
      <td>${formatearPlata(fila.monto)}</td>
    </tr>`).join('');

  // Cambio por la corrección: con los datos ya cargados, decide si las tarjetas se muestran
  mostrarTarjetasSegunFecha();
}

async function cargarReservas() {
  const { reservas } = await apiFetch(`/admin/reservas?fecha=${inputFecha.value}`);
  const tbody = document.getElementById('tabla-reservas');

  document.getElementById('sin-reservas').hidden = reservas.length > 0;
  tbody.innerHTML = reservas.map((r) => `
    <tr class="${r.estado === 'cancelada' ? 'cancelada' : ''}">
      <td>${escaparHTML(r.cliente)}</td>
      <td>${escaparHTML(r.email)}</td>
      <td>${escaparHTML(r.club)}</td>
      <td>${escaparHTML(r.cancha)}</td>
      <td>${escaparHTML(r.hora)}</td>
      <td>${formatearPlata(r.precio_total)}</td>
      <td>${formatearPlata(r.monto_pagado)}</td>
      <td>${r.estado === 'activa' ? formatearPlata(r.saldo) : '-'}</td>
      <td><span class="estado ${escaparHTML(r.estado)}">${escaparHTML(r.estado)}</span></td>
      <td class="acciones"></td>
    </tr>`).join('');

  // Botones solo para las reservas activas
  const celdas = tbody.querySelectorAll('td.acciones');
  reservas.forEach((r, i) => {
    if (r.estado !== 'activa') return;
    if (r.saldo > 0) {
      celdas[i].appendChild(crearBoton('Cobrar saldo', 'boton chico', () => cobrarSaldo(r)));
    }
    celdas[i].appendChild(crearBoton('Cancelar', 'boton peligro chico', () => cancelar(r)));
  });
}

function crearBoton(texto, clase, alHacerClic) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = clase;
  boton.textContent = texto;
  boton.addEventListener('click', alHacerClic);
  return boton;
}

// Recarga el dashboard y la tabla de reservas
async function actualizar() {
  try {
    await Promise.all([cargarDashboard(), cargarReservas()]);
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
}

async function cobrarSaldo(reserva) {
  if (!confirm(`¿Cobrar el saldo de ${formatearPlata(reserva.saldo)} a ${reserva.cliente}?`)) return;
  try {
    await apiFetch(`/reservas/${reserva.id}/pagar-saldo`, { method: 'PUT' });
    mostrarMensaje(mensaje, 'Saldo cobrado.', 'exito');
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
  actualizar();
}

async function cancelar(reserva) {
  if (!confirm(`No hay devolución: se retienen ${formatearPlata(reserva.monto_pagado)}. ¿Cancelar la reserva de ${reserva.cliente}?`)) return;
  try {
    await apiFetch(`/reservas/${reserva.id}/cancelar`, { method: 'PUT' });
    mostrarMensaje(mensaje, 'Reserva cancelada.', 'exito');
  } catch (error) {
    mostrarMensaje(mensaje, error.message, 'error');
  }
  actualizar();
}

// ---------- Horarios de los turnos ----------

const mensajeHorarios = document.getElementById('mensaje-horarios');

async function cargarHorarios() {
  let horarios;
  try {
    horarios = await apiFetch('/admin/horarios');
  } catch (error) {
    mostrarMensaje(mensajeHorarios, error.message, 'error');
    return;
  }

  const lista = document.getElementById('lista-horarios');
  lista.replaceChildren();
  for (const horario of horarios) {
    const li = document.createElement('li');
    const texto = document.createElement('strong');
    texto.textContent = horario.hora;
    li.append(texto, crearBoton('Quitar', 'boton peligro chico', () => quitarHorario(horario)));
    lista.appendChild(li);
  }
  document.getElementById('sin-horarios').hidden = horarios.length > 0;
}

async function quitarHorario(horario) {
  if (!confirm(`¿Quitar el horario de las ${horario.hora}?`)) return;
  try {
    const respuesta = await apiFetch(`/admin/horarios/${horario.id}`, { method: 'DELETE' });
    mostrarMensaje(mensajeHorarios, respuesta.mensaje, 'exito');
  } catch (error) {
    // Si tiene reservas activas el back responde 409 con el motivo
    mostrarMensaje(mensajeHorarios, error.message, 'error');
  }
  cargarHorarios();
}

// El input type="time" ya devuelve 'HH:MM', el formato que espera el back
document.getElementById('form-horario').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const formulario = evento.target;
  try {
    const nuevo = await apiFetch('/admin/horarios', {
      method: 'POST',
      body: JSON.stringify({ hora: document.getElementById('nuevo-horario').value })
    });
    mostrarMensaje(mensajeHorarios, `Horario ${nuevo.hora} agregado.`, 'exito');
    formulario.reset();
  } catch (error) {
    mostrarMensaje(mensajeHorarios, error.message, 'error');
  }
  cargarHorarios();
});

// ---------- Alta de dueños de club (solo admin) ----------
// Pide los clubes (con sus canchas) y llena los dos <select> de clubes y la lista "Clubes cargados".
// Se llama al abrir la página y cada vez que se crea un club o una cancha.
async function cargarClubesSelect() {
  const clubes = await apiFetch('/clubes');           // GET /api/clubes: clubes con sus canchas

  // Los dos <select>: el de "Crear dueño" y el de "Agregar cancha"
  for (const id of ['dueno-club', 'cancha-club']) {
    const select = document.getElementById(id);
    const elegido = select.value;                      // recuerda la opción elegida
    select.replaceChildren();                          // lo vacía por si ya tenía opciones
    for (const club of clubes) {
      const opcion = document.createElement('option');
      opcion.value = club.id;                          // lo que se manda al back
      opcion.textContent = club.nombre;                // lo que ve el admin
      select.appendChild(opcion);
    }
    if (elegido) select.value = elegido;               // vuelve a dejar la que estaba elegida
  }

  // Lista "Clubes cargados": nombre, dirección y sus canchas con el precio
  const lista = document.getElementById('lista-clubes');
  lista.replaceChildren();
  for (const club of clubes) {
    const li = document.createElement('li');
    const datos = document.createElement('div');
    const nombre = document.createElement('strong');
    nombre.textContent = club.nombre;                  // textContent: no permite insertar HTML (evita XSS)
    const detalle = document.createElement('small');
    detalle.textContent = club.canchas.length
      ? `${club.direccion} · ` + club.canchas.map((c) => `${c.nombre} (${formatearPlata(c.precio_turno)})`).join(', ')
      : `${club.direccion} · Sin canchas: agregale al menos una para poder reservar`;
    datos.append(nombre, document.createElement('br'), detalle);
    li.appendChild(datos);
    lista.appendChild(li);
  }
}

// Al enviar el formulario se crea el dueño con el club elegido
document.getElementById('form-dueno').addEventListener('submit', async (evento) => {
  evento.preventDefault();                             // evita que la página se recargue
  const formulario = evento.target;
  const mensajeDueno = document.getElementById('mensaje-dueno');
  try {
    const nuevo = await apiFetch('/admin/usuarios', {
      method: 'POST',
      body: JSON.stringify({
        nombre: document.getElementById('dueno-nombre').value.trim(),
        email: document.getElementById('dueno-email').value.trim(),
        password: document.getElementById('dueno-password').value,
        club_id: Number(document.getElementById('dueno-club').value) // id del club elegido
      })
    });
    mostrarMensaje(mensajeDueno, `Dueño ${nuevo.email} creado.`, 'exito');
    formulario.reset();                                // limpia los campos
        mostrarMensaje(mensajeDueno, `Dueño ${nuevo.email} creado.`, 'exito');
    formulario.reset();                                // limpia los campos
    cargarDuenos();                                    // el dueño nuevo aparece en la lista
  } catch (error) {
    mostrarMensaje(mensajeDueno, error.message, 'error');
  }
});

// ---------- Clubes y canchas (solo admin) ----------

// Crear club: al terminar, recarga las listas y deja elegido el club nuevo
document.getElementById('form-club').addEventListener('submit', async (evento) => {
  evento.preventDefault();                             // evita que la página se recargue
  const formulario = evento.target;
  const mensajeClubes = document.getElementById('mensaje-clubes');
  try {
    const nuevo = await apiFetch('/admin/clubes', {    // POST /api/admin/clubes
      method: 'POST',
      body: JSON.stringify({
        nombre: document.getElementById('club-nombre').value.trim(),
        direccion: document.getElementById('club-direccion').value.trim()
      })
    });
    formulario.reset();                                // limpia los campos
    await cargarClubesSelect();                        // vuelve a pedir la lista con el club nuevo
    // Deja elegido el club nuevo en "Agregar cancha" y en "Crear dueño"
    document.getElementById('cancha-club').value = nuevo.id;
    document.getElementById('dueno-club').value = nuevo.id;
    mostrarMensaje(mensajeClubes, `Club "${nuevo.nombre}" creado. Ahora agregale sus canchas.`, 'exito');
  } catch (error) {
    mostrarMensaje(mensajeClubes, error.message, 'error');
  }
});

// Agregar cancha al club elegido
document.getElementById('form-cancha').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const mensajeClubes = document.getElementById('mensaje-clubes');
  try {
    const nueva = await apiFetch('/admin/canchas', {   // POST /api/admin/canchas
      method: 'POST',
      body: JSON.stringify({
        club_id: Number(document.getElementById('cancha-club').value),
        nombre: document.getElementById('cancha-nombre').value.trim(),
        precio_turno: Number(document.getElementById('cancha-precio').value)
      })
    });
    // Limpia solo nombre y precio: el club queda elegido para cargar otra cancha seguida
    document.getElementById('cancha-nombre').value = '';
    document.getElementById('cancha-precio').value = '';
    await cargarClubesSelect();                        // actualiza la lista "Clubes cargados"
    mostrarMensaje(mensajeClubes, `Cancha "${nueva.nombre}" agregada.`, 'exito');
  } catch (error) {
    mostrarMensaje(mensajeClubes, error.message, 'error');
  }
});

// ---------- Lista de dueños (solo admin) ----------

// Pide al back la lista de dueños y arma un renglón por cada uno con su botón "Eliminar"
async function cargarDuenos() {
  const mensajeDueno = document.getElementById('mensaje-dueno');
  let duenos;
  try {
    duenos = await apiFetch('/admin/duenos');          // GET /api/admin/duenos
  } catch (error) {
    mostrarMensaje(mensajeDueno, error.message, 'error');
    return;
  }

  const lista = document.getElementById('lista-duenos');
  lista.replaceChildren();                             // vacía la lista antes de volver a llenarla
  for (const dueno of duenos) {
    const li = document.createElement('li');

    // Izquierda: nombre en negrita y, abajo, email y club en letra chica
    const datos = document.createElement('div');
    const nombre = document.createElement('strong');
    nombre.textContent = dueno.nombre;
    const detalle = document.createElement('small');
    detalle.textContent = `${dueno.email} · ${dueno.club || 'sin club'}`;
    datos.append(nombre, document.createElement('br'), detalle);

    // Derecha: el botón (crearBoton ya existe más arriba en este archivo)
    li.append(datos, crearBoton('Eliminar', 'boton peligro chico', () => eliminarDueno(dueno)));
    lista.appendChild(li);
  }

  // Si no hay dueños, muestra el texto "Todavía no hay dueños cargados."
  document.getElementById('sin-duenos').hidden = duenos.length > 0;
}

// Pregunta si está seguro, le pide al back que borre el dueño y recarga la lista
async function eliminarDueno(dueno) {
  if (!confirm(`¿Eliminar al dueño ${dueno.nombre} (${dueno.email})? Ya no va a poder ingresar.`)) return;

  const mensajeDueno = document.getElementById('mensaje-dueno');
  try {
    const respuesta = await apiFetch(`/admin/duenos/${dueno.id}`, { method: 'DELETE' });
    mostrarMensaje(mensajeDueno, respuesta.mensaje, 'exito');   // "Dueño eliminado"
  } catch (error) {
    mostrarMensaje(mensajeDueno, error.message, 'error');
  }
  cargarDuenos();                                      // vuelve a pedir la lista ya actualizada
}

// ---------- Vistas: Panel / Configuración ----------

// Muestra el Panel o la Configuración según lo que diga la dirección después del #
function mostrarVista() {
  // location.hash es lo que está después del # en la barra de direcciones.
  // Si la dirección es admin.html#config, enConfig vale true; si no, false.
  // Solo el admin puede ver Configuración. Aunque un dueño escriba #config
  // a mano en la dirección, enConfig queda en false y sigue viendo el Panel.
  const enConfig = location.hash === '#config' && esAdmin;

  // hidden = true oculta el elemento; hidden = false lo muestra.
  // Si estamos en Configuración, se oculta el Panel...
  document.getElementById('vista-panel').hidden = enConfig;
  // ...y se muestra la Configuración. Si no, al revés.
  document.getElementById('vista-config').hidden = !enConfig;

  // Recorre los links del encabezado (Panel y Configuración)
  for (const a of document.querySelectorAll('#encabezado nav a')) {
    // ¿Este link es el de Configuración?
    const esLinkConfig = a.getAttribute('href') === 'admin.html#config';
    // Le pone la clase "activo" (que lo resalta) solo al link de la vista que se está viendo,
    // y se la saca al otro.
    a.classList.toggle('activo', esLinkConfig === enConfig);
  }
}

if (exigirRol('admin', 'dueno')) {   // entran admin y dueño; cualquier otro vuelve al login
  pintarEncabezado();                // arma el encabezado (el dueño solo ve "Panel")

  mostrarVista();                    // muestra la vista que corresponde
  window.addEventListener('hashchange', mostrarVista); // y la cambia al tocar un link

  inputFecha.value = fechaHoy();
  document.getElementById('actualizar').addEventListener('click', () => {
    mostrarMensaje(mensaje, '');
    actualizar();
  });
  // Cambio por la corrección: al cambiar la fecha, el panel se recarga solo.
  // Así, si el dueño pasa de hoy a otro día, las tarjetas se ocultan en el momento,
  // sin tener que tocar "Actualizar".
  inputFecha.addEventListener('change', () => {
    mostrarMensaje(mensaje, '');
    actualizar();
  });
  actualizar(); // dashboard y reservas: si es dueño, el back ya devuelve solo su club

  if (esAdmin) {
    // Solo el admin carga lo de Configuración (al dueño el back le respondería 403)
    cargarHorarios();
    cargarDuenos();                  // lista de dueños con su botón Eliminar
    cargarClubesSelect().catch((error) =>
      mostrarMensaje(document.getElementById('mensaje-dueno'), error.message, 'error'));
  } else {
    // El dueño ve un título acorde
    document.getElementById('titulo-panel').textContent = 'Panel de mi club';
  }
}
