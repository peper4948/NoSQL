// Qué roles pueden usar cada módulo de la API.
// ADMIN entra a todo. Para cambiar permisos, editá solo este archivo.
const PERMISOS = {
    usuarios: ['ADMIN'],
    proyectos: ['ADMIN', 'COORDINADOR'],
    avances: ['ADMIN', 'COORDINADOR', 'CAMPO'],

    zonasconservacion: ['ADMIN', 'COORDINADOR', 'CAMPO'],
    observacionesespecies: ['ADMIN', 'COORDINADOR', 'CAMPO'],
    registrosresiduos: ['ADMIN', 'COORDINADOR', 'CAMPO'],

    actividades: ['ADMIN', 'COORDINADOR', 'VOLUNTARIO'],
    inscripciones: ['ADMIN', 'COORDINADOR', 'VOLUNTARIO'],
    alianzas: ['ADMIN', 'COORDINADOR'],

    reportescampo: ['ADMIN', 'COORDINADOR', 'CAMPO'],
    reportesciudadanos: ['ADMIN', 'COORDINADOR', 'CIUDADANO'],
    donantes: ['ADMIN', 'COORDINADOR']
};

// Devuelve la lista de módulos a los que entra un rol
function modulosDeRol(rol) {
    return Object.keys(PERMISOS).filter(function (modulo) {
        return PERMISOS[modulo].includes(rol);
    });
}

module.exports = { PERMISOS, modulosDeRol };
