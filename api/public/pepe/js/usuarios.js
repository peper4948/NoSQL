// =====================================================
// usuarios.js — "La tripulación": usuarios como burbujas agrupadas por rol.
// Tocar una burbuja abre su ficha. CRUD completo contra /api/usuarios.
// =====================================================
const URL_API = '/api/usuarios';
const modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
const modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));
const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let registros = [];
let filtroActual = 'todos';
let usuarioAbierto = null;   // usuario que muestra la ficha
let burbujaOrigen = null;    // burbuja que abrió la ficha (para devolverle el foco)

// Orden y nombres de cada rol
const ROLES = [
    { clave: 'ADMIN', nombre: 'Administración' },
    { clave: 'COORDINADOR', nombre: 'Coordinación' },
    { clave: 'CAMPO', nombre: 'Equipo de campo' },
    { clave: 'VOLUNTARIO', nombre: 'Voluntariado' },
    { clave: 'CIUDADANO', nombre: 'Ciudadanía' }
];

$(document).ready(function () {
    consultarDatos();

    // ---------- Filtros: usan las consultas de la API ----------
    $('.filtros').on('click', '.chip', function () {
        filtroActual = $(this).attr('data-filtro');
        $('.chip').removeClass('activo').attr('aria-pressed', 'false');
        $(this).addClass('activo').attr('aria-pressed', 'true');
        consultarDatos();
    });

    // ---------- Búsqueda en vivo ----------
    $('#buscar').on('input', aplicarBusqueda);

    // ---------- Cambiar de vista ----------
    $('.selector-vista').on('click', '.vista', function () {
        const vista = $(this).attr('data-vista');
        $('.vista').removeClass('activo').attr('aria-pressed', 'false');
        $(this).addClass('activo').attr('aria-pressed', 'true');
        $('#vistaBurbujas').toggleClass('d-none', vista !== 'burbujas');
        $('#vistaTabla').toggleClass('d-none', vista !== 'tabla');
        if (vista === 'burbujas') pintarBurbujas(registros);
    });

    // ---------- Nuevo ----------
    $('#btnNuevo').click(function () {
        $('#formRegistro')[0].reset();
        $('#registroId').val('');
        $('#contra').prop('required', true).attr('placeholder', '');
        $('#tituloModal').text('Nuevo usuario');
        modalFormulario.show();
    });

    $('#formRegistro').submit(function (event) {
        event.preventDefault();
        guardarRegistro();
    });

    // ---------- Burbujas: abrir la ficha ----------
    $('#vistaBurbujas').on('click', '.burbuja', function () {
        abrirFicha(buscarPorId($(this).attr('data-id')), this);
    });

    // ---------- Ficha ----------
    $('#fichaCerrar').on('click', cerrarFicha);
    $('#fichaFondo').on('click', function (e) { if (e.target === this) cerrarFicha(); });
    $(document).on('keydown', function (e) {
        if ($('#fichaFondo').prop('hidden')) return;
        if (e.key === 'Escape') cerrarFicha();
        if (e.key === 'Tab') atraparFoco(e);
    });
    $('#fichaEditar').on('click', function () {
        const u = usuarioAbierto;
        cerrarFicha(true);
        abrirEdicion(u);
    });
    $('#fichaEliminar').on('click', function () {
        const u = usuarioAbierto;
        cerrarFicha(true);
        $('#registroEliminar').val(u._id);
        modalEliminar.show();
    });

    // ---------- Tabla: editar / eliminar ----------
    $('#tablaRegistros').on('click', '.btn-editar', function () {
        abrirEdicion(buscarPorId($(this).attr('data-id')));
    });
    $('#tablaRegistros').on('click', '.btn-eliminar', function () {
        $('#registroEliminar').val($(this).attr('data-id'));
        modalEliminar.show();
    });

    $('#confirmarEliminar').click(function () {
        const id = $('#registroEliminar').val();
        $.ajax({
            type: 'DELETE',
            url: URL_API + '/' + id,
            dataType: 'json',
            success: function () {
                modalEliminar.hide();
                mostrarMensaje('Usuario eliminado correctamente', 'success');
                consultarDatos();
            },
            error: function (xhr) { mostrarError(xhr); }
        });
    });
});

// ---------- Datos ----------
function urlSegunFiltro() {
    if (filtroActual === 'todos') return URL_API;
    if (filtroActual === 'activos') return URL_API + '/activos';
    return URL_API + '/rol/' + filtroActual;
}

function consultarDatos() {
    $('#vistaBurbujas').attr('aria-busy', 'true');
    $.ajax({
        type: 'GET',
        url: urlSegunFiltro(),
        dataType: 'json',
        success: function (datos) { pintar(datos); },
        error: function (xhr) {
            // La API responde 404 cuando la consulta no encuentra usuarios: se muestra vacío, no un error
            if (xhr.status === 404) { pintar([]); return; }
            mostrarError(xhr);
        }
    });
}

function buscarPorId(id) {
    return registros.find(function (r) { return r._id === id; }) || null;
}

function pintar(datos) {
    registros = datos;
    $('#contador').text(datos.length);
    pintarBurbujas(datos);
    pintarTabla(datos);
    aplicarBusqueda();
    $('#vistaBurbujas').attr('aria-busy', 'false');
}

// ---------- Utilidades ----------
function iniciales(nombre) {
    const partes = String(nombre || '?').trim().split(/\s+/);
    return ((partes[0] || '')[0] + ((partes[1] || '')[0] || '')).toUpperCase();
}
function primerNombre(nombre) {
    const n = String(nombre || '').trim().split(/\s+/)[0] || '';
    return n.charAt(0).toUpperCase() + n.slice(1);
}
function nombreRol(clave) {
    const r = ROLES.find(function (x) { return x.clave === clave; });
    return r ? r.nombre : clave;
}
function formatearFecha(valor) {
    if (!valor) return '—';
    const fecha = new Date(valor);
    return isNaN(fecha) ? '—' : fecha.toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric' });
}
// Número entre 0 y 1 bien repartido a partir de una semilla (para posiciones iniciales)
function azar(s, k) {
    let h = Math.imul(s ^ Math.imul(k, 0x9E3779B1), 0x85EBCA6B);
    h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}
// Número estable a partir de un texto: cada usuario flota siempre igual
function semilla(texto) {
    let h = 0;
    for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) >>> 0;
    return h;
}

// ---------- Vista de burbujas (flotan libres, sin orden) ----------
// Cada burbuja deriva despacio, rebota contra las otras y contra los bordes,
// y se queda quieta mientras el mouse o el foco están sobre ella.
let fisica = null;

function nombreCorto(nombre) {
    // Nombre + primer apellido, para que quepa dentro de la burbuja
    const p = String(nombre || '').trim().split(/\s+/);
    return p.slice(0, 2).join(' ');
}

function pintarBurbujas(datos) {
    if (fisica) { fisica.detener(); fisica = null; }
    const $vista = $('#vistaBurbujas').empty().removeClass('libre');
    const sesion = obtenerSesion();

    if (!datos.length) {
        $vista.append(
            $('<div class="vacio">')
                .append('<div class="vacio-burbuja" aria-hidden="true"></div>')
                .append($('<p>').text('No hay nadie a bordo con este filtro.'))
        );
        return;
    }

    $vista.addClass('libre');
    const elementos = datos.slice().sort(function (a, b) { return a.idUsuario - b.idUsuario; }).map(function (u, i) {
        const s = semilla(u._id || String(u.idUsuario));
        const tam = window.innerWidth < 768 ? 100 + (s % 16) : 124 + (s % 26);   // celular 100–115 px, escritorio 124–149 px
        const $b = $('<button type="button" class="burbuja">')
            .attr('data-id', u._id)
            .attr('data-rol', u.rol)
            .attr('aria-label', 'Ver ficha de ' + u.nombre + ', ' + nombreRol(u.rol) + (u.activo ? '' : ', inactivo'))
            .toggleClass('inactiva', !u.activo)
            .toggleClass('soy-yo', !!sesion && sesion.usuario.idUsuario === u.idUsuario)
            .css({ '--tam': tam + 'px', '--entrada': (i * 45) + 'ms' });
        const $cuerpo = $('<span class="burbuja-cuerpo">');
        $cuerpo.append($('<span class="burbuja-nombre">').text(nombreCorto(u.nombre)));
        $cuerpo.append($('<span class="burbuja-rol">').text(nombreRol(u.rol)));
        $b.append($cuerpo);
        $vista.append($b);
        return { el: $b[0], r: tam / 2, s: s };
    });

    fisica = crearFisica($vista[0], elementos);
}

function crearFisica(contenedor, burbujas) {
    const VEL_MAX = 0.28, SEPARACION = 14;
    let ancho = 0, alto = 0, cuadro = null, activo = true;

    // Alto del espacio según cuántas burbujas hay (más gente, más mar)
    function medir() {
        ancho = contenedor.clientWidth;
        const areaBurbujas = burbujas.reduce(function (t, b) { return t + Math.PI * Math.pow(b.r + SEPARACION, 2); }, 0);
        alto = Math.max(440, Math.round(areaBurbujas * 2.5 / Math.max(ancho, 1)));
        contenedor.style.height = alto + 'px';
    }
    medir();

    // Posición inicial pseudoaleatoria (estable por usuario) y velocidad suave
    burbujas.forEach(function (b, i) {
        const azarX = azar(b.s, 1), azarY = azar(b.s, 2);
        b.x = b.r + azarX * Math.max(1, ancho - 2 * b.r);
        b.y = b.r + azarY * Math.max(1, alto - 2 * b.r);
        const ang = azar(b.s, 3) * Math.PI * 2;
        b.vx = Math.cos(ang) * VEL_MAX * .6;
        b.vy = Math.sin(ang) * VEL_MAX * .6;
        b.quieta = false;
        b.el.addEventListener('mouseenter', function () { b.quieta = true; });
        b.el.addEventListener('mouseleave', function () { b.quieta = false; });
        b.el.addEventListener('focus', function () { b.quieta = true; });
        b.el.addEventListener('blur', function () { b.quieta = false; });
    });

    function separar() {
        for (let i = 0; i < burbujas.length; i++) {
            for (let j = i + 1; j < burbujas.length; j++) {
                const a = burbujas[i], b = burbujas[j];
                const dx = b.x - a.x, dy = b.y - a.y;
                const dist = Math.hypot(dx, dy) || 0.01;
                const minimo = a.r + b.r + SEPARACION;
                if (dist < minimo) {
                    const empuje = (minimo - dist) / 2;
                    const nx = dx / dist, ny = dy / dist;
                    if (!a.quieta) { a.x -= nx * empuje; a.y -= ny * empuje; }
                    if (!b.quieta) { b.x += nx * empuje; b.y += ny * empuje; }
                    // Rebote suave: intercambian un poco de velocidad
                    const va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny;
                    a.vx += (vb - va) * nx * .5; a.vy += (vb - va) * ny * .5;
                    b.vx += (va - vb) * nx * .5; b.vy += (va - vb) * ny * .5;
                }
            }
        }
    }

    function paredes(b) {
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
        if (b.x > ancho - b.r) { b.x = ancho - b.r; b.vx = -Math.abs(b.vx); }
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }
        if (b.y > alto - b.r) { b.y = alto - b.r; b.vy = -Math.abs(b.vy); }
    }

    function dibujar() {
        burbujas.forEach(function (b) {
            b.el.style.transform = 'translate(' + (b.x - b.r) + 'px,' + (b.y - b.r) + 'px)';
        });
    }

    // Acomodo inicial para que arranquen sin encimarse
    for (let k = 0; k < 220; k++) { separar(); burbujas.forEach(paredes); }
    dibujar();

    function paso(t) {
        if (!activo) return;
        if (!document.hidden) {
            burbujas.forEach(function (b) {
                if (b.quieta) return;
                // Pequeña corriente que cambia con el tiempo para que nunca se queden quietas
                b.vx += Math.sin(t / 2400 + b.s) * 0.004;
                b.vy += Math.cos(t / 2900 + b.s * .7) * 0.004;
                const v = Math.hypot(b.vx, b.vy);
                if (v > VEL_MAX) { b.vx *= VEL_MAX / v; b.vy *= VEL_MAX / v; }
                b.x += b.vx; b.y += b.vy;
                paredes(b);
            });
            separar();
            dibujar();
        }
        cuadro = requestAnimationFrame(paso);
    }
    if (!reducirMovimiento) cuadro = requestAnimationFrame(paso);

    function alCambiarTamano() {
        medir();
        for (let k = 0; k < 60; k++) { separar(); burbujas.forEach(paredes); }
        dibujar();
    }
    window.addEventListener('resize', alCambiarTamano);

    return {
        detener: function () {
            activo = false;
            cancelAnimationFrame(cuadro);
            window.removeEventListener('resize', alCambiarTamano);
        }
    };
}

// ---------- Búsqueda ----------
function aplicarBusqueda() {
    const q = String($('#buscar').val() || '').trim().toLowerCase();
    let coincidencias = 0;
    $('.burbuja').each(function () {
        const u = buscarPorId($(this).attr('data-id'));
        const ok = !q || (u && (String(u.nombre).toLowerCase().includes(q) || String(u.correo).toLowerCase().includes(q)));
        $(this).toggleClass('oculta', !ok).toggleClass('resaltada', !!q && ok);
        if (ok) coincidencias++;
    });
    $('#tablaRegistros tr').each(function () {
        $(this).toggleClass('d-none', !!q && !$(this).text().toLowerCase().includes(q));
    });
    $('#contador').text(q ? coincidencias : registros.length);
}

// ---------- Ficha (la burbuja se "expande") ----------
function abrirFicha(u, burbuja) {
    if (!u) return;
    usuarioAbierto = u;
    burbujaOrigen = burbuja;

    $('#fichaBurbuja').text(iniciales(u.nombre)).attr('data-rol', u.rol).toggleClass('inactiva', !u.activo);
    $('#fichaNombre').text(u.nombre);
    $('#fichaCorreo').text(u.correo).attr('href', 'mailto:' + u.correo);
    $('#fichaRol').text(nombreRol(u.rol)).attr('data-rol', u.rol);
    $('#fichaEstado').text(u.activo ? 'Activo' : 'Inactivo').toggleClass('apagada', !u.activo);
    $('#fichaId').text(u.idUsuario);
    $('#fichaFecha').text(formatearFecha(u.fechaRegistro));

    const fondo = document.getElementById('fichaFondo');
    const ficha = document.getElementById('ficha');
    fondo.hidden = false;
    document.body.classList.add('ficha-abierta');

    if (!reducirMovimiento && burbuja) {
        // FLIP: la ficha arranca del tamaño y posición de la burbuja y crece hasta su lugar
        const rb = burbuja.getBoundingClientRect();
        const rf = ficha.getBoundingClientRect();
        const dx = (rb.left + rb.width / 2) - (rf.left + rf.width / 2);
        const dy = (rb.top + rb.height / 2) - (rf.top + rf.height / 2);
        const escala = rb.width / rf.width;
        ficha.animate([
            { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + escala + ')', borderRadius: '50%', opacity: .6 },
            { transform: 'none', borderRadius: '1.75rem', opacity: 1 }
        ], { duration: 520, easing: 'cubic-bezier(.34,1.36,.64,1)' });
        fondo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' });
    }
    $('#fichaCerrar').trigger('focus');
}

function cerrarFicha(sinAnimar) {
    const fondo = document.getElementById('fichaFondo');
    const ficha = document.getElementById('ficha');
    if (fondo.hidden) return;

    function terminar() {
        fondo.hidden = true;
        document.body.classList.remove('ficha-abierta');
        if (burbujaOrigen && sinAnimar !== true) burbujaOrigen.focus();
    }
    if (reducirMovimiento || sinAnimar === true || !burbujaOrigen || !document.body.contains(burbujaOrigen)) {
        terminar();
        return;
    }
    // La ficha vuelve a encogerse dentro de su burbuja
    const rb = burbujaOrigen.getBoundingClientRect();
    const rf = ficha.getBoundingClientRect();
    const dx = (rb.left + rb.width / 2) - (rf.left + rf.width / 2);
    const dy = (rb.top + rb.height / 2) - (rf.top + rf.height / 2);
    const escala = rb.width / rf.width;
    fondo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
    ficha.animate([
        { transform: 'none', borderRadius: '1.75rem', opacity: 1 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + escala + ')', borderRadius: '50%', opacity: 0 }
    ], { duration: 320, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = function () {
        fondo.getAnimations().forEach(function (a) { a.cancel(); });
        terminar();
    };
}

// Mantiene el foco dentro de la ficha mientras está abierta
function atraparFoco(e) {
    const enfocables = $('#ficha').find('button, a[href]').filter(':visible').toArray();
    if (!enfocables.length) return;
    const primero = enfocables[0], ultimo = enfocables[enfocables.length - 1];
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
}

// ---------- Vista de tabla ----------
function pintarTabla(datos) {
    const $tbody = $('#tablaRegistros').empty();
    datos.forEach(function (registro) {
        const fila = $('<tr>');
        fila.append($('<td>').text(registro.idUsuario !== undefined ? registro.idUsuario : ''));
        fila.append($('<td>').text(registro.nombre || ''));
        fila.append($('<td>').text(registro.correo || ''));
        fila.append($('<td>').append($('<span class="pastilla">').attr('data-rol', registro.rol).text(nombreRol(registro.rol))));
        fila.append($('<td>').text(formatearFecha(registro.fechaRegistro)));
        fila.append($('<td>').append($('<span class="pastilla">').toggleClass('apagada', !registro.activo).text(registro.activo ? 'Sí' : 'No')));
        const acciones = $('<td class="text-end text-nowrap">');
        acciones.append($('<button type="button" class="btn-ficha chico me-2 btn-editar">').attr('data-id', registro._id).text('Editar'));
        acciones.append($('<button type="button" class="btn-ficha chico peligro btn-eliminar">').attr('data-id', registro._id).text('Eliminar'));
        fila.append(acciones);
        $tbody.append(fila);
    });
}

// ---------- Formulario ----------
function abrirEdicion(registro) {
    if (!registro) return;
    $('#formRegistro')[0].reset();
    $('#registroId').val(registro._id);
    $('#tituloModal').text('Editar usuario');
    $('#idUsuario').val(registro.idUsuario);
    $('#nombre').val(registro.nombre);
    $('#correo').val(registro.correo);
    $('#contra').val('').prop('required', false).attr('placeholder', 'Dejar vacía para no cambiarla');
    $('#rol').val(registro.rol);
    $('#activo').val(String(Boolean(registro.activo)));
    modalFormulario.show();
}

function guardarRegistro() {
    const id = $('#registroId').val();

    const objeto = {
        idUsuario: Number($('#idUsuario').val()),
        nombre: $('#nombre').val().trim(),
        correo: $('#correo').val().trim(),
        contra: $('#contra').val(),
        rol: $('#rol').val(),
        activo: $('#activo').val() === 'true'
    };

    if (!objeto.idUsuario || !objeto.nombre || !objeto.correo || !objeto.rol) {
        mostrarMensaje('Todos los campos son obligatorios', 'danger');
        return;
    }

    // Al crear, la contraseña es obligatoria; al editar, si queda vacía no se envía y se conserva la actual
    if (!objeto.contra) {
        if (!id) {
            mostrarMensaje('La contraseña es obligatoria', 'danger');
            return;
        }
        delete objeto.contra;
    }

    $.ajax({
        type: id ? 'PUT' : 'POST',
        url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto),
        contentType: 'application/json',
        dataType: 'json',
        success: function () {
            modalFormulario.hide();
            $('#formRegistro')[0].reset();
            mostrarMensaje(id ? 'Usuario actualizado correctamente' : 'Usuario creado correctamente', 'success');
            consultarDatos();
        },
        error: function (xhr) { mostrarError(xhr); }
    });
}

// ---------- Avisos ----------
let temporizadorAviso = null;
function mostrarMensaje(texto, tipo) {
    $('#mensaje').removeClass('d-none exito error').addClass(tipo === 'success' ? 'exito' : 'error').text(texto);
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(function () { $('#mensaje').addClass('d-none'); }, 4000);
}

function mostrarError(xhr) {
    const texto = xhr.responseJSON && xhr.responseJSON.mensaje ? xhr.responseJSON.mensaje : 'Error al comunicar con la API';
    mostrarMensaje(texto, 'danger');
}