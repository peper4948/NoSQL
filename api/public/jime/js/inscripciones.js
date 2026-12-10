// Inscripciones: cada actividad es un bote; cada asiento, un cupo. Los asientos se pintan según el estado.
const URL_API = '/api/inscripciones';
const SVGNS = 'http://www.w3.org/2000/svg';
const ESTADOS = { CONFIRMADA: 'Confirmada', PENDIENTE: 'Pendiente', ASISTIO: 'Asistió', NO_ASISTIO: 'No asistió', CANCELADA: 'Cancelada' };
const ORDEN = { ASISTIO: 0, CONFIRMADA: 1, PENDIENTE: 2, NO_ASISTIO: 3 };
let inscripciones = [], actividades = [], usuarios = {};
let filtro = 'proximas';
let actSel = null;        // idActividad (número)
let pasSel = null;        // _id de la inscripción abierta
let modalFormulario, modalEliminar;
let ultimoBote = null;      // para animar los asientos solo al cambiar de actividad
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));
    const pedida = Number(new URLSearchParams(location.search).get('actividad'));
    if (pedida) actSel = pedida;

    $.when(cargarOpcional('/api/actividades'), cargarOpcional('/api/usuarios')).done(function (acts, us) {
        actividades = acts;
        us.forEach(u => { usuarios[u.idUsuario] = u.nombre; });
        $('#listaUsuarios').empty().append(us.map(u => $('<option>').attr('value', u.idUsuario).text(u.nombre)));
        // Si la actividad pedida por URL es pasada, se muestra el filtro "Todas"
        const a = actividades.find(x => Number(x.idActividad) === actSel);
        if ((a && !esProxima(a)) || !actividades.some(esProxima)) marcarFiltro('todas');
        consultarDatos();
    });

    $('.filtro-vidrio').on('lg-change', e => { filtro = e.originalEvent.detail.value; pintar(); });
    $('#listaAct').on('click', '.item-act', function () { actSel = Number($(this).attr('data-act')); pasSel = null; pintar(); });

    $('#bote').on('click', '.asiento', function () { tocarAsiento(this); });
    $('#bote').on('keydown', '.asiento', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tocarAsiento(this); }
    });

    $('.cambiar-estado').on('click', '.chip-sol', function () { cambiarEstado($(this).attr('data-estado')); });
    $('#pasEditar').on('click', () => { const i = buscar(pasSel); if (i) abrirFormulario(i); });
    $('#pasEliminar').on('click', () => { if (pasSel) { $('#registroEliminar').val(pasSel); modalEliminar.show(); } });
    $('#btnNuevo').on('click', () => abrirFormulario(null, actSel));
    $('#idActividad').on('change', avisarCupo);

    $('#formRegistro').on('submit', e => { e.preventDefault(); guardarRegistro(); });
    $('#confirmarEliminar').on('click', function () {
        $.ajax({
            type: 'DELETE', url: URL_API + '/' + $('#registroEliminar').val(), dataType: 'json',
            success: function () {
                modalEliminar.hide(); pasSel = null;
                mostrarMensaje('Inscripción eliminada correctamente', 'success'); consultarDatos();
            },
            error: mostrarError
        });
    });
});

function marcarFiltro(valor) {
    filtro = valor;
    $('.filtro-vidrio [role="radio"]').each(function () {
        const on = $(this).attr('data-value') === valor;
        $(this).attr('aria-checked', String(on)).prop('tabIndex', on ? 0 : -1);
    });
}

function consultarDatos() {
    $.ajax({
        type: 'GET', url: URL_API, dataType: 'json',
        success: d => { inscripciones = Array.isArray(d) ? d : []; pintar(); },
        error: xhr => { if (xhr.status === 404) { inscripciones = []; pintar(); } else mostrarError(xhr); }
    });
}
function buscar(id) { return inscripciones.find(i => String(i._id) === String(id)); }
// "Programadas" = las que todavía no se cerraron (ni finalizadas ni canceladas)
function esProxima(a) { return a.estado !== 'FINALIZADA' && a.estado !== 'CANCELADA'; }
function nombreUsuario(id) { return usuarios[id] || 'Usuario ' + id; }
function deActividad(idAct) {
    return inscripciones.filter(i => Number(i.idActividad) === Number(idAct));
}
function ocupados(idAct) { return deActividad(idAct).filter(i => i.estado !== 'CANCELADA'); }

// Todas las actividades conocidas (incluye las que solo aparecen en inscripciones)
function actividadesConocidas() {
    const lista = actividades.slice();
    inscripciones.forEach(i => {
        if (!lista.some(a => Number(a.idActividad) === Number(i.idActividad))) {
            lista.push({ idActividad: Number(i.idActividad), nombre: 'Actividad ' + i.idActividad, cupoMaximo: 0, sinDatos: true });
        }
    });
    return lista;
}

// ---------- Pintar ----------
function pintar() {
    const todas = actividadesConocidas();
    const visibles = todas.filter(a => filtro === 'todas' || (filtro === 'proximas' ? esProxima(a) : !esProxima(a)))
        .sort((a, b) => filtro === 'pasadas' ? new Date(b.fecha || 0) - new Date(a.fecha || 0) : new Date(a.fecha || 0) - new Date(b.fecha || 0));
    if (!visibles.some(a => Number(a.idActividad) === actSel)) actSel = visibles.length ? Number(visibles[0].idActividad) : null;

    const ul = $('#listaAct').empty();
    if (!visibles.length) ul.append($('<li class="vacio-modulo">').text('No hay actividades con ese filtro.'));
    visibles.forEach(function (a) {
        const n = ocupados(a.idActividad).length, max = Number(a.cupoMaximo) || 0;
        const b = $('<button type="button" class="item-act">').attr({ 'data-act': a.idActividad, 'aria-pressed': String(Number(a.idActividad) === actSel) })
            .toggleClass('sel', Number(a.idActividad) === actSel);
        b.append($('<span class="item-act-texto">')
            .append($('<strong>').text(a.nombre))
            .append($('<small>').text(a.fecha ? fechaLarga(a.fecha) + (a.estado ? ' · ' + a.estado.toLowerCase() : '') : 'Sin datos de la actividad')));
        b.append($('<span class="mini-cupo">').toggleClass('lleno', max > 0 && n >= max).text(n + (max ? '/' + max : '')));
        ul.append($('<li>').append(b));
    });
    pintarBote(todas.find(a => Number(a.idActividad) === actSel));
    pintarPasajero();
}

function pintarBote(a) {
    const svg = document.getElementById('bote');
    svg.replaceChildren();
    if (!a) {
        $('#actEti').text(''); $('#actNombre').text('Escogé una actividad');
        $('#ocupNum').text('0'); $('#ocupMax').text('/ 0'); $('#canceladas').text('');
        return;
    }
    const pasajeros = ocupados(a.idActividad).sort((x, y) => (ORDEN[x.estado] ?? 9) - (ORDEN[y.estado] ?? 9) || x.idInscripcion - y.idInscripcion);
    const max = Number(a.cupoMaximo) || 0;
    const asientos = Math.max(max, pasajeros.length, 4);
    $('#actEti').text('Actividad ' + a.idActividad + (a.fecha ? ' · ' + fechaLarga(a.fecha) : ''));
    $('#actNombre').text(a.nombre);
    contar('#ocupNum', pasajeros.length);
    $('#ocupMax').text(max ? ' / ' + max : '');
    const canc = deActividad(a.idActividad).filter(i => i.estado === 'CANCELADA');
    $('#canceladas').text(canc.length ? 'Se bajaron del bote (canceladas): ' + canc.map(i => nombreUsuario(i.idUsuario)).join(', ') : '');

    // Geometría: 4 asientos por fila (2 a cada lado del pasillo), el bote crece a lo largo
    const filas = Math.ceil(asientos / 4);
    const PASO = 46, POPA = 46, PROA = 120, ANCHO = 210;
    const largo = POPA + filas * PASO + PROA;
    svg.setAttribute('viewBox', '-100 -10 ' + (largo + 110) + ' ' + (ANCHO + 20));
    const cy = ANCHO / 2;
    // Casco visto desde arriba: popa recta, proa en punta
    const casco = 'M10,14 Q0,' + cy + ' 10,' + (ANCHO - 14) +
        ' L' + (POPA + filas * PASO) + ',' + (ANCHO - 6) +
        ' Q' + (largo - 30) + ',' + (ANCHO - 20) + ' ' + largo + ',' + cy +
        ' Q' + (largo - 30) + ',20 ' + (POPA + filas * PASO) + ',6 Z';
    // Estela detrás de la popa
    svg.append(el('path', { d: 'M8,' + (cy - 40) + ' Q-40,' + (cy - 60) + ' -90,' + (cy - 90) + ' M8,' + (cy + 40) + ' Q-40,' + (cy + 60) + ' -90,' + (cy + 90), class: 'estela' }));
    svg.append(el('path', { d: casco, class: 'casco' }));
    svg.append(el('path', { d: casco, class: 'borda', transform: 'translate(' + (largo * .04) + ' ' + ANCHO * .06 + ') scale(.92 .88)' }));
    svg.append(el('line', { x1: POPA - 10, x2: POPA + filas * PASO + 10, y1: cy, y2: cy, class: 'pasillo' }));
    const timon = el('text', { x: POPA + filas * PASO + 34, y: cy + 5, class: 'texto-proa' }); timon.textContent = 'PROA';
    svg.append(timon);

    const posY = [cy - 64, cy - 26, cy + 26, cy + 64];
    const animar = ultimoBote !== a.idActividad && !quieto();
    ultimoBote = a.idActividad;
    for (let s = 0; s < asientos; s++) {
        const fila = Math.floor(s / 4), col = s % 4;
        const x = POPA + fila * PASO + PASO / 2, y = posY[col];
        const p = pasajeros[s];
        const extra = max && s >= max;                       // más inscritos que cupo
        const estado = p ? (ESTADOS[p.estado] ? p.estado : 'CONFIRMADA') : 'libre';
        const g = el('g', {
            class: 'asiento ' + estado + (extra ? ' extra' : '') + (animar ? ' entra' : '') + (p && String(p._id) === pasSel ? ' sel' : ''),
            transform: 'translate(' + x + ' ' + y + ')', tabindex: 0, role: 'button',
            'data-id': p ? p._id : '', 'data-n': s + 1,
            'aria-label': p ? 'Asiento ' + (s + 1) + ': ' + nombreUsuario(p.idUsuario) + ', ' + ESTADOS[estado]
                            : 'Asiento ' + (s + 1) + ' libre. Inscribir a alguien'
        });
        if (animar) g.style.animationDelay = s * 18 + 'ms';
        g.append(el('rect', { x: -16, y: -15, width: 32, height: 30, rx: 9, class: 'cojin' }));
        if (p) {
            const ini = el('text', { x: 0, y: 5, class: 'inicial' });
            ini.textContent = iniciales(nombreUsuario(p.idUsuario));
            g.append(ini);
        } else {
            const mas = el('text', { x: 0, y: 5, class: 'mas' }); mas.textContent = '+'; g.append(mas);
        }
        svg.append(g);
    }
}

function iniciales(n) {
    const partes = String(n).replace(/^Usuario\s+/, '#').split(/\s+/).filter(Boolean);
    if (partes[0] && partes[0].startsWith('#')) return partes[0].slice(0, 3);
    return (partes[0]?.[0] || '') + (partes[1]?.[0] || '');
}
function el(tag, attrs) {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
}

function tocarAsiento(g) {
    const id = g.getAttribute('data-id');
    if (id) { pasSel = id; pintar(); document.getElementById('pasajero').scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'nearest' }); }
    else abrirFormulario(null, actSel);
}

// ---------- Ficha del pasajero ----------
function pintarPasajero() {
    const i = buscar(pasSel);
    if (i && Number(i.idActividad) !== actSel) pasSel = null;
    $('#pasajero').prop('hidden', !buscar(pasSel));
    if (!buscar(pasSel)) return;
    $('#pasEti').text('Inscripción ' + i.idInscripcion + ' · usuario ' + i.idUsuario);
    $('#pasNombre').text(nombreUsuario(i.idUsuario));
    $('#pasSub').text('Se inscribió el ' + fechaLarga(i.fechaInscripcion));
    $('#pasComentario').text(i.comentario ? '“' + i.comentario + '”' : '').toggle(!!i.comentario);
    $('#pasEstado').text(ESTADOS[i.estado] || i.estado || 'Sin estado').attr('data-estado', i.estado);
    $('.cambiar-estado .chip-sol').each(function () { $(this).attr('aria-pressed', String($(this).attr('data-estado') === i.estado)); });
}

function cambiarEstado(estado) {
    const i = buscar(pasSel);
    if (!i || i.estado === estado) return;
    const objeto = {
        idInscripcion: i.idInscripcion, idActividad: i.idActividad, idUsuario: i.idUsuario,
        fechaInscripcion: fechaParaInput(i.fechaInscripcion), estado: estado, comentario: i.comentario || ''
    };
    $.ajax({
        type: 'PUT', url: URL_API + '/' + i._id, data: JSON.stringify(objeto), contentType: 'application/json', dataType: 'json',
        success: function () {
            mostrarMensaje(nombreUsuario(i.idUsuario) + ': ' + ESTADOS[estado].toLowerCase(), 'success');
            if (estado === 'CANCELADA') pasSel = null;
            consultarDatos();
        },
        error: mostrarError
    });
}

// ---------- Formulario ----------
function abrirFormulario(i, idAct) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(i ? i._id : '');
    $('#tituloModal').text(i ? 'Editar inscripción' : 'Nueva inscripción');
    const sel = $('#idActividad').empty().append(new Option('Seleccione una actividad', ''));
    actividadesConocidas().sort((a, b) => a.idActividad - b.idActividad)
        .forEach(a => sel.append(new Option(a.idActividad + ' · ' + a.nombre, a.idActividad)));
    sel.val(String(i ? i.idActividad : (idAct ?? '')));
    $('#idInscripcion').val(i ? i.idInscripcion : siguienteId(inscripciones, 'idInscripcion'));
    $('#idUsuario').val(i ? i.idUsuario : '');
    $('#fechaInscripcion').val(i ? fechaParaInput(i.fechaInscripcion) : hoyISO());
    $('#estado').val(i?.estado || 'CONFIRMADA');
    $('#comentario').val(i?.comentario || '');
    avisarCupo();
    modalFormulario.show();
}

function avisarCupo() {
    const a = actividadesConocidas().find(x => String(x.idActividad) === $('#idActividad').val());
    if (!a || !a.cupoMaximo || $('#registroId').val()) { $('#avisoCupo').text(''); return; }
    const n = ocupados(a.idActividad).length;
    $('#avisoCupo').text(n >= a.cupoMaximo ? 'Ojo: esta actividad ya tiene el cupo lleno (' + n + '/' + a.cupoMaximo + ').'
        : 'Quedan ' + (a.cupoMaximo - n) + ' de ' + a.cupoMaximo + ' cupos.');
}

function guardarRegistro() {
    const id = $('#registroId').val();
    const objeto = {
        idInscripcion: Number($('#idInscripcion').val()),
        idActividad: Number($('#idActividad').val()),
        idUsuario: Number($('#idUsuario').val()),
        fechaInscripcion: $('#fechaInscripcion').val(),
        estado: $('#estado').val(),
        comentario: $('#comentario').val().trim()
    };
    $.ajax({
        type: id ? 'PUT' : 'POST', url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto), contentType: 'application/json', dataType: 'json',
        success: function (r) {
            modalFormulario.hide();
            actSel = objeto.idActividad;
            if (r && r._id) pasSel = String(r._id);
            mostrarMensaje(id ? 'Inscripción actualizada correctamente' : 'Inscripción creada correctamente', 'success');
            consultarDatos();
        },
        error: mostrarError
    });
}