// Reportes de campo: calendario de calor ("pulso de campo") + bitácora filtrable por colaborador, actividad y día
const URL_API = '/api/reportescampo';
// Semanas que caben en el ancho de la tarjeta (entre 20 y 53)
function semanasVisibles() {
    const ancho = $('.calor-scroll').width() || 900;
    return Math.max(20, Math.min(53, Math.floor((ancho - 30) / 27)));
}
const PALETA = ['#7fe3d6', '#f7d38a', '#c9b8f5', '#8ccaf7', '#a8e6a1', '#ff9f8a', '#f0a6ca', '#9be7ff'];
let reportes = [];
let periodo = 'todo';
let filtroColab = null, filtroAct = null, filtroDia = null;
let modalFormulario, modalEliminar;

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));
    consultarDatos();

    $('.filtro-vidrio').on('lg-change', e => { periodo = e.originalEvent.detail.value; pintar(); });
    $('#calor').on('click', '.dia[data-dia]', function () {
        const d = $(this).attr('data-dia');
        filtroDia = filtroDia === d ? null : d; pintar();
    });
    $('#colaboradores').on('click', '.colab', function () {
        const c = $(this).attr('data-colab'); filtroColab = filtroColab === c ? null : c; pintar();
    });
    $('#actividades').on('click', '.chip-sol', function () {
        const a = $(this).attr('data-act'); filtroAct = filtroAct === a ? null : a; pintar();
    });
    $('#quitarFiltros').on('click', () => { filtroColab = filtroAct = filtroDia = null; pintar(); });
    let redimension;
    window.addEventListener('resize', () => { clearTimeout(redimension); redimension = setTimeout(() => pintarCalor(reportes.filter(enPeriodo)), 200); });

    $('#btnNuevo').on('click', () => abrirFormulario(null));
    $('#paginas').on('click', '.btn-editar', function () { const r = buscar($(this).attr('data-id')); if (r) abrirFormulario(r); });
    $('#paginas').on('click', '.btn-eliminar', function () {
        const r = buscar($(this).attr('data-id')); if (!r) return;
        $('#registroEliminar').val(r._id); $('#nombreEliminar').text('el reporte ' + r.idReporteCampo); modalEliminar.show();
    });
    $('#formRegistro').on('submit', e => { e.preventDefault(); guardarRegistro(); });
    $('#confirmarEliminar').on('click', function () {
        $.ajax({
            type: 'DELETE', url: URL_API + '/' + $('#registroEliminar').val(), dataType: 'json',
            success: () => { modalEliminar.hide(); mostrarMensaje('Reporte eliminado correctamente', 'success'); consultarDatos(); },
            error: mostrarError
        });
    });
});

function consultarDatos() {
    $.ajax({
        type: 'GET', url: URL_API, dataType: 'json',
        success: d => { reportes = Array.isArray(d) ? d : []; pintar(); },
        error: xhr => { if (xhr.status === 404) { reportes = []; pintar(); } else mostrarError(xhr); }
    });
}
function buscar(id) { return reportes.find(r => String(r._id) === String(id)); }
function colorAct(nombre) {
    const tipos = [...new Set(reportes.map(r => normalizar(r.actividad)))].sort();
    return PALETA[Math.max(0, tipos.indexOf(normalizar(nombre))) % PALETA.length];
}
function iniciales(n) {
    const p = String(n || '?').trim().split(/\s+/);
    return ((p[0] || '')[0] || '') + ((p[1] || '')[0] || '');
}
function enPeriodo(r) {
    if (periodo === 'todo') return true;
    const d = diasHasta(r.fecha);
    return d !== null && -d <= Number(periodo) && d <= 0;
}

// ---------- Pintar ----------
function pintar() {
    const delPeriodo = reportes.filter(enPeriodo);
    pintarCalor(delPeriodo);

    // Colaboradores (ranking)
    const porColab = {};
    delPeriodo.forEach(r => { porColab[r.colaborador] = (porColab[r.colaborador] || 0) + 1; });
    const ranking = Object.entries(porColab).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
    if (filtroColab && !porColab[filtroColab]) filtroColab = null;
    const max = ranking.length ? ranking[0][1] : 1;
    $('#colaboradores').empty().append(ranking.map(([n, c]) =>
        $('<button type="button" class="colab">').attr({ 'data-colab': n, 'aria-pressed': String(n === filtroColab) })
            .append($('<span class="avatar">').text(iniciales(n)))
            .append($('<span class="colab-nombre">').text(n))
            .append($('<span class="colab-barra">').append($('<span>').css('width', c / max * 100 + '%')))
            .append($('<span class="colab-num">').text(c))));

    // Tipos de actividad
    const porAct = {};
    delPeriodo.forEach(r => { const k = normalizar(r.actividad); porAct[k] = porAct[k] || { nombre: r.actividad, n: 0 }; porAct[k].n++; });
    if (filtroAct && !porAct[filtroAct]) filtroAct = null;
    $('#actividades').empty().append(Object.entries(porAct).sort((a, b) => b[1].n - a[1].n).map(([k, v]) =>
        $('<button type="button" class="chip-sol">').attr({ 'data-act': k, 'aria-pressed': String(k === filtroAct) })
            .append($('<span class="punto-color">').css('--c', colorAct(v.nombre)))
            .append(document.createTextNode(v.nombre + ' · ' + v.n))));

    // Cifras
    contar('#numReportes', delPeriodo.length);
    contar('#numColab', ranking.length);
    contar('#numRacha', mejorRacha(delPeriodo));

    // Bitácora
    const lista = delPeriodo.filter(r => (!filtroColab || r.colaborador === filtroColab) &&
        (!filtroAct || normalizar(r.actividad) === filtroAct) && (!filtroDia || fechaParaInput(r.fecha) === filtroDia))
        .sort((a, b) => new Date(b.fecha) - new Date(a.fecha) || b.idReporteCampo - a.idReporteCampo);
    $('#quitarFiltros').prop('hidden', !(filtroColab || filtroAct || filtroDia));
    const cont = $('#paginas').empty();
    if (!lista.length) cont.append($('<p class="solido vacio-modulo">').text(reportes.length ? 'No hay reportes con esos filtros.' : 'Todavía no hay reportes. Creá el primero con “+ Nuevo reporte”.'));
    lista.forEach(function (r, i) {
        const p = $('<article class="pagina aparece">').css({ '--c': colorAct(r.actividad), animationDelay: Math.min(i, 10) * 40 + 'ms' });
        p.append($('<div class="pagina-fecha">')
            .append($('<span class="dia-num">').text(Number(fechaParaInput(r.fecha).slice(8, 10)) || '—'))
            .append($('<span class="mes-txt">').text(fechaParaInput(r.fecha) ? MESES_CORTOS[Number(fechaParaInput(r.fecha).slice(5, 7)) - 1] + ' ' + fechaParaInput(r.fecha).slice(0, 4) : '')));
        const c = $('<div class="pagina-cuerpo">');
        c.append($('<div class="pagina-tags">')
            .append($('<span class="tag-act">').text(r.actividad))
            .append($('<span class="tenue small">').text(r.provincia + ' · N.º ' + r.idReporteCampo)));
        c.append($('<p class="pagina-texto">').text(r.descripcion));
        c.append($('<div class="pagina-pie">')
            .append($('<span class="firma">').append($('<span class="avatar chico">').text(iniciales(r.colaborador))).append(document.createTextNode(r.colaborador)))
            .append($('<span class="d-flex gap-2">')
                .append($('<button type="button" class="accion-mini btn-editar">').attr('data-id', r._id).text('Editar'))
                .append($('<button type="button" class="accion-mini peligro btn-eliminar">').attr('data-id', r._id).text('Eliminar'))));
        p.append(c);
        cont.append(p);
    });
}

// Calendario de calor: columnas = semanas, filas = días (lunes a domingo)
function pintarCalor(lista) {
    const porDia = {};
    lista.forEach(r => { const d = fechaParaInput(r.fecha); if (d) porDia[d] = (porDia[d] || 0) + 1; });
    const ultimo = [hoyISO(), ...Object.keys(porDia)].sort().pop();
    const fin = new Date(ultimo + 'T00:00:00Z');
    const SEMANAS = semanasVisibles();
    $('#tituloPulso').text('Pulso de campo · últimas ' + SEMANAS + ' semanas');
    const finSemana = new Date(fin); finSemana.setUTCDate(fin.getUTCDate() + (6 - (fin.getUTCDay() + 6) % 7));
    const inicio = new Date(finSemana); inicio.setUTCDate(finSemana.getUTCDate() - SEMANAS * 7 + 1);
    const max = Math.max(1, ...Object.values(porDia));
    const cal = $('#calor').empty();
    const etiquetas = $('<div class="calor-dias" aria-hidden="true">').append(['L', '', 'M', '', 'V', '', 'D'].map(t => $('<span>').text(t)));
    cal.append(etiquetas);
    const hoy = hoyISO();
    let mesAnterior = -1;
    for (let s = 0; s < SEMANAS; s++) {
        const col = $('<div class="calor-semana" role="row">');
        const primero = new Date(inicio); primero.setUTCDate(inicio.getUTCDate() + s * 7);
        const mes = primero.getUTCMonth();
        col.append($('<span class="calor-mes" aria-hidden="true">').text(mes !== mesAnterior ? MESES_CORTOS[mes] : ''));
        mesAnterior = mes;
        for (let d = 0; d < 7; d++) {
            const f = new Date(primero); f.setUTCDate(primero.getUTCDate() + d);
            const iso = f.toISOString().slice(0, 10);
            const n = porDia[iso] || 0;
            const nivel = n ? Math.min(4, Math.ceil(n / max * 4)) : 0;
            const futuro = iso > hoy;
            const celda = $('<button type="button" class="dia" role="gridcell">').addClass('n' + nivel)
                .toggleClass('futuro', futuro).toggleClass('hoy', iso === hoy).toggleClass('sel', iso === filtroDia)
                .attr({ 'aria-label': fechaLarga(iso) + ': ' + n + (n === 1 ? ' reporte' : ' reportes'), title: fechaLarga(iso) + ' · ' + n + (n === 1 ? ' reporte' : ' reportes') })
                .css('animation-delay', (s * 12 + d * 4) + 'ms');
            if (n) celda.attr('data-dia', iso); else celda.prop('disabled', true);
            col.append(celda);
        }
        cal.append(col);
    }
}

function mejorRacha(lista) {
    const dias = [...new Set(lista.map(r => fechaParaInput(r.fecha)).filter(Boolean))].sort();
    let mejor = 0, actual = 0, prev = null;
    dias.forEach(d => {
        const t = Date.parse(d);
        actual = prev !== null && t - prev === 864e5 ? actual + 1 : 1;
        mejor = Math.max(mejor, actual); prev = t;
    });
    return mejor;
}

// ---------- Formulario ----------
function abrirFormulario(r) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(r ? r._id : '');
    $('#tituloModal').text(r ? 'Editar reporte de campo' : 'Nuevo reporte de campo');
    $('#listaActividades').empty().append([...new Set(reportes.map(x => x.actividad).filter(Boolean))].sort().map(a => $('<option>').attr('value', a)));
    $('#listaColab').empty().append([...new Set(reportes.map(x => x.colaborador).filter(Boolean))].sort().map(a => $('<option>').attr('value', a)));
    $('#idReporteCampo').val(r ? r.idReporteCampo : siguienteId(reportes, 'idReporteCampo'));
    $('#actividad').val(r?.actividad || '');
    $('#colaborador').val(r ? r.colaborador : (obtenerSesion()?.usuario?.nombre || ''));
    if (r && r.provincia && !$('#provincia option').filter((i, o) => o.value === r.provincia).length) $('#provincia').append(new Option(r.provincia, r.provincia));
    $('#provincia').val(r?.provincia || '');
    $('#fecha').val(r ? fechaParaInput(r.fecha) : hoyISO());
    $('#descripcion').val(r?.descripcion || '');
    modalFormulario.show();
}

function guardarRegistro() {
    const id = $('#registroId').val();
    const objeto = {
        idReporteCampo: Number($('#idReporteCampo').val()),
        actividad: $('#actividad').val().trim(),
        colaborador: $('#colaborador').val().trim(),
        provincia: $('#provincia').val(),
        fecha: $('#fecha').val(),
        descripcion: $('#descripcion').val().trim()
    };
    $.ajax({
        type: id ? 'PUT' : 'POST', url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto), contentType: 'application/json', dataType: 'json',
        success: () => { modalFormulario.hide(); mostrarMensaje(id ? 'Reporte actualizado correctamente' : 'Reporte creado correctamente', 'success'); consultarDatos(); },
        error: mostrarError
    });
}