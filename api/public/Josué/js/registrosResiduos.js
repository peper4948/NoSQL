// Registros de residuos: báscula (total, composición por tipo, kilos por mes) + recolecciones
const URL_API = '/api/registrosresiduos';
const COLORES = {
    'plastico': '#7fe3d6', 'vidrio': '#8ccaf7', 'metal': '#c9b8f5', 'papel y carton': '#f7d38a',
    'redes de pesca': '#ff9f8a', 'residuos mixtos': '#a9b8c4', 'organico': '#a8e6a1'
};
const EXTRA = ['#f0a6ca', '#9be7ff', '#ffd59e', '#b8f2c8', '#d0c4ff'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
let registros = [];
let zonas = {}, proyectos = {};
let periodo = 'todo';
let tipoSel = null;
let modalFormulario, modalEliminar;

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));

    // Zonas y proyectos son para mostrar nombres; si el rol no puede leerlos se muestran los IDs
    $.when(cargarOpcional('/api/zonasconservacion'), cargarOpcional('/api/proyectos')).done(function (zs, ps) {
        zs.forEach(z => { zonas[z.idZona] = z; });
        ps.forEach(p => { proyectos[p.idProyecto] = p; });
        consultarDatos();
    });

    $('.filtro-vidrio').on('lg-change', function (e) { periodo = e.originalEvent.detail.value; pintar(); });
    $('#leyenda').on('click', '.chip-sol', function () {
        const t = $(this).attr('data-tipo');
        tipoSel = tipoSel === t ? null : t;
        pintar();
    });

    $('#btnNuevo').on('click', abrirNuevo);
    $('#tickets').on('click', '.btn-editar', function () {
        const r = registros.find(x => x._id === $(this).attr('data-id'));
        if (r) editar(r);
    });
    $('#tickets').on('click', '.btn-eliminar', function () {
        $('#registroEliminar').val($(this).attr('data-id'));
        modalEliminar.show();
    });
    $('#tiposRapidos').on('click', '.chip-sol', function () {
        $('#tipoResiduo').val($(this).attr('data-valor'));
        marcarTipoRapido();
    });
    $('#tipoResiduo').on('input', marcarTipoRapido);
    // Al escoger zona, si hay un solo proyecto en esa zona, se propone
    $('#idZona').on('change', function () {
        const enZona = Object.values(proyectos).filter(p => String(p.idZona) === $(this).val());
        if (enZona.length === 1 && !$('#idProyecto').val()) $('#idProyecto').val(String(enZona[0].idProyecto));
    });

    $('#formRegistro').on('submit', function (e) { e.preventDefault(); guardarRegistro(); });
    $('#confirmarEliminar').on('click', function () {
        $.ajax({
            type: 'DELETE', url: URL_API + '/' + $('#registroEliminar').val(), dataType: 'json',
            success: function () {
                modalEliminar.hide();
                mostrarMensaje('Registro eliminado correctamente', 'success');
                consultarDatos();
            },
            error: mostrarError
        });
    });
});

function cargarOpcional(url) {
    const d = $.Deferred();
    $.ajax({ type: 'GET', url: url, dataType: 'json', global: false })
        .done(r => d.resolve(Array.isArray(r) ? r : []))
        .fail(() => d.resolve([]));
    return d.promise();
}
function normalizar(t) {
    return String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}
function colorDe(tipo) {
    const k = normalizar(tipo);
    if (COLORES[k]) return COLORES[k];
    let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return EXTRA[h % EXTRA.length];
}
function kg(n) {
    return Number(n || 0).toLocaleString('es-CR', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
}

// ---------- Datos ----------
function consultarDatos() {
    $.ajax({
        type: 'GET', url: URL_API, dataType: 'json',
        success: function (d) { registros = Array.isArray(d) ? d : []; pintar(); },
        error: function (xhr) {
            if (xhr.status === 404) { registros = []; pintar(); return; }
            mostrarError(xhr);
        }
    });
}

function enPeriodo(r) {
    if (periodo === 'todo') return true;
    const f = new Date(r.fechaRecoleccion);
    if (isNaN(f)) return false;
    if (periodo === 'anio') return f.getUTCFullYear() === new Date().getFullYear();
    return Date.now() - f.getTime() <= 90 * 864e5;
}

// ---------- Pintar ----------
function pintar() {
    const delPeriodo = registros.filter(enPeriodo);

    // Composición por tipo (del período, sin el filtro de tipo)
    const porTipo = new Map();
    delPeriodo.forEach(function (r) {
        const k = normalizar(r.tipoResiduo);
        if (!porTipo.has(k)) porTipo.set(k, { clave: k, nombre: String(r.tipoResiduo || 'Sin tipo').trim(), kg: 0 });
        porTipo.get(k).kg += Number(r.cantidadKg) || 0;
    });
    const tipos = [...porTipo.values()].sort((a, b) => b.kg - a.kg);
    if (tipoSel && !porTipo.has(tipoSel)) tipoSel = null;
    const total = tipos.reduce((s, t) => s + t.kg, 0);

    const visibles = delPeriodo.filter(r => !tipoSel || normalizar(r.tipoResiduo) === tipoSel);
    const kgVisibles = visibles.reduce((s, r) => s + (Number(r.cantidadKg) || 0), 0);
    contar('#totalKg', kgVisibles);
    $('#totalSub').text(visibles.length + (visibles.length === 1 ? ' recolección' : ' recolecciones') +
        (tipoSel ? ' de ' + porTipo.get(tipoSel).nombre.toLowerCase() : '') +
        (visibles.length ? ' · promedio ' + kg(kgVisibles / visibles.length) + ' kg' : ''));

    const comp = $('#composicion').empty();
    tipos.forEach(function (t) {
        comp.append($('<span>').css({ flexGrow: t.kg, background: colorDe(t.nombre) })
            .toggleClass('apagado', !!tipoSel && t.clave !== tipoSel)
            .attr('title', t.nombre + ': ' + kg(t.kg) + ' kg'));
    });
    comp.attr('aria-label', 'Composición: ' + tipos.map(t => t.nombre + ' ' + Math.round(t.kg / (total || 1) * 100) + '%').join(', '));

    const ley = $('#leyenda').empty();
    tipos.forEach(function (t) {
        ley.append($('<button type="button" class="chip-sol">')
            .attr({ 'data-tipo': t.clave, 'aria-pressed': String(t.clave === tipoSel) })
            .append($('<span class="punto-color">').css('--c', colorDe(t.nombre)))
            .append(document.createTextNode(t.nombre + ' · ' + Math.round(t.kg / (total || 1) * 100) + '%')));
    });

    pintarMeses(visibles);
    pintarTickets(visibles);
}

function pintarMeses(lista) {
    const porMes = new Map();
    lista.forEach(function (r) {
        const f = new Date(r.fechaRecoleccion); if (isNaN(f)) return;
        const k = f.getUTCFullYear() * 12 + f.getUTCMonth();
        porMes.set(k, (porMes.get(k) || 0) + (Number(r.cantidadKg) || 0));
    });
    const caja = $('#meses').empty();
    if (!porMes.size) { caja.append($('<p class="tenue m-0">').text('Sin datos en este período.')); return; }
    // Meses seguidos desde el primero hasta el último (máximo 12)
    const claves = [...porMes.keys()].sort((a, b) => a - b);
    const fin = claves[claves.length - 1];
    const ini = Math.max(claves[0], fin - 11);
    let max = 0;
    for (let k = ini; k <= fin; k++) max = Math.max(max, porMes.get(k) || 0);
    const partes = [];
    for (let k = ini; k <= fin; k++) {
        const v = porMes.get(k) || 0;
        const col = $('<div class="mes">');
        col.append($('<span class="mes-kg">').text(v ? kg(v) : ''));
        col.append($('<span class="mes-barra">').append($('<span>').css('height', (v / (max || 1) * 100) + '%')));
        col.append($('<span class="mes-nombre">').text(MESES[k % 12] + (k % 12 === 0 || k === ini ? ' ' + String(Math.floor(k / 12)).slice(2) : '')));
        caja.append(col);
        partes.push(MESES[k % 12] + ' ' + Math.floor(k / 12) + ': ' + kg(v) + ' kg');
    }
    caja.attr('aria-label', 'Kilos por mes. ' + partes.join(', '));
}

function pintarTickets(lista) {
    const cont = $('#tickets').empty();
    if (!lista.length) {
        cont.append($('<p class="solido vacio-modulo">').text(registros.length
            ? 'No hay recolecciones con ese filtro.'
            : 'Todavía no hay registros. Registrá la primera recolección.'));
        return;
    }
    lista.slice().sort((a, b) => new Date(b.fechaRecoleccion) - new Date(a.fechaRecoleccion) || b.idRegistroResiduo - a.idRegistroResiduo)
        .forEach(function (r, i) {
            const t = $('<article class="ticket aparece">').css({ '--c': colorDe(r.tipoResiduo), animationDelay: Math.min(i, 12) * 35 + 'ms' });
            t.append($('<div class="ticket-kg">').text(kg(r.cantidadKg)).append($('<small>').text(' kg')));
            t.append($('<div class="ticket-tipo">').append($('<span class="punto-color">').css('--c', colorDe(r.tipoResiduo))).append(document.createTextNode(r.tipoResiduo || 'Sin tipo')));
            t.append($('<p class="ticket-desc">').text(r.descripcion || ''));
            const dl = $('<dl class="ticket-datos">');
            const fila = (k, v) => dl.append($('<dt>').text(k), $('<dd>').text(v));
            fila('Fecha', fechaLarga(r.fechaRecoleccion));
            fila('Zona', zonas[r.idZona]?.nombre || 'Zona ' + r.idZona);
            fila('Proyecto', proyectos[r.idProyecto]?.nombre || 'Proyecto ' + r.idProyecto);
            fila('Recolectó', 'Usuario ' + r.idUsuario);
            t.append(dl);
            t.append($('<div class="ticket-pie">')
                .append($('<span class="tenue small">').text('N.º ' + String(r.idRegistroResiduo).padStart(4, '0')))
                .append($('<span class="d-flex gap-2">')
                    .append($('<button type="button" class="accion-mini btn-editar">').attr('data-id', r._id).text('Editar'))
                    .append($('<button type="button" class="accion-mini peligro btn-eliminar">').attr('data-id', r._id).text('Eliminar'))));
            cont.append(t);
        });
}

function contar(sel, valor) {
    const el = $(sel);
    const desde = Number(el.attr('data-valor')) || 0;
    el.attr('data-valor', valor);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || desde === valor) { el.text(kg(valor)); return; }
    const t0 = performance.now();
    (function paso(t) {
        const k = Math.min(1, (t - t0) / 800);
        el.text(kg(desde + (valor - desde) * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(paso);
    })(t0);
}

// ---------- Fechas ----------
function fechaParaInput(v) {
    if (!v) return '';
    const f = new Date(v);
    return isNaN(f) ? '' : f.toISOString().slice(0, 10);
}
function fechaLarga(v) {
    const s = fechaParaInput(v);
    return s ? Number(s.slice(8, 10)) + ' ' + MESES[Number(s.slice(5, 7)) - 1] + ' ' + s.slice(0, 4) : 'Sin fecha';
}

// ---------- Formulario ----------
function llenarSelects(idZona, idProyecto) {
    const ids = (obj, campo) => [...new Set([...Object.keys(obj).map(Number), ...registros.map(r => Number(r[campo]))])]
        .filter(n => !isNaN(n)).sort((a, b) => a - b);
    const sz = $('#idZona').empty().append(new Option('Seleccione una zona', ''));
    ids(zonas, 'idZona').forEach(id => sz.append(new Option(id + ' · ' + (zonas[id]?.nombre || 'Zona ' + id), id)));
    const sp = $('#idProyecto').empty().append(new Option('Seleccione un proyecto', ''));
    ids(proyectos, 'idProyecto').forEach(id => sp.append(new Option(id + ' · ' + (proyectos[id]?.nombre || 'Proyecto ' + id), id)));
    if (idZona != null) sz.val(String(idZona));
    if (idProyecto != null) sp.val(String(idProyecto));
    // Tipos ya usados como atajos
    const tipos = [...new Map(registros.map(r => [normalizar(r.tipoResiduo), String(r.tipoResiduo).trim()])).values()].filter(Boolean).sort();
    $('#tiposRapidos').empty().append(tipos.map(t => $('<button type="button" class="chip-sol">').attr({ 'data-valor': t, 'aria-pressed': 'false' })
        .append($('<span class="punto-color">').css('--c', colorDe(t))).append(document.createTextNode(t))));
}
function marcarTipoRapido() {
    const v = normalizar($('#tipoResiduo').val());
    $('#tiposRapidos .chip-sol').each(function () { $(this).attr('aria-pressed', String(normalizar($(this).attr('data-valor')) === v)); });
}

function abrirNuevo() {
    $('#formRegistro')[0].reset();
    $('#registroId').val('');
    $('#tituloModal').text('Registrar recolección');
    llenarSelects();
    $('#idRegistroResiduo').val(registros.reduce((m, r) => Math.max(m, Number(r.idRegistroResiduo) || 0), 0) + 1);
    $('#fechaRecoleccion').val(new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10));
    $('#idUsuario').val(obtenerSesion()?.usuario?.idUsuario || '');
    marcarTipoRapido();
    modalFormulario.show();
}

function editar(r) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(r._id);
    $('#tituloModal').text('Editar recolección');
    llenarSelects(r.idZona, r.idProyecto);
    $('#idRegistroResiduo').val(r.idRegistroResiduo);
    $('#tipoResiduo').val(r.tipoResiduo);
    $('#cantidadKg').val(r.cantidadKg);
    $('#fechaRecoleccion').val(fechaParaInput(r.fechaRecoleccion));
    $('#idUsuario').val(r.idUsuario);
    $('#descripcion').val(r.descripcion || '');
    marcarTipoRapido();
    modalFormulario.show();
}

function guardarRegistro() {
    const id = $('#registroId').val();
    const objeto = {
        idRegistroResiduo: Number($('#idRegistroResiduo').val()),
        tipoResiduo: $('#tipoResiduo').val().trim(),
        cantidadKg: Number($('#cantidadKg').val()),
        fechaRecoleccion: $('#fechaRecoleccion').val(),
        idZona: Number($('#idZona').val()),
        idProyecto: Number($('#idProyecto').val()),
        idUsuario: Number($('#idUsuario').val()),
        descripcion: $('#descripcion').val().trim()
    };
    $.ajax({
        type: id ? 'PUT' : 'POST',
        url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto), contentType: 'application/json', dataType: 'json',
        success: function () {
            modalFormulario.hide();
            mostrarMensaje(id ? 'Registro actualizado correctamente' : 'Recolección registrada correctamente', 'success');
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