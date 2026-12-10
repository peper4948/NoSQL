// Observación de especies: censo por especie + diario de avistamientos
const URL_API = '/api/observacionesespecies';
const COSTAS = {
    pacifico: ['guanacaste', 'puntarenas'],
    caribe: ['limon']
};
let observaciones = [];
let costa = 'todas';
let especieSel = null;   // clave normalizada de la especie escogida en el censo
let modalFormulario, modalEliminar;

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));
    consultarDatos();

    $('.filtro-vidrio').on('lg-change', function (e) { costa = e.originalEvent.detail.value; pintar(); });

    $('#censo').on('click', '.tarjeta-especie', function () {
        const clave = $(this).attr('data-especie');
        especieSel = especieSel === clave ? null : clave;
        pintar();
    });
    $('#quitarEspecie').on('click', function () { especieSel = null; pintar(); });

    $('#btnNuevo').on('click', function () { abrirNuevo(); });
    $('#diario').on('click', '.btn-editar', function () {
        const o = observaciones.find(x => x._id === $(this).attr('data-id'));
        if (o) editar(o);
    });
    $('#diario').on('click', '.btn-eliminar', function () {
        $('#registroEliminar').val($(this).attr('data-id'));
        modalEliminar.show();
    });
    $('.contador-form [data-paso]').on('click', function () {
        const v = Math.max(1, (Number($('#cantidad').val()) || 0) + Number($(this).attr('data-paso')));
        $('#cantidad').val(v);
    });

    $('#formRegistro').on('submit', function (e) { e.preventDefault(); guardarRegistro(); });
    $('#confirmarEliminar').on('click', function () {
        $.ajax({
            type: 'DELETE', url: URL_API + '/' + $('#registroEliminar').val(), dataType: 'json',
            success: function () {
                modalEliminar.hide();
                mostrarMensaje('Avistamiento eliminado correctamente', 'success');
                consultarDatos();
            },
            error: mostrarError
        });
    });
});

function normalizar(t) {
    return String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}
function capitalizar(t) {
    t = String(t || '').trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
}

// ---------- Datos ----------
function consultarDatos() {
    $.ajax({
        type: 'GET', url: URL_API, dataType: 'json',
        success: function (d) { observaciones = Array.isArray(d) ? d : []; pintar(); },
        error: function (xhr) {
            if (xhr.status === 404) { observaciones = []; pintar(); return; }
            mostrarError(xhr);
        }
    });
}

function enCosta(o) {
    return costa === 'todas' || COSTAS[costa].includes(normalizar(o.provincia));
}

// Agrupa por especie (sin importar tildes ni mayúsculas)
function agrupar(lista) {
    const mapa = new Map();
    lista.forEach(function (o) {
        const clave = normalizar(o.especie);
        if (!mapa.has(clave)) mapa.set(clave, { clave, nombre: capitalizar(o.especie), total: 0, veces: 0, ultima: null, provincias: new Set() });
        const g = mapa.get(clave);
        g.total += Number(o.cantidad) || 0;
        g.veces++;
        if (o.provincia) g.provincias.add(o.provincia);
        const f = new Date(o.fecha);
        if (!isNaN(f) && (!g.ultima || f > g.ultima)) g.ultima = f;
    });
    return [...mapa.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
}

// ---------- Pintar ----------
function pintar() {
    const deCosta = observaciones.filter(enCosta);
    const grupos = agrupar(deCosta);
    if (especieSel && !grupos.some(g => g.clave === especieSel)) especieSel = null;

    contar('#numIndividuos', deCosta.reduce((s, o) => s + (Number(o.cantidad) || 0), 0));
    contar('#numEspecies', grupos.length);
    contar('#numAvist', deCosta.length);

    // Censo
    const censo = $('#censo').empty();
    if (!grupos.length) {
        censo.append($('<p class="solido vacio-modulo">').text(observaciones.length
            ? 'No hay avistamientos en esta costa.'
            : 'Todavía no hay avistamientos. Registrá el primero con “+ Registrar avistamiento”.'));
    }
    const max = grupos.length ? grupos[0].total : 1;
    grupos.forEach(function (g, i) {
        const t = $('<button type="button" class="solido tarjeta-especie aparece">')
            .attr({ 'data-especie': g.clave, 'aria-pressed': String(g.clave === especieSel) })
            .toggleClass('sel', g.clave === especieSel)
            .css('animation-delay', Math.min(i, 12) * 40 + 'ms');
        t.append($('<span class="puesto">').text('#' + (i + 1)));
        t.append($('<span class="especie-nombre">').text(g.nombre));
        t.append($('<span class="especie-total">').text(g.total.toLocaleString('es-CR')).append($('<small>').text(g.total === 1 ? ' individuo' : ' individuos')));
        t.append($('<span class="especie-barra">').append($('<span>').css('width', Math.max(6, g.total / max * 100) + '%')));
        t.append($('<span class="especie-meta">').text(g.veces + (g.veces === 1 ? ' avistamiento' : ' avistamientos') +
            (g.ultima ? ' · último ' + fechaCorta(g.ultima) : '')));
        t.append($('<span class="especie-prov">').text([...g.provincias].join(' · ')));
        censo.append(t);
    });

    // Diario
    const sel = grupos.find(g => g.clave === especieSel);
    $('#quitarEspecie').prop('hidden', !sel).text(sel ? sel.nombre + ' ✕' : '')
        .attr('aria-label', sel ? 'Quitar filtro: ' + sel.nombre : '');
    const lista = deCosta.filter(o => !especieSel || normalizar(o.especie) === especieSel)
        .sort((a, b) => new Date(b.fecha) - new Date(a.fecha) || b.idObservacion - a.idObservacion);
    const ol = $('#diario').empty();
    if (!lista.length) ol.append($('<li class="vacio-modulo">').text('Sin avistamientos para mostrar.'));
    lista.forEach(function (o) {
        const li = $('<li class="entrada">');
        li.append($('<div class="entrada-fecha">')
            .append($('<span class="dia">').text(diaDe(o.fecha)))
            .append($('<span class="mes">').text(mesDe(o.fecha))));
        const cuerpo = $('<div class="entrada-cuerpo">');
        cuerpo.append($('<div class="entrada-titulo">')
            .append($('<strong>').text(capitalizar(o.especie)))
            .append($('<span class="cantidad">').text('× ' + o.cantidad)));
        cuerpo.append($('<p class="entrada-desc">').text(o.descripcion || ''));
        cuerpo.append($('<span class="tenue small">').text([o.provincia, 'ID ' + o.idObservacion].filter(Boolean).join(' · ')));
        li.append(cuerpo);
        li.append($('<div class="entrada-acciones">')
            .append($('<button type="button" class="accion-mini btn-editar">').attr('data-id', o._id).text('Editar'))
            .append($('<button type="button" class="accion-mini peligro btn-eliminar">').attr('data-id', o._id).text('Eliminar')));
        ol.append(li);
    });
}

// Cuenta hacia arriba (respeta "reducir movimiento")
function contar(sel, valor) {
    const el = $(sel);
    const desde = Number(el.attr('data-valor')) || 0;
    el.attr('data-valor', valor);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || desde === valor) { el.text(valor.toLocaleString('es-CR')); return; }
    const t0 = performance.now();
    (function paso(t) {
        const k = Math.min(1, (t - t0) / 700);
        el.text(Math.round(desde + (valor - desde) * (1 - Math.pow(1 - k, 3))).toLocaleString('es-CR'));
        if (k < 1) requestAnimationFrame(paso);
    })(t0);
}

// ---------- Fechas ----------
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fechaParaInput(v) {
    if (!v) return '';
    const f = new Date(v);
    return isNaN(f) ? '' : f.toISOString().slice(0, 10);
}
function diaDe(v) { const s = fechaParaInput(v); return s ? String(Number(s.slice(8, 10))) : '—'; }
function mesDe(v) { const s = fechaParaInput(v); return s ? MESES[Number(s.slice(5, 7)) - 1] + ' ' + s.slice(2, 4) : ''; }
function fechaCorta(v) { const s = fechaParaInput(v); return s ? Number(s.slice(8, 10)) + ' ' + MESES[Number(s.slice(5, 7)) - 1] : ''; }
function hoy() { return new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }

// ---------- Formulario ----------
function llenarEspecies() {
    const nombres = agrupar(observaciones).map(g => g.nombre);
    $('#listaEspecies').empty().append(nombres.map(n => $('<option>').attr('value', n)));
}

function abrirNuevo() {
    $('#formRegistro')[0].reset();
    $('#registroId').val('');
    $('#tituloModal').text('Registrar avistamiento');
    llenarEspecies();
    $('#idObservacion').val(observaciones.reduce((m, o) => Math.max(m, Number(o.idObservacion) || 0), 0) + 1);
    const g = agrupar(observaciones).find(x => x.clave === especieSel);
    $('#especie').val(g ? g.nombre : '');
    $('#cantidad').val(1);
    $('#fecha').val(hoy());
    modalFormulario.show();
}

function editar(o) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(o._id);
    $('#tituloModal').text('Editar avistamiento');
    llenarEspecies();
    $('#idObservacion').val(o.idObservacion);
    $('#especie').val(o.especie);
    $('#cantidad').val(o.cantidad);
    $('#fecha').val(fechaParaInput(o.fecha));
    if (o.provincia && !$('#provincia option').filter((i, op) => op.value === o.provincia).length) {
        $('#provincia').append(new Option(o.provincia, o.provincia));
    }
    $('#provincia').val(o.provincia || '');
    $('#descripcion').val(o.descripcion || '');
    modalFormulario.show();
}

function guardarRegistro() {
    const id = $('#registroId').val();
    const objeto = {
        idObservacion: Number($('#idObservacion').val()),
        especie: $('#especie').val().trim(),
        cantidad: Number($('#cantidad').val()),
        fecha: $('#fecha').val(),
        provincia: $('#provincia').val(),
        descripcion: $('#descripcion').val().trim()
    };
    $.ajax({
        type: id ? 'PUT' : 'POST',
        url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto), contentType: 'application/json', dataType: 'json',
        success: function () {
            modalFormulario.hide();
            mostrarMensaje(id ? 'Avistamiento actualizado correctamente' : 'Avistamiento registrado correctamente', 'success');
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