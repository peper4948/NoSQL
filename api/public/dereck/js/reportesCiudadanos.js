// Reportes ciudadanos: radar sobre el mapa de CR (provincias encendidas por cantidad) + consola de avisos
const URL_API = '/api/reportesciudadanos';
const SVGNS = 'http://www.w3.org/2000/svg';
const TIPOS = { 'contaminacion': '#ff9f8a', 'residuos': '#f7d38a', 'fauna marina': '#7fe3d6' };
const EXTRA = ['#c9b8f5', '#8ccaf7', '#a8e6a1', '#f0a6ca'];
let reportes = [];
let periodo = 'todo', tipoSel = null, provSel = null;
let modalFormulario, modalEliminar;
const puedeBorrar = () => { const r = obtenerSesion()?.usuario?.rol; return r === 'ADMIN' || r === 'COORDINADOR'; };

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));
    dibujarMapa(document.getElementById('mapa'), true);
    dibujarMapa(document.getElementById('mapaForm'), false);
    consultarDatos();

    $('.filtro-vidrio').on('lg-change', e => { periodo = e.originalEvent.detail.value; pintar(); });
    $('#tipos').on('click', '.chip-sol', function () { const t = $(this).attr('data-tipo'); tipoSel = tipoSel === t ? null : t; pintar(); });
    $('#mapa').on('click', '.prov', function () { const p = this.getAttribute('data-prov'); provSel = provSel === p ? null : p; pintar(); });
    $('#mapa').on('keydown', '.prov', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $(this).trigger('click'); } });
    $('#quitarProvincia').on('click', () => { provSel = null; pintar(); });

    // Formulario: escoger provincia en el mapa y tipo con botones
    $('#mapaForm').on('click', '.prov', function () { $('#provincia').val(this.getAttribute('data-prov')); marcarProvForm(); });
    $('#mapaForm').on('keydown', '.prov', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $(this).trigger('click'); } });
    $('#provincia').on('change', marcarProvForm);
    $('#tiposRapidos').on('click', '.chip-sol', function () { $('#tipo_reporte').val($(this).attr('data-valor')); marcarTipoForm(); });
    $('#tipo_reporte').on('input', marcarTipoForm);

    $('#btnNuevo').on('click', () => abrirFormulario(null));
    $('#feed').on('click', '.btn-editar', function () { const r = buscar($(this).attr('data-id')); if (r) abrirFormulario(r); });
    $('#feed').on('click', '.btn-eliminar', function () {
        const r = buscar($(this).attr('data-id')); if (!r) return;
        $('#registroEliminar').val(r._id); $('#nombreEliminar').text('el reporte de ' + r.ciudadano); modalEliminar.show();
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
function colorTipo(t) {
    const k = normalizar(t);
    if (TIPOS[k]) return TIPOS[k];
    let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return EXTRA[h % EXTRA.length];
}
function enPeriodo(r) {
    if (periodo === 'todo') return true;
    const d = diasHasta(r.fecha);
    return d !== null && d <= 0 && -d < Number(periodo);
}
function haceCuanto(v) {
    const d = diasHasta(v);
    if (d === null) return '';
    if (d === 0) return 'hoy';
    if (d === -1) return 'ayer';
    if (d < 0 && d > -31) return 'hace ' + -d + ' días';
    return fechaLarga(v);
}
function el(tag, attrs) { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; }

// ---------- Mapa ----------
function dibujarMapa(svg, conPulsos) {
    svg.setAttribute('viewBox', '-20 -20 ' + (MAPA_CR.w + 40) + ' ' + (MAPA_CR.h + 40));
    // anillos del radar (decoración)
    if (conPulsos) {
        const anillos = el('g', { class: 'anillos', 'aria-hidden': 'true' });
        [90, 180, 270, 360].forEach(r => anillos.append(el('circle', { cx: MAPA_CR.w / 2, cy: MAPA_CR.h / 2, r })));
        anillos.append(el('line', { x1: -20, x2: MAPA_CR.w + 20, y1: MAPA_CR.h / 2, y2: MAPA_CR.h / 2 }));
        anillos.append(el('line', { y1: -20, y2: MAPA_CR.h + 20, x1: MAPA_CR.w / 2, x2: MAPA_CR.w / 2 }));
        svg.append(anillos);
    }
    Object.entries(MAPA_CR.provincias).forEach(([nombre, datos]) => {
        const p = el('path', { d: datos.d, class: 'prov', 'data-prov': nombre, tabindex: 0, role: 'button', 'aria-label': nombre });
        const t = el('title', {}); t.textContent = nombre; p.append(t);
        svg.append(p);
    });
    if (conPulsos) svg.append(el('g', { class: 'pulsos' }));
}

function pintar() {
    const delPeriodo = reportes.filter(enPeriodo);
    const porTipo = {};
    delPeriodo.forEach(r => { const k = normalizar(r.tipo_reporte); porTipo[k] = porTipo[k] || { nombre: r.tipo_reporte, n: 0 }; porTipo[k].n++; });
    if (tipoSel && !porTipo[tipoSel]) tipoSel = null;
    $('#tipos').empty().append(Object.entries(porTipo).sort((a, b) => b[1].n - a[1].n).map(([k, v]) =>
        $('<button type="button" class="chip-sol">').attr({ 'data-tipo': k, 'aria-pressed': String(k === tipoSel) })
            .append($('<span class="punto-color">').css('--c', colorTipo(v.nombre)))
            .append(document.createTextNode(v.nombre + ' · ' + v.n))));

    const deTipo = delPeriodo.filter(r => !tipoSel || normalizar(r.tipo_reporte) === tipoSel);

    // Provincias encendidas por cantidad
    const porProv = {};
    deTipo.forEach(r => { const k = normalizar(r.provincia); porProv[k] = (porProv[k] || 0) + 1; });
    const max = Math.max(1, ...Object.values(porProv));
    const pulsos = document.querySelector('#mapa .pulsos');
    pulsos.replaceChildren();
    document.querySelectorAll('#mapa .prov').forEach(p => {
        const nombre = p.getAttribute('data-prov');
        const n = porProv[normalizar(nombre)] || 0;
        p.style.setProperty('--calor', (n / max).toFixed(2));
        p.classList.toggle('con-reportes', n > 0);
        p.classList.toggle('sel', provSel === nombre);
        p.setAttribute('aria-label', nombre + ': ' + n + (n === 1 ? ' reporte' : ' reportes'));
        p.setAttribute('aria-pressed', String(provSel === nombre));
        if (!n) return;
        const c = MAPA_CR.provincias[nombre];
        const g = el('g', { transform: 'translate(' + c.cx + ' ' + c.cy + ')', class: 'pulso-prov' });
        const r = 10 + Math.sqrt(n / max) * 22;
        g.append(el('circle', { r: r, class: 'onda-a' }), el('circle', { r: r, class: 'onda-b' }), el('circle', { r: 13, class: 'centro-pulso' }));
        const t = el('text', { y: 5, class: 'num-pulso' }); t.textContent = n; g.append(t);
        pulsos.append(g);
    });
    $('#quitarProvincia').prop('hidden', !provSel).text(provSel ? provSel + ' ✕' : '');

    // Consola
    const lista = deTipo.filter(r => !provSel || normalizar(r.provincia) === normalizar(provSel))
        .sort((a, b) => new Date(b.fecha) - new Date(a.fecha) || b.idReporteCiudadano - a.idReporteCiudadano);
    contar('#numReportes', lista.length);
    const feed = $('#feed').empty();
    if (!lista.length) feed.append($('<li class="vacio-modulo">').text(reportes.length ? 'Sin avisos con esos filtros.' : 'Todavía no hay reportes. ¿Viste algo? Tocá “+ Reportar algo”.'));
    const borrar = puedeBorrar();
    lista.forEach(function (r, i) {
        const nuevo = diasHasta(r.fecha) !== null && diasHasta(r.fecha) > -7;
        const li = $('<li class="aviso-ciud aparece">').css({ '--c': colorTipo(r.tipo_reporte), animationDelay: Math.min(i, 12) * 45 + 'ms' }).toggleClass('nuevo', nuevo);
        li.append($('<div class="aviso-cabeza">')
            .append($('<span class="tipo-aviso">').text(r.tipo_reporte))
            .append($('<span class="tenue small">').text(r.provincia + ' · ' + haceCuanto(r.fecha))));
        li.append($('<p class="aviso-texto">').text(r.descripcion));
        const pie = $('<div class="aviso-pie">').append($('<span class="tenue small">').text('Reportó ' + r.ciudadano + ' · N.º ' + r.idReporteCiudadano));
        if (borrar) pie.append($('<span class="d-flex gap-2">')
            .append($('<button type="button" class="accion-mini btn-editar">').attr('data-id', r._id).text('Editar'))
            .append($('<button type="button" class="accion-mini peligro btn-eliminar">').attr('data-id', r._id).text('Eliminar')));
        li.append(pie);
        feed.append(li);
    });
}

// ---------- Formulario ----------
function marcarProvForm() {
    const v = $('#provincia').val();
    document.querySelectorAll('#mapaForm .prov').forEach(p => {
        p.classList.toggle('sel', p.getAttribute('data-prov') === v);
        p.setAttribute('aria-pressed', String(p.getAttribute('data-prov') === v));
    });
}
function marcarTipoForm() {
    const v = normalizar($('#tipo_reporte').val());
    $('#tiposRapidos .chip-sol').each(function () { $(this).attr('aria-pressed', String(normalizar($(this).attr('data-valor')) === v)); });
}

function abrirFormulario(r) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(r ? r._id : '');
    $('#tituloModal').text(r ? 'Editar reporte' : 'Reportar algo en la costa');
    const tipos = [...new Map([['contaminacion', 'Contaminacion'], ['residuos', 'Residuos'], ['fauna marina', 'Fauna marina'],
        ...reportes.map(x => [normalizar(x.tipo_reporte), String(x.tipo_reporte).trim()])]).values()].filter(Boolean);
    $('#tiposRapidos').empty().append(tipos.map(t => $('<button type="button" class="chip-sol">').attr({ 'data-valor': t, 'aria-pressed': 'false' })
        .append($('<span class="punto-color">').css('--c', colorTipo(t))).append(document.createTextNode(t))));
    $('#idReporteCiudadano').val(r ? r.idReporteCiudadano : siguienteId(reportes, 'idReporteCiudadano'));
    $('#tipo_reporte').val(r?.tipo_reporte || '');
    if (r && r.provincia && !$('#provincia option').filter((i, o) => o.value === r.provincia).length) $('#provincia').append(new Option(r.provincia, r.provincia));
    $('#provincia').val(r?.provincia || '');
    $('#ciudadano').val(r ? r.ciudadano : (obtenerSesion()?.usuario?.nombre || ''));
    $('#fecha').val(r ? fechaParaInput(r.fecha) : hoyISO());
    $('#descripcion').val(r?.descripcion || '');
    marcarProvForm(); marcarTipoForm();
    modalFormulario.show();
}

function guardarRegistro() {
    const id = $('#registroId').val();
    const objeto = {
        idReporteCiudadano: Number($('#idReporteCiudadano').val()),
        tipo_reporte: $('#tipo_reporte').val().trim(),
        provincia: $('#provincia').val(),
        ciudadano: $('#ciudadano').val().trim(),
        fecha: $('#fecha').val(),
        descripcion: $('#descripcion').val().trim()
    };
    $.ajax({
        type: id ? 'PUT' : 'POST', url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto), contentType: 'application/json', dataType: 'json',
        success: () => { modalFormulario.hide(); mostrarMensaje(id ? 'Reporte actualizado correctamente' : '¡Gracias! Tu reporte fue enviado', 'success'); consultarDatos(); },
        error: mostrarError
    });
}