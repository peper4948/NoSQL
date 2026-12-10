// Avances de proyectos: un tubo por proyecto (se llena con el último avance) + bitácora
const URL_API = '/api/avances';
let avances = [];
let proyectos = {};      // idProyecto -> proyecto (si el rol puede leer proyectos)
let usuarios = {};       // idUsuario -> nombre (solo si el rol puede leer usuarios)
let seleccionado = null; // idProyecto mostrado abajo
let filtro = 'todos';
let modalFormulario, modalEliminar;

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));

    // Proyectos y usuarios son opcionales: si el rol no tiene permiso, se muestran los IDs
    $.when(cargarOpcional('/api/proyectos'), cargarOpcional('/api/usuarios')).done(function (ps, us) {
        ps.forEach(p => { proyectos[p.idProyecto] = p; });
        us.forEach(u => { usuarios[u.idUsuario] = u.nombre; });
        consultarDatos();
    });

    // El control segmentado de vidrio (liquid-glass.js) mueve la pastilla y avisa con 'lg-change'
    $('.filtro-vidrio').on('lg-change', function (e) {
        filtro = e.originalEvent.detail.value;
        aplicarFiltro();
    });

    $('#tubos').on('click', '.tubo', function () { seleccionar(Number($(this).attr('data-proyecto'))); });

    $('#btnNuevo').on('click', function () { abrirNuevo(seleccionado); });
    $('#btnAvanceProyecto').on('click', function () { abrirNuevo(seleccionado); });

    $('#porcentaje').on('input', actualizarAyuda);
    $('#idProyecto').on('change', actualizarAyuda);

    $('#bitacora').on('click', '.btn-editar', function () {
        const a = avances.find(x => x._id === $(this).attr('data-id'));
        if (a) editar(a);
    });
    $('#bitacora').on('click', '.btn-eliminar', function () {
        $('#registroEliminar').val($(this).attr('data-id'));
        modalEliminar.show();
    });

    $('#formRegistro').on('submit', function (e) { e.preventDefault(); guardarRegistro(); });

    $('#confirmarEliminar').on('click', function () {
        $.ajax({
            type: 'DELETE',
            url: URL_API + '/' + $('#registroEliminar').val(),
            dataType: 'json',
            success: function () {
                modalEliminar.hide();
                mostrarMensaje('Avance eliminado correctamente', 'success');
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

// ---------- Datos ----------
function consultarDatos() {
    $.ajax({
        type: 'GET',
        url: URL_API,
        dataType: 'json',
        success: function (datos) { avances = Array.isArray(datos) ? datos : []; pintar(); },
        error: function (xhr) {
            if (xhr.status === 404) { avances = []; pintar(); return; }
            mostrarError(xhr);
        }
    });
}

function porFecha(a, b) {
    return new Date(a.fecha) - new Date(b.fecha) || (a.idAvance - b.idAvance);
}
function avancesDe(idProyecto) {
    return avances.filter(a => Number(a.idProyecto) === idProyecto).sort(porFecha);
}
function ultimoPct(idProyecto) {
    const lista = avancesDe(idProyecto);
    return lista.length ? Number(lista[lista.length - 1].porcentaje) || 0 : 0;
}
function nombreProyecto(id) {
    return proyectos[id]?.nombre || 'Proyecto ' + id;
}
function nombreCorto(id) {
    const n = proyectos[id]?.nombre;
    if (!n) return 'Proyecto ' + id;
    // "Limpieza de Costas del Golfo Dulce" -> "Golfo Dulce" cuando hay un lugar después de "en/del/de"
    const m = n.match(/\b(?:en|del)\s+(.+)$/i);
    return m && m[1].length < n.length - 6 ? m[1] : n;
}

// ---------- Tubos ----------
function pintar() {
    $('#contador').text(avances.length);
    // Proyectos con avances + proyectos sin avances (si se pudieron leer)
    const ids = [...new Set([...avances.map(a => Number(a.idProyecto)), ...Object.keys(proyectos).map(Number)])]
        .filter(n => !isNaN(n)).sort((a, b) => a - b);

    const cont = $('#tubos').empty();
    if (!ids.length) {
        cont.append($('<p class="vacio-tubos">').text('Todavía no hay avances. Registrá el primero con “+ Registrar avance”.'));
        $('#panel').prop('hidden', true);
        return;
    }

    ids.forEach(function (id, i) {
        const pct = ultimoPct(id);
        const pausa = proyectos[id]?.estado === 'EN_PAUSA';
        const tubo = $('<button type="button" class="tubo">')
            .attr({ 'data-proyecto': id, 'data-pct': pct, 'aria-label': nombreProyecto(id) + ': ' + pct + '%' })
            .css('animation-delay', Math.min(i, 14) * 50 + 'ms');
        const agua = $('<div class="agua">').toggleClass('lleno', pct >= 100).toggleClass('pausa', pausa);
        const vidrio = $('<div class="vidrio-tubo" aria-hidden="true">').append(agua, '<div class="marcas"></div>');
        if (pct > 25 && !pausa) vidrio.append('<span class="burb" style="left:20px"></span><span class="burb b2"></span>');
        tubo.append($('<span class="pct">').text(pct + '%'), vidrio, $('<span class="tubo-nombre">').text(nombreCorto(id)));
        cont.append(tubo);
        // El agua sube después de pintar (animación)
        setTimeout(() => agua.css('height', Math.min(100, Math.max(0, pct)) + '%'), 60 + i * 50);
    });

    if (!ids.includes(seleccionado)) seleccionado = ids.find(id => avancesDe(id).length) ?? ids[0];
    aplicarFiltro();
    seleccionar(seleccionado);
}

function aplicarFiltro() {
    $('#tubos .tubo').each(function () {
        const pct = Number($(this).attr('data-pct'));
        const ver = filtro === 'todos' || (filtro === 'completo' ? pct >= 100 : pct < 100);
        $(this).toggleClass('oculto', !ver);
    });
}

// ---------- Panel del proyecto ----------
function seleccionar(id) {
    seleccionado = id;
    $('#tubos .tubo').removeClass('sel').attr('aria-pressed', 'false');
    $('#tubos .tubo[data-proyecto="' + id + '"]').addClass('sel').attr('aria-pressed', 'true');

    const p = proyectos[id];
    const lista = avancesDe(id);
    const pct = ultimoPct(id);
    $('#panel').prop('hidden', false);
    $('#proyEti').text(['Proyecto ' + id, p?.provincia, p?.tipo].filter(Boolean).join(' · '));
    $('#proyNombre').text(nombreProyecto(id));
    $('#proyPct').text(pct + '%').toggleClass('lleno', pct >= 100);
    $('#proyBarra').css('width', Math.min(100, pct) + '%');
    $('#proySub').html('');
    if (lista.length) {
        const ult = lista[lista.length - 1];
        $('#proySub').append(document.createTextNode('último avance · ' + fechaLarga(ult.fecha)), '<br>',
            document.createTextNode(lista.length + (lista.length === 1 ? ' avance registrado' : ' avances registrados')));
    } else {
        $('#proySub').text('Sin avances todavía');
    }
    $('#proyRitmo').text(ritmo(lista));
    $('#btnAvanceProyecto').prop('disabled', pct >= 100).text(pct >= 100 ? 'Proyecto completado' : '+ Avance a este proyecto');

    // Bitácora: del más reciente al más viejo
    const ul = $('#bitacora').empty();
    if (!lista.length) {
        ul.append($('<p class="sin-datos">').text('Este proyecto todavía no tiene avances.'));
        return;
    }
    for (let i = lista.length - 1; i >= 0; i--) {
        const a = lista[i];
        const antes = i > 0 ? Number(lista[i - 1].porcentaje) || 0 : 0;
        const ahora = Number(a.porcentaje) || 0;
        const li = $('<li>');
        li.append($('<div class="fila">')
            .append($('<span class="fecha">').text(fechaLarga(a.fecha)))
            .append($('<span class="salto">').toggleClass('baja', ahora < antes).text(antes + '% → ' + ahora + '%')));
        li.append($('<p class="desc">').text(a.descripcion || 'Sin descripción'));
        li.append($('<span class="quien">').text((usuarios[a.idUsuario] || 'Usuario ' + a.idUsuario) + ' · ID avance ' + a.idAvance));
        const extras = $('<div class="extras">');
        (a.fotografias || []).map(rutaFoto).filter(Boolean).forEach(function (u, j) {
            extras.append($('<a class="chipfoto" target="_blank" rel="noopener noreferrer">').attr('href', u).text('📷 Foto ' + (j + 1)));
        });
        extras.append($('<button type="button" class="accion-mini btn-editar">').attr('data-id', a._id).text('Editar'));
        extras.append($('<button type="button" class="accion-mini peligro btn-eliminar">').attr('data-id', a._id).text('Eliminar'));
        li.append(extras);
        ul.append(li);
    }
}

function ritmo(lista) {
    if (lista.length < 2) return lista.length ? 'Primer avance registrado.' : '';
    const pts = (Number(lista[lista.length - 1].porcentaje) || 0) - (Number(lista[0].porcentaje) || 0);
    const meses = Math.max(1, Math.round((new Date(lista[lista.length - 1].fecha) - new Date(lista[0].fecha)) / (30.44 * 864e5)));
    return 'Ritmo: ' + (pts >= 0 ? '+' : '') + pts + ' puntos en ' + meses + (meses === 1 ? ' mes.' : ' meses.');
}

// ---------- Fechas y fotos ----------
function fechaParaInput(valor) {
    if (!valor) return '';
    const f = new Date(valor);
    return isNaN(f) ? '' : f.toISOString().slice(0, 10);
}
function fechaLarga(valor) {
    const iso = fechaParaInput(valor);
    if (!iso) return 'Sin fecha';
    const [a, m, d] = iso.split('-');
    const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return d + ' ' + meses[Number(m) - 1] + ' ' + a;
}
function rutaFoto(u) {
    if (typeof u !== 'string' || !u.trim()) return null;
    u = u.trim();
    if (/^https?:\/\//i.test(u)) return u;
    if (/^\/?[\w\-./]+\.(jpe?g|png|webp|gif|avif)$/i.test(u) && !u.includes('..')) return '/' + u.replace(/^\/+/, '');
    return null;
}
function textoArreglo(t) {
    return t.split('\n').map(l => l.trim()).filter(Boolean);
}

// ---------- Formulario ----------
function llenarProyectos(actual) {
    const ids = [...new Set([...Object.keys(proyectos).map(Number), ...avances.map(a => Number(a.idProyecto))])]
        .filter(n => !isNaN(n)).sort((a, b) => a - b);
    const sel = $('#idProyecto').empty().append(new Option('Seleccione un proyecto', ''));
    ids.forEach(id => sel.append(new Option(id + ' · ' + nombreProyecto(id), id)));
    if (actual != null) sel.val(String(actual));
}

function abrirNuevo(idProyecto) {
    $('#formRegistro')[0].reset();
    $('#registroId').val('');
    $('#tituloModal').text('Registrar avance');
    llenarProyectos(idProyecto);
    $('#idAvance').val(avances.reduce((m, a) => Math.max(m, Number(a.idAvance) || 0), 0) + 1);
    $('#fecha').val(new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10));
    $('#idUsuario').val(obtenerSesion()?.usuario?.idUsuario || '');
    $('#porcentaje').val(idProyecto != null ? Math.min(100, ultimoPct(idProyecto)) : 0);
    actualizarAyuda();
    modalFormulario.show();
}

function editar(a) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(a._id);
    $('#tituloModal').text('Editar avance');
    llenarProyectos(a.idProyecto);
    $('#idAvance').val(a.idAvance);
    $('#idUsuario').val(a.idUsuario);
    $('#porcentaje').val(a.porcentaje);
    $('#fecha').val(fechaParaInput(a.fecha));
    $('#descripcion').val(a.descripcion || '');
    $('#fotografias').val((a.fotografias || []).join('\n'));
    actualizarAyuda();
    modalFormulario.show();
}

function actualizarAyuda() {
    const pct = Number($('#porcentaje').val());
    $('#porcentajeValor').text(pct + '%');
    const id = Number($('#idProyecto').val());
    if (!id || $('#registroId').val()) { $('#ayudaPct').text(''); return; }
    const actual = ultimoPct(id);
    $('#ayudaPct').text('Este proyecto va en ' + actual + '%' + (pct > actual ? ' · subirá ' + (pct - actual) + ' puntos' : ''));
}

function guardarRegistro() {
    const id = $('#registroId').val();
    const objeto = {
        idAvance: Number($('#idAvance').val()),
        idProyecto: Number($('#idProyecto').val()),
        idUsuario: Number($('#idUsuario').val()),
        porcentaje: Number($('#porcentaje').val()),
        fecha: $('#fecha').val(),
        descripcion: $('#descripcion').val().trim(),
        fotografias: textoArreglo($('#fotografias').val())
    };
    if (!objeto.idProyecto) { mostrarMensaje('Seleccioná un proyecto', 'danger'); return; }
    $.ajax({
        type: id ? 'PUT' : 'POST',
        url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto),
        contentType: 'application/json',
        dataType: 'json',
        success: function () {
            modalFormulario.hide();
            seleccionado = objeto.idProyecto;
            mostrarMensaje(id ? 'Avance actualizado correctamente' : 'Avance registrado correctamente', 'success');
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