// Donantes: "la marea" (recaudación acumulada) + mosaico donde cada bloque mide lo que aportó
const URL_API = '/api/donantes';
const SVGNS = 'http://www.w3.org/2000/svg';
const TIPOS = {
    PERSONA: { nombre: 'Persona', color: '#7fe3d6' },
    EMPRESA: { nombre: 'Empresa', color: '#f7d38a' },
    ORGANIZACION: { nombre: 'Organización', color: '#c9b8f5' }
};
// Solo para dibujar el mosaico y la marea en una misma escala (los montos se muestran en su moneda)
const TIPO_CAMBIO = 510;
let donantes = [], proyectos = {};
let filtro = 'todos', tipoSel = null, seleccionado = null;
let modalFormulario, modalEliminar;
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));
    $.when(cargarOpcional('/api/proyectos')).done(ps => { ps.forEach(p => { proyectos[p.idProyecto] = p; }); consultarDatos(); });

    $('.filtro-vidrio').on('lg-change', e => { filtro = e.originalEvent.detail.value; pintar(); });
    $('#tiposDon').on('click', '.chip-sol', function () { const t = $(this).attr('data-tipo'); tipoSel = tipoSel === t ? null : t; pintar(); });
    $('#mosaico').on('click', '.bloque', function () { seleccionar($(this).attr('data-id')); });
    let redimension;
    window.addEventListener('resize', () => { clearTimeout(redimension); redimension = setTimeout(pintarMosaico, 150); });

    $('#btnNuevo').on('click', () => abrirFormulario(null));
    $('#fichaEditar').on('click', () => { const d = buscar(seleccionado); if (d) abrirFormulario(d); });
    $('#fichaEliminar').on('click', function () {
        const d = buscar(seleccionado); if (!d) return;
        $('#registroEliminar').val(d._id); $('#nombreEliminar').text(d.nombre); modalEliminar.show();
    });
    $('#montosRapidos').on('click', '.chip-sol', function () { $('#montoDonacion').val($(this).attr('data-monto')); });
    $('#moneda').on('change', llenarMontosRapidos);
    $('#formRegistro').on('submit', e => { e.preventDefault(); guardarRegistro(); });
    $('#confirmarEliminar').on('click', function () {
        $.ajax({
            type: 'DELETE', url: URL_API + '/' + $('#registroEliminar').val(), dataType: 'json',
            success: () => { modalEliminar.hide(); seleccionado = null; mostrarMensaje('Donante eliminado correctamente', 'success'); consultarDatos(); },
            error: mostrarError
        });
    });
});

function consultarDatos() {
    $.ajax({
        type: 'GET', url: URL_API, dataType: 'json',
        success: d => { donantes = Array.isArray(d) ? d : []; pintar(); },
        error: xhr => { if (xhr.status === 404) { donantes = []; pintar(); } else mostrarError(xhr); }
    });
}
function buscar(id) { return donantes.find(d => String(d._id) === String(id)); }
function tipoDe(d) { return TIPOS[d.tipoDonante] || { nombre: d.tipoDonante || 'Otro', color: '#e8eef2' }; }
function enColones(d) { return (Number(d.montoDonacion) || 0) * (d.moneda === 'USD' ? TIPO_CAMBIO : 1); }
function dinero(n, moneda) {
    const m = moneda === 'USD' ? 'USD' : 'CRC';
    return new Intl.NumberFormat('es-CR', { style: 'currency', currency: m, maximumFractionDigits: m === 'USD' ? 2 : 0 }).format(n || 0);
}
function corto(n) {
    if (n >= 1e6) return '₡' + (n / 1e6).toLocaleString('es-CR', { maximumFractionDigits: 1 }) + ' M';
    if (n >= 1e3) return '₡' + Math.round(n / 1e3).toLocaleString('es-CR') + ' mil';
    return '₡' + Math.round(n);
}
function visibles() {
    return donantes.filter(d => (filtro === 'todos' || (filtro === 'activos' ? d.activo : !d.activo)) && (!tipoSel || d.tipoDonante === tipoSel));
}

// ---------- Pintar ----------
function pintar() {
    const lista = visibles();
    if (seleccionado && !lista.some(d => String(d._id) === seleccionado)) seleccionado = null;

    // Totales por moneda
    const porMoneda = {};
    lista.forEach(d => { const m = d.moneda === 'USD' ? 'USD' : 'CRC'; porMoneda[m] = (porMoneda[m] || 0) + (Number(d.montoDonacion) || 0); });
    const tot = $('#totales').empty();
    if (!Object.keys(porMoneda).length) tot.append($('<span class="monto-total">').text(dinero(0, 'CRC')));
    Object.entries(porMoneda).sort().forEach(([m, v], i) => {
        const s = $('<span class="monto-total">').toggleClass('secundario', i > 0).attr('data-valor', 0);
        tot.append(s);
        contarDinero(s, v, m);
    });
    contar('#numDonantes', lista.length);
    const enCrc = lista.map(enColones);
    $('#promedio').text(lista.length ? corto(enCrc.reduce((a, b) => a + b, 0) / lista.length) : '—');
    const mayor = lista.slice().sort((a, b) => enColones(b) - enColones(a))[0];
    $('#mayor').text(mayor ? dinero(mayor.montoDonacion, mayor.moneda) : '—');

    // Tipos
    const conteo = {};
    donantes.filter(d => filtro === 'todos' || (filtro === 'activos' ? d.activo : !d.activo))
        .forEach(d => { conteo[d.tipoDonante] = (conteo[d.tipoDonante] || 0) + 1; });
    if (tipoSel && !conteo[tipoSel]) tipoSel = null;
    $('#tiposDon').empty().append(Object.keys(conteo).sort().map(t =>
        $('<button type="button" class="chip-sol">').attr({ 'data-tipo': t, 'aria-pressed': String(t === tipoSel) })
            .append($('<span class="punto-color">').css('--c', (TIPOS[t] || {}).color || '#e8eef2'))
            .append(document.createTextNode(((TIPOS[t] || {}).nombre || t) + ' · ' + conteo[t]))));
    $('#notaCambio').text(lista.some(d => d.moneda === 'USD') ? 'Los aportes en dólares se dibujan a ₡' + TIPO_CAMBIO + ' por dólar solo para comparar tamaños.' : '');

    pintarMarea(lista);
    pintarMosaico();
    pintarFicha();
}

function contarDinero(el, valor, moneda) {
    if (quieto()) { el.text(dinero(valor, moneda)); return; }
    const t0 = performance.now();
    (function paso(t) {
        const k = Math.min(1, (t - t0) / 900);
        el.text(dinero(valor * (1 - Math.pow(1 - k, 3)), moneda));
        if (k < 1) requestAnimationFrame(paso);
    })(t0);
}

// La marea: área acumulada en el tiempo, con una ola en la cresta
function pintarMarea(lista) {
    const svg = document.getElementById('grafico');
    svg.replaceChildren();
    const ejes = $('#ejes').empty();
    const gotas = $('#gotas').empty();
    const puntos = lista.filter(d => fechaParaInput(d.fechaDonacion)).sort((a, b) => new Date(a.fechaDonacion) - new Date(b.fechaDonacion));
    if (!puntos.length) return;
    const t0 = Date.parse(fechaParaInput(puntos[0].fechaDonacion));
    const t1 = Math.max(Date.parse(hoyISO()), Date.parse(fechaParaInput(puntos[puntos.length - 1].fechaDonacion)));
    const total = puntos.reduce((s, d) => s + enColones(d), 0) || 1;
    const X = t => 20 + (t - t0) / Math.max(1, t1 - t0) * 960;
    const Y = v => 240 - v / total * 200;
    let acum = 0, d = 'M' + X(t0) + ',240';
    const marcas = [];
    puntos.forEach(p => {
        const t = Date.parse(fechaParaInput(p.fechaDonacion));
        d += ' L' + X(t).toFixed(1) + ',' + Y(acum).toFixed(1);     // escalón: se mantiene hasta el aporte
        acum += enColones(p);
        d += ' L' + X(t).toFixed(1) + ',' + Y(acum).toFixed(1);
        marcas.push({ x: X(t), y: Y(acum), p });
    });
    d += ' L' + X(t1) + ',' + Y(acum).toFixed(1);
    svg.insertAdjacentHTML('beforeend', '<defs><linearGradient id="gradMarea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fe3d6" stop-opacity=".55"/><stop offset="1" stop-color="#7fe3d6" stop-opacity="0"/></linearGradient></defs>');
    const area = document.createElementNS(SVGNS, 'path');
    area.setAttribute('d', d + ' L' + X(t1) + ',240 Z'); area.setAttribute('class', 'marea-area');
    const linea = document.createElementNS(SVGNS, 'path');
    linea.setAttribute('d', d); linea.setAttribute('class', 'marea-linea');
    svg.append(area, linea);
    if (!quieto()) {
        const largo = linea.getTotalLength();
        linea.style.strokeDasharray = largo; linea.style.strokeDashoffset = largo;
        linea.getBoundingClientRect();
        linea.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.2,.8,.3,1)';
        linea.style.strokeDashoffset = 0;
    }
    // Ejes: primera fecha, mitad y hoy (en HTML para que no se deforme el texto)
    [t0, (t0 + t1) / 2, t1].forEach((t, i) => {
        ejes.append($('<span>').css('left', (X(t) / 10) + '%').text(fechaLarga(new Date(t).toISOString())).toggleClass('fin', i === 2).toggleClass('ini', i === 0));
    });
    // Puntos de cada aporte (en HTML, para que sean redondos aunque el SVG se estire)
    marcas.forEach(m => {
        gotas.append($('<i class="gota">').css({ left: m.x / 10 + '%', top: m.y / 260 * 100 + '%', '--c': tipoDe(m.p).color })
            .attr('title', m.p.nombre + ' · ' + dinero(m.p.montoDonacion, m.p.moneda)));
    });
}

// Mosaico (treemap "squarify"): cada donante ocupa un área proporcional a su aporte
function pintarMosaico() {
    const cont = $('#mosaico').empty();
    const lista = visibles().filter(d => enColones(d) > 0).sort((a, b) => enColones(b) - enColones(a));
    if (!lista.length) { cont.append($('<p class="vacio-modulo">').text(donantes.length ? 'No hay donantes con ese filtro.' : 'Todavía no hay donantes. Registrá el primero.')); return; }
    const W = cont.width() || 600, H = Math.max(320, Math.min(520, W * .62));
    cont.css('height', H);
    const total = lista.reduce((s, d) => s + enColones(d), 0);
    const items = lista.map(d => ({ d, area: enColones(d) / total * W * H }));
    const rects = [];
    squarify(items, { x: 0, y: 0, w: W, h: H }, rects);
    rects.forEach(function (r, i) {
        const d = r.item.d, info = tipoDe(d);
        const b = $('<button type="button" class="bloque">')
            .attr({ 'data-id': d._id, 'aria-label': d.nombre + ', ' + info.nombre + ', ' + dinero(d.montoDonacion, d.moneda) + (d.activo ? '' : ', inactivo'),
                'aria-pressed': String(String(d._id) === seleccionado) })
            .toggleClass('inactivo', !d.activo).toggleClass('sel', String(d._id) === seleccionado)
            .css({ left: r.x, top: r.y, width: r.w, height: r.h, '--c': info.color, animationDelay: (quieto() ? 0 : i * 45) + 'ms' });
        const pequeno = r.w < 110 || r.h < 70;
        b.toggleClass('pequeno', pequeno);
        b.append($('<span class="bloque-nombre">').text(d.nombre));
        if (!pequeno) b.append($('<span class="bloque-monto">').text(dinero(d.montoDonacion, d.moneda)));
        b.append($('<span class="bloque-pct">').text(Math.round(enColones(d) / total * 100) + '%'));
        cont.append(b);
    });
}
function squarify(items, caja, salida) {
    if (!items.length) return;
    if (items.length === 1) { salida.push({ ...caja, item: items[0] }); return; }
    const lado = Math.min(caja.w, caja.h);
    let fila = [items[0]], resto = items.slice(1);
    const peor = f => { const s = f.reduce((a, b) => a + b.area, 0); const mx = Math.max(...f.map(x => x.area)), mn = Math.min(...f.map(x => x.area)); return Math.max(lado * lado * mx / (s * s), (s * s) / (lado * lado * mn)); };
    while (resto.length && peor(fila.concat(resto[0])) <= peor(fila)) { fila.push(resto.shift()); }
    const suma = fila.reduce((a, b) => a + b.area, 0);
    if (caja.w >= caja.h) {
        const ancho = suma / caja.h; let y = caja.y;
        fila.forEach(it => { const h = it.area / ancho; salida.push({ x: caja.x, y, w: ancho, h, item: it }); y += h; });
        squarify(resto, { x: caja.x + ancho, y: caja.y, w: caja.w - ancho, h: caja.h }, salida);
    } else {
        const alto = suma / caja.w; let x = caja.x;
        fila.forEach(it => { const w = it.area / alto; salida.push({ x, y: caja.y, w, h: alto, item: it }); x += w; });
        squarify(resto, { x: caja.x, y: caja.y + alto, w: caja.w, h: caja.h - alto }, salida);
    }
}

// ---------- Ficha ----------
function seleccionar(id) {
    seleccionado = String(id);
    $('#mosaico .bloque').each(function () {
        const on = $(this).attr('data-id') === seleccionado;
        $(this).toggleClass('sel', on).attr('aria-pressed', String(on));
    });
    pintarFicha();
    if (matchMedia('(max-width: 991.98px)').matches) document.getElementById('ficha').scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'nearest' });
}
function pintarFicha() {
    const d = buscar(seleccionado);
    $('#fichaVacia').prop('hidden', !!d);
    $('#fichaContenido').prop('hidden', !d);
    if (!d) return;
    const info = tipoDe(d);
    $('#fichaTipo').text(info.nombre).css('--c', info.color);
    $('#fichaEstado').text(d.activo ? 'Activo' : 'Inactivo').toggleClass('activo', !!d.activo);
    $('#fichaNombre').text(d.nombre);
    $('#fichaMonto').text(dinero(d.montoDonacion, d.moneda));
    $('#fichaFecha').text('Donó el ' + fechaLarga(d.fechaDonacion));
    $('#fichaProyecto').text(proyectos[d.idProyecto]?.nombre || 'Proyecto ' + d.idProyecto);
    $('#fichaCorreo').text(d.correo || '—').attr('href', d.correo ? 'mailto:' + d.correo : null);
    $('#fichaTel').text(d.telefono || '—').attr('href', d.telefono ? 'tel:' + String(d.telefono).replace(/[^\d+]/g, '') : null);
    const total = donantes.reduce((s, x) => s + enColones(x), 0) || 1;
    $('#fichaPeso').text((enColones(d) / total * 100).toLocaleString('es-CR', { maximumFractionDigits: 1 }) + '% de todo lo recaudado');
}

// ---------- Formulario ----------
function llenarMontosRapidos() {
    const montos = $('#moneda').val() === 'USD' ? [20, 50, 100, 500] : [10000, 25000, 50000, 100000];
    $('#montosRapidos').empty().append(montos.map(m => $('<button type="button" class="chip-sol">').attr('data-monto', m).text(dinero(m, $('#moneda').val()))));
}
function abrirFormulario(d) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(d ? d._id : '');
    $('#tituloModal').text(d ? 'Editar donante' : 'Nuevo donante');
    const ids = [...new Set([...Object.keys(proyectos).map(Number), ...donantes.map(x => Number(x.idProyecto))])].filter(n => !isNaN(n)).sort((a, b) => a - b);
    const sp = $('#idProyecto').empty().append(new Option('Seleccione un proyecto', ''));
    ids.forEach(id => sp.append(new Option(id + ' · ' + (proyectos[id]?.nombre || 'Proyecto ' + id), id)));
    if (d && d.tipoDonante && !$('#tipoDonante option').filter((i, o) => o.value === d.tipoDonante).length) $('#tipoDonante').append(new Option(d.tipoDonante, d.tipoDonante));
    $('#idDonante').val(d ? d.idDonante : siguienteId(donantes, 'idDonante'));
    $('#nombre').val(d?.nombre || '');
    $('#tipoDonante').val(d?.tipoDonante || 'PERSONA');
    $('#moneda').val(d?.moneda === 'USD' ? 'USD' : 'CRC');
    $('#montoDonacion').val(d ? d.montoDonacion : '');
    $('#fechaDonacion').val(d ? fechaParaInput(d.fechaDonacion) : hoyISO());
    sp.val(d ? String(d.idProyecto) : '');
    $('#activo').prop('checked', d ? !!d.activo : true);
    $('#correo').val(d?.correo || '');
    $('#telefono').val(d?.telefono || '');
    llenarMontosRapidos();
    modalFormulario.show();
}
function guardarRegistro() {
    const id = $('#registroId').val();
    const objeto = {
        idDonante: Number($('#idDonante').val()),
        nombre: $('#nombre').val().trim(),
        tipoDonante: $('#tipoDonante').val(),
        moneda: $('#moneda').val(),
        montoDonacion: Number($('#montoDonacion').val()),
        fechaDonacion: $('#fechaDonacion').val(),
        idProyecto: Number($('#idProyecto').val()),
        activo: $('#activo').is(':checked'),
        correo: $('#correo').val().trim(),
        telefono: $('#telefono').val().trim()
    };
    $.ajax({
        type: id ? 'PUT' : 'POST', url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto), contentType: 'application/json', dataType: 'json',
        success: r => { modalFormulario.hide(); if (r && r._id) seleccionado = String(r._id); mostrarMensaje(id ? 'Donante actualizado correctamente' : 'Donante registrado correctamente', 'success'); consultarDatos(); },
        error: mostrarError
    });
}