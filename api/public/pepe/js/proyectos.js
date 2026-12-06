// Proyectos: tarjetas de "expediciones" + ficha + mapa 3D (MarViva Earth)
const URL_API = '/api/proyectos';
const ESTADOS = {
    ACTIVO: 'Activo',
    EN_PAUSA: 'En pausa',
    FINALIZADO: 'Finalizado'
};
let registros = [];
let filtro = 'todos';
let abierto = null;          // proyecto mostrado en la ficha
let origenFicha = null;      // tarjeta que abrió la ficha (para devolver el foco)
let mapaDesactualizado = true;
let modalFormulario, modalEliminar;

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));
    consultarDatos();

    $('#buscar').on('input', pintar);

    $('[data-filtro]').on('click', function () {
        filtro = $(this).attr('data-filtro');
        $('[data-filtro]').removeClass('activo').attr('aria-pressed', 'false');
        $(this).addClass('activo').attr('aria-pressed', 'true');
        pintar();
    });

    $('[data-vista]').on('click', function () {
        const vista = $(this).attr('data-vista');
        $('[data-vista]').removeClass('activo').attr('aria-pressed', 'false');
        $(this).addClass('activo').attr('aria-pressed', 'true');
        $('#vistaTarjetas').toggleClass('d-none', vista !== 'tarjetas');
        $('#vistaMapa').toggleClass('d-none', vista !== 'mapa');
        $('.resumen-estados, .buscador, .filtros').toggleClass('d-none', vista === 'mapa');
        if (vista === 'mapa' && mapaDesactualizado) {
            document.getElementById('mapaProyectos').src = '/earth/?modo=proyectos&t=' + Date.now();
            mapaDesactualizado = false;
        }
    });

    $('#btnNuevo').on('click', function () {
        $('#formRegistro')[0].reset();
        $('#registroId').val('');
        $('#idProyecto').val(siguienteId());
        $('#tituloModal').text('Nuevo proyecto');
        modalFormulario.show();
    });

    $('#vistaTarjetas').on('click', '.expedicion', function () {
        const p = registros.find(r => r._id === $(this).attr('data-id'));
        if (p) abrirFicha(p, this);
    });

    $('#fichaCerrar').on('click', cerrarFicha);
    $('#fichaFondo').on('click', function (e) { if (e.target === this) cerrarFicha(); });
    $(document).on('keydown', function (e) {
        if ($('#fichaFondo').prop('hidden')) return;
        if (e.key === 'Escape') cerrarFicha();
        if (e.key === 'Tab') atraparFoco(e);
    });

    $('#fichaEditar').on('click', function () {
        const p = abierto;
        cerrarFicha(false);
        editar(p);
    });
    $('#fichaEliminar').on('click', function () {
        const p = abierto;
        cerrarFicha(false);
        $('#registroEliminar').val(p._id);
        $('#nombreEliminar').text(p.nombre);
        modalEliminar.show();
    });

    $('#formRegistro').on('submit', function (e) {
        e.preventDefault();
        guardarRegistro();
    });

    $('#confirmarEliminar').on('click', function () {
        $.ajax({
            type: 'DELETE',
            url: URL_API + '/' + $('#registroEliminar').val(),
            dataType: 'json',
            success: function () {
                modalEliminar.hide();
                mostrarMensaje('Proyecto eliminado correctamente', 'success');
                mapaDesactualizado = true;
                consultarDatos();
            },
            error: mostrarError
        });
    });
});

// ---------- Datos ----------
function consultarDatos() {
    $.ajax({
        type: 'GET',
        url: URL_API,
        dataType: 'json',
        success: function (datos) { registros = Array.isArray(datos) ? datos : []; pintar(); },
        error: function (xhr) {
            if (xhr.status === 404) { registros = []; pintar(); return; }
            mostrarError(xhr);
        }
    });
}

function siguienteId() {
    return registros.reduce((max, r) => Math.max(max, Number(r.idProyecto) || 0), 0) + 1;
}

function normalizar(t) {
    return String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// ---------- Fechas ----------
function fechaParaInput(valor) {
    if (!valor) return '';
    const f = new Date(valor);
    return isNaN(f) ? '' : f.toISOString().slice(0, 10);
}
function fechaCorta(valor) {
    const iso = fechaParaInput(valor);
    if (!iso) return '';
    const [a, m, d] = iso.split('-');
    const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return Number(d) + ' ' + meses[Number(m) - 1] + ' ' + a;
}
// Avance en el tiempo entre inicio y fin (0–100), o null si no hay fin
function avanceTiempo(p) {
    const ini = new Date(p.fechaInicio), fin = new Date(p.fechaFin);
    if (p.estado === 'FINALIZADO') return 100;
    if (!p.fechaFin || isNaN(ini) || isNaN(fin) || fin <= ini) return null;
    return Math.round(Math.min(1, Math.max(0, (Date.now() - ini) / (fin - ini))) * 100);
}
function textoArreglo(t) {
    return t.split('\n').map(l => l.trim()).filter(Boolean);
}
// Acepta URLs (https://...) o rutas del sitio como "img/coco-1.jpg" (se sirven desde /img/)
function rutaFoto(u) {
    if (typeof u !== 'string' || !u.trim()) return null;
    u = u.trim();
    if (/^https?:\/\//i.test(u)) return u;
    if (/^\/?[\w\-./]+\.(jpe?g|png|webp|gif|avif)$/i.test(u) && !u.includes('..')) return '/' + u.replace(/^\/+/, '');
    return null;
}
function fotosDe(p) {
    return (p.fotografias || []).map(rutaFoto).filter(Boolean);
}
// Pone la foto de fondo; si no carga (archivo inexistente), deja la portada sin foto
function ponerPortada(caja, foto, inicial) {
    caja.removeClass('sin-foto').css('background-image', '').find('.inicial').remove();
    const sinFoto = function () {
        caja.addClass('sin-foto').css('background-image', '');
        if (inicial) caja.prepend($('<span class="inicial">').text(inicial));
    };
    if (!foto) return sinFoto();
    const img = new Image();
    img.onload = function () { caja.css('background-image', 'url("' + foto.replace(/"/g, '%22') + '")'); };
    img.onerror = sinFoto;
    img.src = foto;
}

// ---------- Tarjetas ----------
function pintar() {
    const terminos = normalizar($('#buscar').val()).split(/\s+/).filter(Boolean);
    const visibles = registros.filter(p =>
        (filtro === 'todos' || p.estado === filtro) &&
        terminos.every(t => normalizar([p.nombre, p.provincia, p.tipo, p.descripcion].join(' ')).includes(t)));

    $('#contador').text(registros.length);
    $('#numActivo').text(registros.filter(p => p.estado === 'ACTIVO').length);
    $('#numPausa').text(registros.filter(p => p.estado === 'EN_PAUSA').length);
    $('#numFinal').text(registros.filter(p => p.estado === 'FINALIZADO').length);

    const rejilla = $('#vistaTarjetas').empty();
    if (!visibles.length) {
        rejilla.append($('<p class="vacio-expediciones">').text(registros.length
            ? 'Ningún proyecto coincide con la búsqueda.'
            : 'Todavía no hay proyectos. Creá el primero con “Nuevo proyecto”.'));
        return;
    }

    visibles.forEach(function (p, i) {
        const tarjeta = $('<button type="button" class="expedicion">')
            .attr({ 'data-id': p._id, 'data-estado': p.estado || '' })
            .css('animation-delay', Math.min(i, 12) * 45 + 'ms');

        const portada = $('<div class="expedicion-portada">');
        ponerPortada(portada, fotosDe(p)[0], (p.nombre || '?').trim().charAt(0));
        portada.append($('<span class="pastilla estado">').attr('data-estado', p.estado || '').text(ESTADOS[p.estado] || 'Sin estado'));
        tarjeta.append(portada);

        const cuerpo = $('<div class="expedicion-cuerpo">');
        cuerpo.append($('<p class="expedicion-lugar">').text([p.provincia, p.tipo].filter(Boolean).join(' · ')));
        cuerpo.append($('<h2 class="expedicion-nombre">').text(p.nombre || 'Proyecto ' + p.idProyecto));
        if (p.descripcion) cuerpo.append($('<p class="expedicion-desc">').text(p.descripcion));

        const pie = $('<div class="expedicion-pie">');
        pie.append(barraTiempo(p, true));
        const n = (p.objetivos || []).length;
        pie.append($('<span class="expedicion-meta">').text(n + (n === 1 ? ' objetivo' : ' objetivos')));
        cuerpo.append(pie);

        tarjeta.append(cuerpo);
        rejilla.append(tarjeta);
    });
}

function barraTiempo(p, compacta) {
    const pct = avanceTiempo(p);
    const caja = $('<div class="tiempo">').toggleClass('compacta', !!compacta);
    const fechas = $('<div class="tiempo-fechas">')
        .append($('<span>').text(fechaCorta(p.fechaInicio) || 'Sin inicio'))
        .append($('<span>').text(p.fechaFin ? fechaCorta(p.fechaFin) : 'Sin fecha de fin'));
    const barra = $('<div class="tiempo-barra">').attr('data-estado', p.estado || '');
    const relleno = $('<span>').css('width', (pct ?? 100) + '%').toggleClass('abierta', pct === null);
    barra.append(relleno);
    if (pct !== null) barra.attr({ role: 'img', 'aria-label': 'Avance en el tiempo: ' + pct + '%' });
    caja.append(fechas, barra);
    return caja;
}

// ---------- Ficha ----------
function abrirFicha(p, origen) {
    abierto = p;
    origenFicha = origen || null;
    ponerPortada($('#fichaPortada'), fotosDe(p)[0], '');
    $('#fichaEstado').attr('data-estado', p.estado || '').text(ESTADOS[p.estado] || 'Sin estado');
    $('#fichaTipo').text(p.tipo || 'Sin tipo');
    $('#fichaNombre').text(p.nombre || '');
    $('#fichaLugar').text(p.provincia || '');
    $('#fichaDescripcion').text(p.descripcion || '').toggle(!!p.descripcion);
    $('#fichaTiempo').empty().append(barraTiempo(p, false));

    const objetivos = p.objetivos || [];
    $('#fichaObjetivosBloque').toggle(objetivos.length > 0);
    $('#fichaObjetivos').empty().append(objetivos.map(o => $('<li>').text(o)));

    const fotos = $('#fichaFotos').empty();
    fotosDe(p).forEach(function (u, i) {
        fotos.append($('<a target="_blank" rel="noopener noreferrer">').attr('href', u).text('Foto ' + (i + 1) + ' ↗'));
    });

    $('#fichaId').text(p.idProyecto ?? '—');
    $('#fichaZona').text(p.idZona ?? '—');
    $('#fichaCoord').text(p.idCoordinador ?? '—');

    $('#fichaFondo').prop('hidden', false);
    $('body').addClass('ficha-abierta');
    $('#ficha').scrollTop(0);
    $('#fichaCerrar').trigger('focus');
}

function cerrarFicha(devolverFoco) {
    $('#fichaFondo').prop('hidden', true);
    $('body').removeClass('ficha-abierta');
    if (devolverFoco !== false && origenFicha && document.body.contains(origenFicha)) origenFicha.focus();
    abierto = null;
}

function atraparFoco(e) {
    const f = $('#ficha').find('button, a[href]').filter(':visible');
    if (!f.length) return;
    const primero = f[0], ultimo = f[f.length - 1];
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
}

// ---------- Formulario ----------
function editar(p) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(p._id);
    $('#tituloModal').text('Editar proyecto');
    $('#idProyecto').val(p.idProyecto);
    $('#nombre').val(p.nombre);
    $('#idZona').val(p.idZona);
    $('#idCoordinador').val(p.idCoordinador);
    // Si la provincia guardada no está en la lista, se agrega para no perderla
    if (p.provincia && !$('#provincia option').filter((i, o) => o.value === p.provincia).length) {
        $('#provincia').append(new Option(p.provincia, p.provincia));
    }
    $('#provincia').val(p.provincia || '');
    $('#tipo').val(p.tipo);
    $('#estado').val(p.estado || '');
    $('#fechaInicio').val(fechaParaInput(p.fechaInicio));
    $('#fechaFin').val(fechaParaInput(p.fechaFin));
    $('#descripcion').val(p.descripcion || '');
    $('#objetivos').val((p.objetivos || []).join('\n'));
    $('#fotografias').val((p.fotografias || []).join('\n'));
    modalFormulario.show();
}

function guardarRegistro() {
    const id = $('#registroId').val();
    const fechaInicio = $('#fechaInicio').val();
    const fechaFin = $('#fechaFin').val();
    if (fechaFin && fechaFin < fechaInicio) {
        mostrarMensaje('La fecha de fin no puede ser anterior a la de inicio', 'danger');
        return;
    }
    const objeto = {
        idProyecto: Number($('#idProyecto').val()),
        nombre: $('#nombre').val().trim(),
        idZona: Number($('#idZona').val()),
        idCoordinador: Number($('#idCoordinador').val()),
        provincia: $('#provincia').val(),
        tipo: $('#tipo').val().trim(),
        estado: $('#estado').val(),
        fechaInicio: fechaInicio,
        fechaFin: fechaFin || null,
        descripcion: $('#descripcion').val().trim(),
        objetivos: textoArreglo($('#objetivos').val()),
        fotografias: textoArreglo($('#fotografias').val())
    };
    $.ajax({
        type: id ? 'PUT' : 'POST',
        url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto),
        contentType: 'application/json',
        dataType: 'json',
        success: function () {
            modalFormulario.hide();
            mostrarMensaje(id ? 'Proyecto actualizado correctamente' : 'Proyecto creado correctamente', 'success');
            mapaDesactualizado = true;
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
