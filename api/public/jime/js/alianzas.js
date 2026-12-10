// Alianzas: constelación — MarViva al centro, los proyectos en un anillo y cada aliado como estrella unida a su proyecto
const URL_API = '/api/alianzas';
const SVGNS = 'http://www.w3.org/2000/svg';
const TIPOS = {
    ONG: { nombre: 'ONG', color: '#7fe3d6' },
    EMPRESA: { nombre: 'Empresa', color: '#f7d38a' },
    UNIVERSIDAD: { nombre: 'Universidad', color: '#c9b8f5' },
    INSTITUCION: { nombre: 'Institución', color: '#8ccaf7' },
    ASOCIACION: { nombre: 'Asociación', color: '#a8e6a1' }
};
const CX = 500, CY = 320, R_PROY = 150, R_ALI = 265;
let alianzas = [], proyectos = {};
let filtro = 'todas', tipoSel = null, seleccionada = null;
let nodos = [];               // para animar: { g, x, y, fase, lineas: [{el, otro}] }
let animando = false;
let modalFormulario, modalEliminar;
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

$(function () {
    modalFormulario = new bootstrap.Modal(document.getElementById('modalFormulario'));
    modalEliminar = new bootstrap.Modal(document.getElementById('modalEliminar'));
    $.when(cargarOpcional('/api/proyectos')).done(function (ps) {
        ps.forEach(p => { proyectos[p.idProyecto] = p; });
        consultarDatos();
    });

    $('.filtro-vidrio').on('lg-change', e => { filtro = e.originalEvent.detail.value; pintar(); });
    $('#tiposOrg').on('click', '.chip-sol', function () {
        const t = $(this).attr('data-tipo'); tipoSel = tipoSel === t ? null : t; pintar();
    });
    const svg = $('#constelacion');
    svg.on('click', '.estrella', function () { seleccionar(this.getAttribute('data-id')); });
    svg.on('keydown', '.estrella', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); seleccionar(this.getAttribute('data-id')); }
    });
    svg.on('mouseenter focusin', '.estrella, .nodo-proy', function () { resaltar(this.getAttribute('data-proy')); });
    svg.on('mouseleave focusout', '.estrella, .nodo-proy', function () { resaltar(null); });

    $('#btnNuevo').on('click', () => abrirFormulario(null));
    $('#fichaEditar').on('click', () => { const a = buscar(seleccionada); if (a) abrirFormulario(a); });
    $('#fichaEliminar').on('click', function () {
        const a = buscar(seleccionada); if (!a) return;
        $('#registroEliminar').val(a._id); $('#nombreEliminar').text(a.nombreOrganizacion); modalEliminar.show();
    });
    $('#formRegistro').on('submit', e => { e.preventDefault(); guardarRegistro(); });
    $('#confirmarEliminar').on('click', function () {
        $.ajax({
            type: 'DELETE', url: URL_API + '/' + $('#registroEliminar').val(), dataType: 'json',
            success: function () {
                modalEliminar.hide(); seleccionada = null;
                mostrarMensaje('Alianza eliminada correctamente', 'success'); consultarDatos();
            },
            error: mostrarError
        });
    });
});

function consultarDatos() {
    $.ajax({
        type: 'GET', url: URL_API, dataType: 'json',
        success: d => { alianzas = Array.isArray(d) ? d : []; pintar(); },
        error: xhr => { if (xhr.status === 404) { alianzas = []; pintar(); } else mostrarError(xhr); }
    });
}
function buscar(id) { return alianzas.find(a => String(a._id) === String(id)); }
function tipoDe(a) { return TIPOS[a.tipoOrganizacion] || { nombre: a.tipoOrganizacion || 'Otro', color: '#e8eef2' }; }
function mesesDesde(v) {
    const s = fechaParaInput(v); if (!s) return 0;
    const ini = new Date(s), hoy = new Date(hoyISO());
    return Math.max(0, (hoy.getUTCFullYear() - ini.getUTCFullYear()) * 12 + hoy.getUTCMonth() - ini.getUTCMonth());
}
function nombreProyecto(id) { return proyectos[id]?.nombre || 'Proyecto ' + id; }
function el(tag, attrs) {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
}

// ---------- Pintar ----------
function pintar() {
    const visibles = alianzas.filter(a => (filtro === 'todas' || a.estado === filtro) && (!tipoSel || a.tipoOrganizacion === tipoSel));
    if (seleccionada && !visibles.some(a => String(a._id) === seleccionada)) seleccionada = null;

    contar('#numAlianzas', alianzas.length);
    contar('#numActivas', alianzas.filter(a => a.estado === 'ACTIVA').length);
    contar('#numProyectos', new Set(alianzas.map(a => Number(a.idProyecto))).size);

    // Chips por tipo de organización
    const conteo = {};
    alianzas.forEach(a => { conteo[a.tipoOrganizacion] = (conteo[a.tipoOrganizacion] || 0) + 1; });
    const chips = $('#tiposOrg').empty();
    Object.keys(conteo).sort().forEach(t => {
        const info = TIPOS[t] || { nombre: t, color: '#e8eef2' };
        chips.append($('<button type="button" class="chip-sol">').attr({ 'data-tipo': t, 'aria-pressed': String(t === tipoSel) })
            .append($('<span class="punto-color">').css('--c', info.color))
            .append(document.createTextNode(info.nombre + ' · ' + conteo[t])));
    });

    dibujar(visibles);
    pintarFicha();
}

function dibujar(lista) {
    const svg = document.getElementById('constelacion');
    svg.replaceChildren();
    nodos = [];
    svg.insertAdjacentHTML('beforeend',
        '<defs><radialGradient id="brillo"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="#7fe3d6" stop-opacity=".45"/><stop offset="1" stop-color="#7fe3d6" stop-opacity="0"/></radialGradient>' +
        '<filter id="resplandor"><feGaussianBlur stdDeviation="3"/></filter></defs>');

    // Estrellas de fondo (fijas, sembradas para que no salten al repintar)
    const fondo = el('g', { class: 'estrellas-fondo' });
    let semilla = 7;
    const azar = () => (semilla = (semilla * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 120; i++) {
        const c = el('circle', { cx: (azar() * 1340 - 170).toFixed(1), cy: (azar() * 640).toFixed(1), r: (azar() * 1.3 + .3).toFixed(2), class: 'astro' });
        c.style.animationDelay = (azar() * 4).toFixed(2) + 's';
        fondo.append(c);
    }
    svg.append(fondo);

    const capaLineas = el('g', { class: 'lineas' });
    const capaNodos = el('g', {});
    svg.append(capaLineas, capaNodos);

    // Centro: MarViva
    const centro = { x: CX, y: CY, fase: 0, g: el('g', { class: 'nodo-centro' }), lineas: [] };
    centro.g.append(el('circle', { r: 58, fill: 'url(#brillo)', class: 'halo' }));
    centro.g.append(el('circle', { r: 20, class: 'nucleo-centro' }));
    const tc = el('text', { y: 44, class: 'texto-centro' }); tc.textContent = 'MarViva'; centro.g.append(tc);
    capaNodos.append(centro.g);
    nodos.push(centro);

    if (!lista.length) {
        const t = el('text', { x: CX, y: CY + 110, class: 'texto-vacio' });
        t.textContent = alianzas.length ? 'No hay alianzas con ese filtro' : 'Todavía no hay alianzas';
        capaNodos.append(t);
        moverTodo(0);
        return;
    }

    // Proyectos con alianzas visibles, repartidos en el anillo
    const idsProy = [...new Set(lista.map(a => Number(a.idProyecto)))].sort((a, b) => a - b);
    const nodoProy = {};
    idsProy.forEach(function (id, i) {
        const ang = -Math.PI / 2 + i / idsProy.length * Math.PI * 2;
        const n = { x: CX + Math.cos(ang) * R_PROY * 1.35, y: CY + Math.sin(ang) * R_PROY * .95, ang, fase: i * 1.7, lineas: [] };
        n.g = el('g', { class: 'nodo-proy', 'data-proy': id, tabindex: 0, 'aria-label': nombreProyecto(id) });
        n.g.append(el('circle', { r: 7, class: 'punto-proy' }));
        const t = el('text', { y: -14, class: 'texto-proy' });
        const nom = nombreProyecto(id);
        t.textContent = nom.length > 30 ? nom.slice(0, 29) + '…' : nom;
        n.g.append(t);
        const linea = el('line', { class: 'linea-centro', 'data-proy': id });
        capaLineas.append(linea);
        n.lineas.push({ el: linea, otro: centro });
        capaNodos.append(n.g);
        nodoProy[id] = n;
        nodos.push(n);
    });

    // Aliados alrededor de su proyecto
    const porProy = {};
    lista.forEach(a => { (porProy[a.idProyecto] = porProy[a.idProyecto] || []).push(a); });
    Object.entries(porProy).forEach(function ([idp, grupo]) {
        const base = nodoProy[idp];
        grupo.forEach(function (a, j) {
            const abanico = (j - (grupo.length - 1) / 2) * 0.42;
            const ang = base.ang + abanico;
            const rx = R_ALI * 1.6, ry = R_ALI * 1.02;
            const info = tipoDe(a);
            const meses = mesesDesde(a.fechaInicio);
            const radio = 6 + Math.min(10, Math.sqrt(meses) * 1.6);   // más antigua = más grande
            const n = { x: CX + Math.cos(ang) * rx, y: CY + Math.sin(ang) * ry, fase: j * 2.3 + Number(idp), lineas: [] };
            n.g = el('g', {
                class: 'estrella' + (a.estado === 'ACTIVA' ? '' : ' apagada') + (String(a._id) === seleccionada ? ' sel' : ''),
                'data-id': a._id, 'data-proy': idp, tabindex: 0, role: 'button',
                'aria-label': a.nombreOrganizacion + ', ' + info.nombre + ', apoya ' + nombreProyecto(idp)
            });
            n.g.style.setProperty('--c', info.color);
            n.g.append(el('circle', { r: radio * 2.6, class: 'aura', filter: 'url(#resplandor)' }));
            n.g.append(el('path', { d: destello(radio), class: 'rayos' }));
            n.g.append(el('circle', { r: radio, class: 'cuerpo-estrella' }));
            const derecha = Math.cos(ang) >= 0;
            const t = el('text', { x: derecha ? radio + 8 : -(radio + 8), y: 4, class: 'texto-estrella', 'text-anchor': derecha ? 'start' : 'end' });
            t.textContent = a.nombreOrganizacion.length > 28 ? a.nombreOrganizacion.slice(0, 27) + '…' : a.nombreOrganizacion;
            n.g.append(t);
            const linea = el('line', { class: 'linea-alianza' + (a.estado === 'ACTIVA' ? '' : ' apagada'), 'data-proy': idp });
            linea.style.setProperty('--c', info.color);
            capaLineas.append(linea);
            n.lineas.push({ el: linea, otro: base });
            n.g.style.animationDelay = (quieto() ? 0 : 200 + j * 120) + 'ms';
            capaNodos.append(n.g);
            nodos.push(n);
        });
    });

    moverTodo(0);
    if (!animando && !quieto()) { animando = true; requestAnimationFrame(animar); }
}

// Estrella de 4 puntas
function destello(r) {
    const l = r * 2.4, a = r * .35;
    return 'M0,' + (-l) + ' L' + a + ',' + (-a) + ' L' + l + ',0 L' + a + ',' + a + ' L0,' + l + ' L' + (-a) + ',' + a + ' L' + (-l) + ',0 L' + (-a) + ',' + (-a) + ' Z';
}

// Deriva suave de cada nodo (y las líneas lo siguen)
function posicion(n, t) {
    return [n.x + Math.sin(t * .5 + n.fase) * 5, n.y + Math.cos(t * .4 + n.fase * 1.3) * 4];
}
function moverTodo(t) {
    nodos.forEach(n => {
        const [x, y] = posicion(n, t);
        n.g.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
        n.lineas.forEach(l => {
            const [x2, y2] = posicion(l.otro, t);
            l.el.setAttribute('x1', x.toFixed(1)); l.el.setAttribute('y1', y.toFixed(1));
            l.el.setAttribute('x2', x2.toFixed(1)); l.el.setAttribute('y2', y2.toFixed(1));
        });
    });
}
function animar(ms) {
    if (quieto() || document.hidden) { animando = false; return; }
    moverTodo(ms / 1000);
    requestAnimationFrame(animar);
}
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !animando && !quieto()) { animando = true; requestAnimationFrame(animar); }
});

function resaltar(idProy) {
    const svg = document.getElementById('constelacion');
    svg.classList.toggle('enfocado', !!idProy);
    svg.querySelectorAll('[data-proy]').forEach(e => e.classList.toggle('activo', !!idProy && e.getAttribute('data-proy') === String(idProy)));
}

// ---------- Ficha ----------
function seleccionar(id) {
    seleccionada = String(id);
    document.querySelectorAll('#constelacion .estrella').forEach(g => g.classList.toggle('sel', g.getAttribute('data-id') === seleccionada));
    pintarFicha();
    if (matchMedia('(max-width: 991.98px)').matches) document.getElementById('ficha').scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'nearest' });
}

function pintarFicha() {
    const a = buscar(seleccionada);
    $('#fichaVacia').prop('hidden', !!a);
    $('#fichaContenido').prop('hidden', !a);
    if (!a) return;
    const info = tipoDe(a);
    $('#fichaTipo').text(info.nombre).css('--c', info.color);
    $('#fichaEstado').text(a.estado === 'ACTIVA' ? 'Activa' : (a.estado ? a.estado.charAt(0) + a.estado.slice(1).toLowerCase() : 'Sin estado'))
        .toggleClass('activa', a.estado === 'ACTIVA');
    $('#fichaNombre').text(a.nombreOrganizacion);
    $('#fichaColab').text(a.tipoColaboracion || '');
    const m = mesesDesde(a.fechaInicio);
    contar('#fichaMeses', m);
    $('#fichaMesesTxt').text((m === 1 ? 'mes' : 'meses') + ' de alianza · desde ' + fechaLarga(a.fechaInicio));
    $('#fichaProyecto').text(nombreProyecto(a.idProyecto));
    $('#fichaContacto').text(a.contacto || '—');
    $('#fichaCorreo').text(a.correo || '—').attr('href', a.correo ? 'mailto:' + a.correo : null);
    $('#fichaTel').text(a.telefono || '—').attr('href', a.telefono ? 'tel:' + String(a.telefono).replace(/[^\d+]/g, '') : null);
}

// ---------- Formulario ----------
function abrirFormulario(a) {
    $('#formRegistro')[0].reset();
    $('#registroId').val(a ? a._id : '');
    $('#tituloModal').text(a ? 'Editar alianza' : 'Nueva alianza');
    const ids = [...new Set([...Object.keys(proyectos).map(Number), ...alianzas.map(x => Number(x.idProyecto))])].filter(n => !isNaN(n)).sort((x, y) => x - y);
    const sp = $('#idProyecto').empty().append(new Option('Seleccione un proyecto', ''));
    ids.forEach(id => sp.append(new Option(id + ' · ' + nombreProyecto(id), id)));
    const colabs = [...new Set(alianzas.map(x => x.tipoColaboracion).filter(Boolean))].sort();
    $('#colabs').empty().append(colabs.map(c => $('<option>').attr('value', c)));
    if (a && a.tipoOrganizacion && !$('#tipoOrganizacion option').filter((i, o) => o.value === a.tipoOrganizacion).length) {
        $('#tipoOrganizacion').append(new Option(a.tipoOrganizacion, a.tipoOrganizacion));
    }
    $('#idAlianza').val(a ? a.idAlianza : siguienteId(alianzas, 'idAlianza'));
    $('#nombreOrganizacion').val(a?.nombreOrganizacion || '');
    $('#tipoOrganizacion').val(a?.tipoOrganizacion || '');
    $('#tipoColaboracion').val(a?.tipoColaboracion || '');
    sp.val(a ? String(a.idProyecto) : '');
    $('#fechaInicio').val(a ? fechaParaInput(a.fechaInicio) : hoyISO());
    $('#estado').val(a?.estado || 'ACTIVA');
    $('#contacto').val(a?.contacto || '');
    $('#correo').val(a?.correo || '');
    $('#telefono').val(a?.telefono || '');
    modalFormulario.show();
}

function guardarRegistro() {
    const id = $('#registroId').val();
    const objeto = {
        idAlianza: Number($('#idAlianza').val()),
        nombreOrganizacion: $('#nombreOrganizacion').val().trim(),
        tipoOrganizacion: $('#tipoOrganizacion').val(),
        tipoColaboracion: $('#tipoColaboracion').val().trim(),
        idProyecto: Number($('#idProyecto').val()),
        fechaInicio: $('#fechaInicio').val(),
        estado: $('#estado').val(),
        contacto: $('#contacto').val().trim(),
        correo: $('#correo').val().trim(),
        telefono: $('#telefono').val().trim()
    };
    $.ajax({
        type: id ? 'PUT' : 'POST', url: id ? URL_API + '/' + id : URL_API,
        data: JSON.stringify(objeto), contentType: 'application/json', dataType: 'json',
        success: function (r) {
            modalFormulario.hide();
            if (r && r._id) seleccionada = String(r._id);
            mostrarMensaje(id ? 'Alianza actualizada correctamente' : 'Alianza creada correctamente', 'success');
            consultarDatos();
        },
        error: mostrarError
    });
}