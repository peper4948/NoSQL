// =====================================================
// auth.js — sesión, protección de páginas y menú del sitio
// Se carga en TODAS las páginas, después de jQuery y antes del JS de cada página.
// =====================================================

// Módulos del sistema: la clave debe coincidir con config/permisos.js del backend
const MODULOS = {
    usuarios:              { nombre: 'Usuarios',                  url: '/pepe/usuarios.html',                grupo: 'Gestión' },
    proyectos:             { nombre: 'Proyectos',                 url: '/pepe/proyectos.html',               grupo: 'Gestión' },
    avances:               { nombre: 'Avances de proyecto',       url: '/pepe/avancesProyecto.html',         grupo: 'Gestión' },
    zonasconservacion:     { nombre: 'Zonas de conservación',     url: '/Josué/zonasConservacion.html',      grupo: 'Ambiental' },
    observacionesespecies: { nombre: 'Observaciones de especies', url: '/Josué/observacionesEspecies.html',  grupo: 'Ambiental' },
    registrosresiduos:     { nombre: 'Registros de residuos',     url: '/Josué/registrosResiduos.html',      grupo: 'Ambiental' },
    actividades:           { nombre: 'Actividades',               url: '/jime/actividades.html',             grupo: 'Comunidad' },
    inscripciones:         { nombre: 'Inscripciones',             url: '/jime/inscripciones.html',           grupo: 'Comunidad' },
    alianzas:              { nombre: 'Alianzas',                  url: '/jime/alianzas.html',                grupo: 'Comunidad' },
    reportescampo:         { nombre: 'Reportes de campo',         url: '/dereck/reportesCampo.html',         grupo: 'Reportes' },
    reportesciudadanos:    { nombre: 'Reportes ciudadanos',       url: '/dereck/reportesCiudadanos.html',    grupo: 'Reportes' },
    donantes:              { nombre: 'Donantes',                  url: '/dereck/donantes.html',              grupo: 'Reportes' }
};

const PAGINAS_PUBLICAS = ['/', '/index.html', '/login.html', '/registro.html'];
const CLAVE_SESION = 'marviva_sesion';

// ---------- Sesión guardada en el navegador ----------
function obtenerSesion() {
    try {
        const sesion = JSON.parse(localStorage.getItem(CLAVE_SESION));
        if (!sesion || !sesion.token) return null;
        // El token trae su fecha de vencimiento (exp, en segundos)
        const datos = JSON.parse(atob(sesion.token.split('.')[1]));
        if (datos.exp * 1000 < Date.now()) {
            localStorage.removeItem(CLAVE_SESION);
            return null;
        }
        return sesion;
    } catch (e) {
        return null;
    }
}

function guardarSesion(sesion) {
    try { localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion)); } catch (e) { /* sin almacenamiento */ }
}

function cerrarSesion() {
    try { localStorage.removeItem(CLAVE_SESION); } catch (e) { /* sin almacenamiento */ }
    window.location.href = '/login.html';
}

function puedeVer(modulo) {
    const sesion = obtenerSesion();
    return !!sesion && sesion.modulos.includes(modulo);
}

// ---------- Token en todas las peticiones AJAX ----------
$.ajaxSetup({
    beforeSend: function (xhr) {
        const sesion = obtenerSesion();
        if (sesion) xhr.setRequestHeader('Authorization', 'Bearer ' + sesion.token);
    }
});

// Si la API dice que la sesión no sirve (401), se manda al login.
// No aplica a /api/auth, porque ahí un 401 es "contraseña incorrecta".
$(document).ajaxError(function (event, xhr, opciones) {
    if (xhr.status === 401 && opciones.url.indexOf('/api/auth/') !== 0) {
        cerrarSesion();
    }
});

// ---------- Protección de la página actual ----------
const rutaActual = decodeURIComponent(window.location.pathname);
const moduloActual = Object.keys(MODULOS).find(function (clave) {
    return MODULOS[clave].url === rutaActual;
});

(function protegerPagina() {
    if (PAGINAS_PUBLICAS.includes(rutaActual)) return;

    const sesion = obtenerSesion();
    if (!sesion) {
        window.location.replace('/login.html?volver=' + encodeURIComponent(rutaActual));
        return;
    }
    // Página de un módulo al que el rol no tiene acceso
    if (moduloActual && !sesion.modulos.includes(moduloActual)) {
        window.location.replace('/panel.html?sinPermiso=1');
    }
})();

// ---------- Menú superior (reemplaza el <nav> de cada página) ----------
function textoSeguro(texto) {
    return $('<div>').text(texto).html();
}

// tema: 'claro' (vidrio claro, inicio), 'vidrio' (vidrio sobre la foto, login y registro) o vacío (azul)
function armarMenu(tema) {
    const claro = tema === 'claro';
    // Clases de los botones según el color del menú
    const btnBorde = claro ? 'btn-outline-dark' : 'btn-outline-light';
    const btnLleno = claro ? 'btn-dark' : 'btn-light';
    const sesion = obtenerSesion();
    let enlaces = '';
    let derecha = '';

    // En inicio, login y registro sin sesión solo va el logo: los botones ya están en la página
    if (tema && !sesion) {
        return '<a class="navbar-brand logo-mv' + (claro ? ' text-dark' : '') + '" href="/">MarViva</a>';
    }

    if (sesion) {
        // Agrupa los módulos permitidos en menús desplegables
        const grupos = {};
        sesion.modulos.forEach(function (clave) {
            const modulo = MODULOS[clave];
            if (!modulo) return;
            (grupos[modulo.grupo] = grupos[modulo.grupo] || []).push(clave);
        });

        enlaces += '<li class="nav-item"><a class="nav-link' + (rutaActual === '/panel.html' ? ' active' : '') + '" href="/panel.html">Panel</a></li>';
        enlaces += '<li class="nav-item"><a class="nav-link' + (rutaActual.indexOf('/earth/') === 0 ? ' active' : '') + '" href="/earth/">MarViva Earth</a></li>';
        Object.keys(grupos).forEach(function (grupo) {
            const activo = grupos[grupo].includes(moduloActual);
            enlaces += '<li class="nav-item dropdown">' +
                '<a class="nav-link dropdown-toggle' + (activo ? ' active' : '') + '" href="#" role="button" data-bs-toggle="dropdown" aria-expanded="false">' + grupo + '</a>' +
                '<ul class="dropdown-menu">' +
                grupos[grupo].map(function (clave) {
                    return '<li><a class="dropdown-item' + (clave === moduloActual ? ' active' : '') + '" href="' + MODULOS[clave].url + '">' + MODULOS[clave].nombre + '</a></li>';
                }).join('') +
                '</ul></li>';
        });

        derecha = '<span class="navbar-text ' + (claro ? '' : 'text-white ') + 'me-3 small">' + textoSeguro(sesion.usuario.nombre) +
            ' <span class="badge text-bg-light ms-1">' + textoSeguro(sesion.usuario.rol) + '</span></span>' +
            '<button type="button" class="btn ' + btnBorde + ' btn-sm" id="btnCerrarSesion">Cerrar sesión</button>';
    } else {
        derecha = '<a class="btn ' + btnBorde + ' btn-sm me-2" href="/login.html">Iniciar sesión</a>' +
            '<a class="btn ' + btnLleno + ' btn-sm" href="/registro.html">Registrarse</a>';
    }

    return '<div class="container">' +
        '<a class="navbar-brand fw-semibold' + (claro ? ' text-dark' : '') + '" href="' + (sesion ? '/panel.html' : '/') + '">MarViva</a>' +
        '<button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#menuPrincipal" aria-controls="menuPrincipal" aria-expanded="false" aria-label="Menú">' +
        '<span class="navbar-toggler-icon"></span></button>' +
        '<div class="collapse navbar-collapse" id="menuPrincipal">' +
        '<ul class="navbar-nav me-auto">' + enlaces + '</ul>' +
        '<div class="d-flex align-items-center flex-wrap gap-2 py-2 py-lg-0">' + derecha + '</div>' +
        '</div></div>';
}

$(function () {
    const nav = $('nav.navbar').first();
    if (nav.length) {
        // data-tema="claro" o "vidrio" convierte el menú en una barra flotante de vidrio
        const tema = nav.attr('data-tema') || '';
        // Con tema, el menú es una superficie de Liquid Glass (glass-init.js le aplica la refracción)
        const clases = {
            claro: 'navbar navbar-expand-lg navbar-light lg-glass',
            vidrio: 'navbar navbar-expand-lg navbar-dark lg-glass'
        };
        nav.attr('class', clases[tema] || 'navbar navbar-expand-lg navbar-dark bg-primary')
            .html(armarMenu(tema));
        if (clases[tema]) {
            nav.attr({ 'data-lg-glass': '', 'data-lg-preset': 'control', 'data-lg-scheme': tema === 'vidrio' ? 'dark' : 'light' });
        }
    }
    $(document).on('click', '#btnCerrarSesion', cerrarSesion);
});
