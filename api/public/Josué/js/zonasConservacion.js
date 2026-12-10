// Zonas de conservación: mapa de Costa Rica con un punto por zona + lista + ficha
const URL_API = '/api/zonasconservacion';
const SVG = 'http://www.w3.org/2000/svg';
// Proyección del mapa (mapa-cr.js): misma escala que se usó para dibujar las provincias
const GEO = { lon0: -85.946441, lat1: 11.209937, sx: 177.3257, sy: 179.8318 };
let zonas = [];
let filtro = 'todas';
let seleccionada = null;
let modalFormulario, modalEliminar;

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));
    dibujarProvincias(document.getElementById('mapa'));
    dibujarProvincias(document.getElementById('mapaForm'));
    consultarDatos();

    $('.filtro-vidrio').on('lg-change', function (e) { filtro = e.originalEvent.detail.value; pintar(); });

    $('#lista').on('click', '.item-zona', function () { seleccionar($(this).attr('data-id')); });
    $('#mapa').on('click', '.pin', function () { seleccionar(this.getAttribute('data-id')); });
    $('#mapa').on('keydown', '.pin', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); seleccionar(this.getAttribute('data-id')); }
    });
    $('#recuadroCoco').on('click', function () { seleccionar($(this).attr('data-id')); });

    $('#btnNuevo').on('click', function () {
        $('#formRegistro')[0].reset();
        $('#registroId').val('');
        $('#tituloModal').text('Nueva zona');
        $('#idZona').val(zonas.reduce((m, z) => Math.max(m, Number(z.idZona) || 0), 0) + 1);
        $('#activa').prop('checked', true);
        llenarTipos();
        ponerPuntoForm();
        modalFormulario.show();
    });
    $('#fichaEditar').on('click', function () { const z = buscar(seleccionada); if (z) editar(z); });
    $('#fichaEliminar').on('click', function () {
        const z = buscar(seleccionada); if (!z) return;
        $('#registroEliminar').val(z._id);
        $('#nombreEliminar').text(z.nombre);
        modalEliminar.show();
    });

    // Tocar el mapa del formulario pone la latitud y longitud
    document.getElementById('mapaForm').addEventListener('click', function (e) {
        const pt = this.createSVGPoint();
        pt.x = e.clientX; pt.y = e.clientY;
        const p = pt.matrixTransform(this.getScreenCTM().inverse());
        const [lon, lat] = aGeo(p.x, p.y);
        $('#longitud').val(lon.toFixed(4));
        $('#latitud').val(lat.toFixed(4));
        ponerPuntoForm();
    });
    $('#latitud, #longitud').on('input', ponerPuntoForm);

    $('#formRegistro').on('submit', function (e) { e.preventDefault(); guardarRegistro(); });
    $('#confirmarEliminar').on('click', function () {
        $.ajax({
            type: 'DELETE', url: URL_API + '/' + $('#registroEliminar').val(), dataType: 'json',
            success: function () {
                modalEliminar.hide();
                seleccionada = null;
                mostrarMensaje('Zona eliminada correctamente', 'success');
                consultarDatos();
            },
            error: mostrarError
        });
    });
});

// ---------- Mapa ----------
function aXY(lon, lat) { return [(lon - GEO.lon0) * GEO.sx, (GEO.lat1 - lat) * GEO.sy]; }
function aGeo(x, y) { return [x / GEO.sx + GEO.lon0, GEO.lat1 - y / GEO.sy]; }
function enMapa(x, y) { return x >= -10 && x <= MAPA_CR.w + 10 && y >= -10 && y <= MAPA_CR.h + 10; }
function punto(z) {
    const c = z.ubicacion && z.ubicacion.coordinates;
    if (!Array.isArray(c) || !isFinite(c[0]) || !isFinite(c[1])) return null;
    return [Number(c[0]), Number(c[1])];
}

function dibujarProvincias(svg) {
    svg.setAttribute('viewBox', '-20 -20 ' + (MAPA_CR.w + 40) + ' ' + (MAPA_CR.h + 40));
    const g = document.createElementNS(SVG, 'g');
    g.setAttribute('class', 'provincias');
    Object.entries(MAPA_CR.provincias).forEach(function ([nombre, datos]) {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', datos.d);
        path.setAttribute('class', 'provincia');
        const t = document.createElementNS(SVG, 'title'); t.textContent = nombre; path.append(t);
        g.append(path);
    });
    svg.append(g);
    const pins = document.createElementNS(SVG, 'g');
    pins.setAttribute('class', 'capa-pins');
    svg.append(pins);
}

function pintarPins(lista) {
    const capa = document.querySelector('#mapa .capa-pins');
    capa.replaceChildren();
    let fuera = null;
    lista.forEach(function (z, i) {
        const p = punto(z); if (!p) return;
        const [x, y] = aXY(p[0], p[1]);
        if (!enMapa(x, y)) { fuera = z; return; }   // Isla del Coco: queda en el recuadro
        const g = document.createElementNS(SVG, 'g');
        g.setAttribute('class', 'pin' + (z.activa ? ' activa' : '') + (String(z._id) === seleccionada ? ' sel' : ''));
        g.setAttribute('data-id', z._id);
        g.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
        g.setAttribute('tabindex', '0');
        g.setAttribute('role', 'button');
        g.setAttribute('aria-label', z.nombre + (z.activa ? ', activa' : ', inactiva'));
        g.style.animationDelay = Math.min(i, 12) * 60 + 'ms';
        g.innerHTML = '<circle class="onda" r="10"></circle><circle class="nucleo" r="7"></circle>';
        capa.append(g);
    });
    const coco = $('#recuadroCoco');
    if (fuera) {
        coco.prop('hidden', false).attr('data-id', fuera._id)
            .toggleClass('activa', !!fuera.activa).toggleClass('sel', String(fuera._id) === seleccionada)
            .text(fuera.nombre + ' · a 550 km ↙');
    } else coco.prop('hidden', true);
}

function ponerPuntoForm() {
    const capa = document.querySelector('#mapaForm .capa-pins');
    capa.replaceChildren();
    const lon = parseFloat($('#longitud').val()), lat = parseFloat($('#latitud').val());
    if (!isFinite(lon) || !isFinite(lat)) return;
    const [x, y] = aXY(lon, lat);
    if (!enMapa(x, y)) return;
    const g = document.createElementNS(SVG, 'g');
    g.setAttribute('class', 'pin activa sel');
    g.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
    g.innerHTML = '<circle class="onda" r="10"></circle><circle class="nucleo" r="7"></circle>';
    capa.append(g);
}

// ---------- Datos ----------
function consultarDatos() {
    $.ajax({
        type: 'GET', url: URL_API, dataType: 'json',
        success: function (d) { zonas = Array.isArray(d) ? d : []; pintar(); },
        error: function (xhr) {
            if (xhr.status === 404) { zonas = []; pintar(); return; }
            mostrarError(xhr);
        }
    });
}
function buscar(id) { return zonas.find(z => String(z._id) === String(id)); }

function visibles() {
    return zonas.filter(z => filtro === 'todas' || (filtro === 'activas' ? z.activa : !z.activa))
        .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
}

function pintar() {
    $('#contador').text(zonas.length);
    const lista = visibles();
    if (seleccionada && !lista.some(z => String(z._id) === seleccionada)) seleccionada = null;
    pintarPins(lista);

    const ul = $('#lista').empty();
    if (!lista.length) {
        ul.append($('<li class="vacio-modulo">').text(zonas.length ? 'No hay zonas con ese filtro.' : 'Todavía no hay zonas. Creá la primera con “+ Nueva zona”.'));
    }
    lista.forEach(function (z) {
        const b = $('<button type="button" class="item-zona">').attr('data-id', z._id)
            .toggleClass('sel', String(z._id) === seleccionada)
            .attr('aria-pressed', String(String(z._id) === seleccionada));
        b.append($('<span class="punto-estado">').toggleClass('activa', !!z.activa));
        b.append($('<span class="item-texto">')
            .append($('<strong>').text(z.nombre))
            .append($('<small>').text([z.provincia, z.tipo].filter(Boolean).join(' · '))));
        ul.append($('<li>').append(b));
    });
    pintarFicha();
}

function seleccionar(id) {
    seleccionada = String(id);
    pintar();
    const item = $('#lista .item-zona.sel')[0];
    if (item) item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function pintarFicha() {
    const z = buscar(seleccionada);
    $('#ficha').prop('hidden', !z);
    if (!z) return;
    $('#fichaEti').text('Zona ' + z.idZona + ' · ' + (z.provincia || ''));
    $('#fichaEstado').text(z.activa ? 'Activa' : 'Inactiva').toggleClass('activa', !!z.activa);
    $('#fichaNombre').text(z.nombre);
    $('#fichaDesc').text(z.tipo ? z.tipo + '. ' + (z.descripcion || '') : (z.descripcion || ''));
    const p = punto(z);
    $('#fichaCoord').text(p ? p[1].toFixed(4) + '° N · ' + Math.abs(p[0]).toFixed(4) + '° O' : 'Sin ubicación');
}

// ---------- Formulario ----------
function llenarTipos() {
    const tipos = [...new Set(zonas.map(z => z.tipo).filter(Boolean))].sort();
    $('#tiposZona').empty().append(tipos.map(t => $('<option>').attr('value', t)));
}

function editar(z) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(z._id);
    $('#tituloModal').text('Editar zona');
    llenarTipos();
    $('#idZona').val(z.idZona);
    $('#nombre').val(z.nombre);
    $('#tipo').val(z.tipo);
    if (z.provincia && !$('#provincia option').filter((i, o) => o.value === z.provincia).length) {
        $('#provincia').append(new Option(z.provincia, z.provincia));
    }
    $('#provincia').val(z.provincia || '');
    $('#descripcion').val(z.descripcion || '');
    $('#activa').prop('checked', !!z.activa);
    const p = punto(z);
    $('#longitud').val(p ? p[0] : '');
    $('#latitud').val(p ? p[1] : '');
    ponerPuntoForm();
    modalFormulario.show();
}

function guardarRegistro() {
    const id = $('#registroId').val();
    const objeto = {
        idZona: Number($('#idZona').val()),
        nombre: $('#nombre').val().trim(),
        tipo: $('#tipo').val().trim(),
        provincia: $('#provincia').val(),
        descripcion: $('#descripcion').val().trim(),
        activa: $('#activa').is(':checked'),
        // GeoJSON: [longitud, latitud]
        ubicacion: { type: 'Point', coordinates: [Number($('#longitud').val()), Number($('#latitud').val())] }
    };
    $.ajax({
        type: id ? 'PUT' : 'POST',
        url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto), contentType: 'application/json', dataType: 'json',
        success: function (r) {
            modalFormulario.hide();
            if (r && r._id) seleccionada = String(r._id);
            mostrarMensaje(id ? 'Zona actualizada correctamente' : 'Zona creada correctamente', 'success');
            consultarDatos();
        },
        error: mostrarError
    });
}

// ---------- Avisos ----------
let temporizadorAviso = null;
function mostrarMensaje(texto, tipo) {
    $('#mensaje').removeClass('d-none exito error').addClass(tipo === 'success' ? 'exito' : 'error').text(texto);
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(() => $('#mensaje').addClass('d-none'), 4000);
}
function mostrarError(xhr) {
    mostrarMensaje(xhr.responseJSON?.mensaje || 'Error al comunicar con la API', 'danger');
}