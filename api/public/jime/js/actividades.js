// Actividades: "carta de mareas" — cada actividad es una boya que flota sobre una ola animada en su fecha
const URL_API = '/api/actividades';
const SVGNS = 'http://www.w3.org/2000/svg';
const ESTADOS = { PROGRAMADA: 'Programada', FINALIZADA: 'Finalizada', CANCELADA: 'Cancelada' };
const ANCHO_MES = 190;        // px por mes en la carta
const ALTO = 330;             // alto del SVG
const NIVEL = 205;            // nivel medio del agua
let actividades = [], inscripciones = [];
let zonas = {}, proyectos = {};
let filtro = 'todas';
let seleccionada = null;
let escala = null;            // { inicio (ms), ancho }
let boyas = [];               // [{ g, x, fase, hundida }]
let ola = null;
let animando = false;
let modalFormulario, modalEliminar;
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));

    $.when(cargarOpcional('/api/zonasconservacion'), cargarOpcional('/api/proyectos'), cargarOpcional('/api/inscripciones'))
        .done(function (zs, ps, ins) {
            zs.forEach(z => { zonas[z.idZona] = z; });
            ps.forEach(p => { proyectos[p.idProyecto] = p; });
            inscripciones = ins;
            consultarDatos();
        });

    $('.filtro-vidrio').on('lg-change', function (e) { filtro = e.originalEvent.detail.value; pintarCarta(); });

    $('#carta').on('click', '.boya', function () { seleccionar(this.getAttribute('data-id'), true); });
    $('#carta').on('keydown', '.boya', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); seleccionar(this.getAttribute('data-id'), true); }
    });
    $('#irHoy').on('click', () => centrarEn(Date.parse(hoyISO()), true));
    $('#proximaVer').on('click', function () { seleccionar($(this).attr('data-id'), true); });

    // Arrastrar la carta con el mouse (en touch ya se desliza sola)
    const sc = document.getElementById('cartaScroll');
    let arrastre = null;
    sc.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'mouse' || e.target.closest('.boya')) return;
        arrastre = { x: e.clientX, s: sc.scrollLeft }; sc.classList.add('arrastrando');
    });
    window.addEventListener('pointermove', e => { if (arrastre) sc.scrollLeft = arrastre.s - (e.clientX - arrastre.x); });
    window.addEventListener('pointerup', () => { arrastre = null; sc.classList.remove('arrastrando'); });
    sc.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight') sc.scrollLeft += 120;
        if (e.key === 'ArrowLeft') sc.scrollLeft -= 120;
    });

    $('#btnNuevo').on('click', () => abrirFormulario(null));
    $('#fichaEditar').on('click', () => { const a = buscar(seleccionada); if (a) abrirFormulario(a); });
    $('#fichaEliminar').on('click', function () {
        const a = buscar(seleccionada); if (!a) return;
        $('#registroEliminar').val(a._id); $('#nombreEliminar').text(a.nombre); modalEliminar.show();
    });
    $('#formRegistro').on('submit', e => { e.preventDefault(); guardarRegistro(); });
    $('#confirmarEliminar').on('click', function () {
        $.ajax({
            type: 'DELETE', url: URL_API + '/' + $('#registroEliminar').val(), dataType: 'json',
            success: function () {
                modalEliminar.hide(); seleccionada = null;
                mostrarMensaje('Actividad eliminada correctamente', 'success'); consultarDatos();
            },
            error: mostrarError
        });
    });
});

function consultarDatos() {
    $.ajax({
        type: 'GET', url: URL_API, dataType: 'json',
        success: d => { actividades = Array.isArray(d) ? d : []; pintarTodo(); },
        error: xhr => { if (xhr.status === 404) { actividades = []; pintarTodo(); } else mostrarError(xhr); }
    });
}
function buscar(id) { return actividades.find(a => String(a._id) === String(id)); }
function inscritos(a) {
    return inscripciones.filter(i => Number(i.idActividad) === Number(a.idActividad) && i.estado !== 'CANCELADA').length;
}

function pintarTodo() {
    pintarProxima();
    pintarCarta(true);
}

// ---------- Próxima salida ----------
function pintarProxima() {
    const programadas = actividades.filter(a => a.estado === 'PROGRAMADA');
    const prox = programadas.filter(a => diasHasta(a.fecha) >= 0).sort((a, b) => new Date(a.fecha) - new Date(b.fecha))[0];
    const atrasadas = programadas.filter(a => diasHasta(a.fecha) < 0);
    $('#proxima').toggleClass('atrasada', !prox && atrasadas.length > 0);
    if (!prox) {
        $('#proximaUnidad').text('');
        if (atrasadas.length) {
            // Programadas cuya fecha ya pasó: se avisa para cerrarlas
            const ult = atrasadas.sort((a, b) => new Date(b.fecha) - new Date(a.fecha))[0];
            contar('#proximaDias', atrasadas.length);
            $('#proximaUnidad').text(atrasadas.length === 1 ? 'pendiente' : 'pendientes');
            $('#proximaNombre').text('No hay salidas futuras');
            $('#proximaSub').text(atrasadas.length + (atrasadas.length === 1 ? ' actividad sigue' : ' actividades siguen') +
                ' como programada aunque ya pasó su fecha. Abrila y marcala como finalizada o cancelada.');
            $('#proximaVer').prop('hidden', false).attr('data-id', ult._id).text('Ver la más reciente');
        } else {
            $('#proximaDias').text('—');
            $('#proximaNombre').text('Sin actividades programadas');
            $('#proximaSub').text('Creá una con “+ Nueva actividad”.');
            $('#proximaVer').prop('hidden', true);
        }
        return;
    }
    const d = diasHasta(prox.fecha);
    if (d === 0) { $('#proximaDias').text('Hoy'); $('#proximaUnidad').text(''); }
    else { contar('#proximaDias', d); $('#proximaUnidad').text(d === 1 ? 'día' : 'días'); }
    $('#proximaNombre').text(prox.nombre);
    const n = inscritos(prox);
    $('#proximaSub').text(fechaLarga(prox.fecha) + ' · ' + (zonas[prox.idZona]?.nombre || 'Zona ' + prox.idZona) +
        ' · ' + n + ' de ' + prox.cupoMaximo + ' cupos');
    $('#proximaVer').prop('hidden', false).attr('data-id', prox._id).text('Ver en la carta');
}

// ---------- Carta de mareas ----------
function mesInicio(ms) { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }
function sumarMeses(ms, n) { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1); }
function xDe(ms) {
    // Posición proporcional dentro de cada mes (los meses tienen el mismo ancho)
    const m0 = new Date(escala.inicio);
    const d = new Date(ms);
    const meses = (d.getUTCFullYear() - m0.getUTCFullYear()) * 12 + (d.getUTCMonth() - m0.getUTCMonth());
    const diasMes = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    return (meses + (d.getUTCDate() - 1) / diasMes) * ANCHO_MES;
}
function alturaOla(x, t) {
    return NIVEL + Math.sin(x / 95 + t * 1.1) * 9 + Math.sin(x / 41 - t * 1.7) * 4;
}

function pintarCarta(centrar) {
    const svg = document.getElementById('carta');
    svg.replaceChildren();
    boyas = [];
    const hoy = Date.parse(hoyISO());
    const fechas = actividades.map(a => Date.parse(fechaParaInput(a.fecha))).filter(n => !isNaN(n)).concat(hoy);
    const inicio = sumarMeses(mesInicio(Math.min(...fechas)), -1);
    const fin = sumarMeses(mesInicio(Math.max(...fechas)), 2);
    const nMeses = Math.round((fin - inicio) / (30.44 * 864e5));
    escala = { inicio, ancho: nMeses * ANCHO_MES };
    svg.setAttribute('viewBox', '0 0 ' + escala.ancho + ' ' + ALTO);
    svg.setAttribute('width', escala.ancho);
    svg.setAttribute('height', ALTO);

    // Degradado del agua
    svg.insertAdjacentHTML('beforeend',
        '<defs><linearGradient id="gradAgua" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#2bb3b0" stop-opacity=".55"/><stop offset="1" stop-color="#05222c" stop-opacity="0"/></linearGradient></defs>');

    // Meses
    const meses = el('g', { class: 'meses-carta' });
    for (let i = 0; i < nMeses; i++) {
        const ms = sumarMeses(inicio, i), d = new Date(ms);
        meses.append(el('line', { x1: i * ANCHO_MES, x2: i * ANCHO_MES, y1: 30, y2: ALTO - 28, class: 'linea-mes' }));
        const t = el('text', { x: i * ANCHO_MES + 10, y: ALTO - 10, class: 'texto-mes' });
        t.textContent = MESES_CORTOS[d.getUTCMonth()] + (d.getUTCMonth() === 0 || i === 0 ? ' ' + d.getUTCFullYear() : '');
        meses.append(t);
    }
    svg.append(meses);

    // Hoy
    const xh = xDe(hoy);
    const gh = el('g', { class: 'hoy' });
    gh.append(el('line', { x1: xh, x2: xh, y1: 20, y2: ALTO - 28 }));
    const th = el('text', { x: xh + 6, y: 30 }); th.textContent = 'HOY'; gh.append(th);
    svg.append(gh);

    // Ola (dos capas)
    ola = { fondo: el('path', { class: 'ola-fondo', fill: 'url(#gradAgua)' }), linea: el('path', { class: 'ola-linea' }) };
    svg.append(ola.fondo, ola.linea);

    // Boyas (las de la misma fecha se escalonan en altura de la etiqueta)
    const visibles = actividades.filter(a => filtro === 'todas' || a.estado === filtro)
        .sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
    const capaBoyas = el('g', { class: 'capa-boyas' });
    let ultimaX = -999, nivelEtiqueta = 0;
    visibles.forEach(function (a, i) {
        const ms = Date.parse(fechaParaInput(a.fecha)); if (isNaN(ms)) return;
        const x = xDe(ms);
        nivelEtiqueta = x - ultimaX < 170 ? (nivelEtiqueta + 1) % 4 : 0;
        ultimaX = x;
        const estado = ESTADOS[a.estado] ? a.estado : 'PROGRAMADA';
        const atrasada = estado === 'PROGRAMADA' && diasHasta(a.fecha) < 0;
        const g = el('g', {
            class: 'boya ' + estado + (atrasada ? ' atrasada' : '') + (String(a._id) === seleccionada ? ' sel' : ''),
            'data-id': a._id, tabindex: 0, role: 'button',
            'aria-label': a.nombre + ', ' + fechaLarga(a.fecha) + ', ' + (ESTADOS[a.estado] || a.estado)
        });
        const alto = 42 + nivelEtiqueta * 33;
        // El cuerpo se mece; la etiqueta queda derecha para que se lea
        const cuerpo = el('g', { class: 'cuerpo-boya' });
        cuerpo.append(el('line', { x1: 0, x2: 0, y1: -12, y2: -alto, class: 'mastil' }));
        cuerpo.append(el('circle', { cx: 0, cy: -alto, r: 3.5, class: 'tope' }));
        if (estado === 'PROGRAMADA') cuerpo.append(el('circle', { cx: 0, cy: 0, r: 13, class: 'pulso' }));
        cuerpo.append(el('ellipse', { cx: 0, cy: 0, rx: 13, ry: 11, class: 'cuerpo' }));
        cuerpo.append(el('rect', { x: -13, y: -2, width: 26, height: 4, class: 'franja' }));
        g.append(cuerpo);
        const etiqueta = el('text', { x: 8, y: -alto + 4, class: 'etiqueta-boya' });
        etiqueta.textContent = a.nombre.length > 26 ? a.nombre.slice(0, 25) + '…' : a.nombre;
        g.append(etiqueta);
        capaBoyas.append(g);
        boyas.push({ g, cuerpo, x, fase: i * 0.9, hundida: estado === 'CANCELADA' });
    });
    svg.append(capaBoyas);

    dibujarOla(0);
    if (!animando && !quieto()) { animando = true; requestAnimationFrame(animar); }
    if (centrar) {
        const prog = visibles.filter(a => a.estado === 'PROGRAMADA');
        const prox = prog.find(a => diasHasta(a.fecha) >= 0) || prog[prog.length - 1];
        const destino = prox ? Date.parse(fechaParaInput(prox.fecha)) : hoy;
        requestAnimationFrame(() => centrarEn(destino, false));
    }
    pintarFicha();
}

function dibujarOla(t) {
    if (!ola) return;
    let d = '';
    for (let x = 0; x <= escala.ancho; x += 12) d += (x ? 'L' : 'M') + x + ',' + alturaOla(x, t).toFixed(1);
    ola.linea.setAttribute('d', d);
    ola.fondo.setAttribute('d', d + 'L' + escala.ancho + ',' + (ALTO - 28) + 'L0,' + (ALTO - 28) + 'Z');
    boyas.forEach(function (b) {
        const y = alturaOla(b.x, t) + (b.hundida ? 26 : 0);
        const inclin = Math.cos(b.x / 95 + t * 1.1) * 6 + Math.sin(t * 1.3 + b.fase) * 3;
        b.g.setAttribute('transform', 'translate(' + b.x.toFixed(1) + ' ' + y.toFixed(1) + ')');
        b.cuerpo.setAttribute('transform', 'rotate(' + inclin.toFixed(1) + ')');
    });
}
function animar(ms) {
    if (quieto() || document.hidden) { animando = false; dibujarOla(0); return; }
    dibujarOla(ms / 1000);
    requestAnimationFrame(animar);
}
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !animando && !quieto()) { animando = true; requestAnimationFrame(animar); }
});

function centrarEn(ms, suave) {
    const sc = document.getElementById('cartaScroll');
    sc.scrollTo({ left: Math.max(0, xDe(ms) - sc.clientWidth / 2), behavior: suave && !quieto() ? 'smooth' : 'auto' });
}

function el(tag, attrs) {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
}

// ---------- Ficha ----------
function seleccionar(id, desplazar) {
    seleccionada = String(id);
    $('#carta .boya').each(function () { this.classList.toggle('sel', this.getAttribute('data-id') === seleccionada); });
    const a = buscar(seleccionada);
    if (a) centrarEn(Date.parse(fechaParaInput(a.fecha)), true);
    pintarFicha();
    if (desplazar && a) document.getElementById('ficha').scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'nearest' });
}

function pintarFicha() {
    const a = buscar(seleccionada);
    $('#ficha').prop('hidden', !a);
    if (!a) return;
    $('#fichaEstado').text(ESTADOS[a.estado] || a.estado || 'Sin estado').attr('data-estado', a.estado);
    $('#fichaEti').text('Actividad ' + a.idActividad + ' · ' + (a.tipo || ''));
    $('#fichaNombre').text(a.nombre);
    $('#fichaDesc').text(a.descripcion || '');
    const d = diasHasta(a.fecha);
    $('#fichaFecha').text(fechaLarga(a.fecha) + (d > 0 ? ' · en ' + d + (d === 1 ? ' día' : ' días') : d === 0 ? ' · hoy'
        : (a.estado === 'PROGRAMADA' ? ' · ya pasó: falta cerrarla' : '')));
    $('#fichaZona').text(zonas[a.idZona]?.nombre || 'Zona ' + a.idZona);
    $('#fichaProyecto').text(proyectos[a.idProyecto]?.nombre || 'Proyecto ' + a.idProyecto);
    $('#fichaResp').text('Usuario ' + a.idResponsable);
    const n = inscritos(a), max = Number(a.cupoMaximo) || 0;
    contar('#cupoInscritos', n);
    $('#cupoMax').text(' / ' + max);
    $('#cupoBarra').css('width', (max ? Math.min(100, n / max * 100) : 0) + '%').toggleClass('lleno', n >= max && max > 0);
    $('#cupoTexto').text(max ? (n >= max ? 'Cupo lleno' : (max - n) + ' espacios libres') : '');
    $('#fichaInscripciones').attr('href', 'inscripciones.html?actividad=' + a.idActividad);
}

// ---------- Formulario ----------
function llenarSelects(idZona, idProyecto) {
    const ids = (obj, campo) => [...new Set([...Object.keys(obj).map(Number), ...actividades.map(a => Number(a[campo]))])]
        .filter(n => !isNaN(n)).sort((a, b) => a - b);
    const sz = $('#idZona').empty().append(new Option('Seleccione una zona', ''));
    ids(zonas, 'idZona').forEach(id => sz.append(new Option(id + ' · ' + (zonas[id]?.nombre || 'Zona ' + id), id)));
    const sp = $('#idProyecto').empty().append(new Option('Seleccione un proyecto', ''));
    ids(proyectos, 'idProyecto').forEach(id => sp.append(new Option(id + ' · ' + (proyectos[id]?.nombre || 'Proyecto ' + id), id)));
    if (idZona != null) sz.val(String(idZona));
    if (idProyecto != null) sp.val(String(idProyecto));
    const tipos = [...new Set(actividades.map(a => a.tipo).filter(Boolean))].sort();
    $('#tiposAct').empty().append(tipos.map(t => $('<option>').attr('value', t)));
}

function abrirFormulario(a) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(a ? a._id : '');
    $('#tituloModal').text(a ? 'Editar actividad' : 'Nueva actividad');
    llenarSelects(a?.idZona, a?.idProyecto);
    $('#idActividad').val(a ? a.idActividad : siguienteId(actividades, 'idActividad'));
    $('#nombre').val(a?.nombre || '');
    $('#tipo').val(a?.tipo || '');
    $('#fecha').val(a ? fechaParaInput(a.fecha) : hoyISO());
    $('#estado').val(a?.estado || 'PROGRAMADA');
    $('#cupoMaximo').val(a?.cupoMaximo || 20);
    $('#idResponsable').val(a ? a.idResponsable : (obtenerSesion()?.usuario?.idUsuario || ''));
    $('#descripcion').val(a?.descripcion || '');
    modalFormulario.show();
}

function guardarRegistro() {
    const id = $('#registroId').val();
    const objeto = {
        idActividad: Number($('#idActividad').val()),
        nombre: $('#nombre').val().trim(),
        tipo: $('#tipo').val().trim(),
        fecha: $('#fecha').val(),
        estado: $('#estado').val(),
        idZona: Number($('#idZona').val()),
        idProyecto: Number($('#idProyecto').val()),
        cupoMaximo: Number($('#cupoMaximo').val()),
        idResponsable: Number($('#idResponsable').val()),
        descripcion: $('#descripcion').val().trim()
    };
    $.ajax({
        type: id ? 'PUT' : 'POST', url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto), contentType: 'application/json', dataType: 'json',
        success: function (r) {
            modalFormulario.hide();
            if (r && r._id) seleccionada = String(r._id);
            mostrarMensaje(id ? 'Actividad actualizada correctamente' : 'Actividad creada correctamente', 'success');
            consultarDatos();
        },
        error: mostrarError
    });
}