// =====================================================
// comun-modulos.js — funciones que comparten Actividades, Inscripciones y Alianzas
// =====================================================
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// GET que no rompe la página si el rol no tiene permiso (devuelve [])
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

// Fechas (se toman en UTC para que no se corran un día por la zona horaria)
function fechaParaInput(v) {
    if (!v) return '';
    const f = new Date(v);
    return isNaN(f) ? '' : f.toISOString().slice(0, 10);
}
function fechaLarga(v) {
    const s = fechaParaInput(v);
    return s ? Number(s.slice(8, 10)) + ' ' + MESES_CORTOS[Number(s.slice(5, 7)) - 1] + ' ' + s.slice(0, 4) : 'Sin fecha';
}
function hoyISO() {
    return new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
}
// Días entre hoy y la fecha (positivo = falta)
function diasHasta(v) {
    const s = fechaParaInput(v);
    if (!s) return null;
    return Math.round((Date.parse(s) - Date.parse(hoyISO())) / 864e5);
}
function siguienteId(lista, campo) {
    return lista.reduce((m, x) => Math.max(m, Number(x[campo]) || 0), 0) + 1;
}

// Cuenta hacia arriba (respeta "reducir movimiento")
function contar(sel, valor, formato) {
    const el = $(sel);
    const f = formato || (n => Math.round(n).toLocaleString('es-CR'));
    const desde = Number(el.attr('data-valor')) || 0;
    el.attr('data-valor', valor);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || desde === valor) { el.text(f(valor)); return; }
    const t0 = performance.now();
    (function paso(t) {
        const k = Math.min(1, (t - t0) / 700);
        el.text(f(desde + (valor - desde) * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(paso);
    })(t0);
}

// Avisos
let temporizadorAviso = null;
function mostrarMensaje(texto, tipo) {
    $('#mensaje').removeClass('d-none exito error').addClass(tipo === 'success' ? 'exito' : 'error').text(texto);
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(() => $('#mensaje').addClass('d-none'), 4000);
}
function mostrarError(xhr) {
    mostrarMensaje((xhr.responseJSON && xhr.responseJSON.mensaje) || 'Error al comunicar con la API', 'danger');
}