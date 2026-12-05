const jwt = require('jsonwebtoken');
const { PERMISOS } = require('../config/permisos');

// Revisa que la petición traiga un token válido: "Authorization: Bearer <token>"
function verificarToken(req, res, next) {
    const encabezado = req.headers.authorization || '';
    const token = encabezado.startsWith('Bearer ') ? encabezado.slice(7) : null;

    if (!token) {
        return res.status(401).json({ mensaje: 'Debe iniciar sesión' });
    }

    try {
        // Guarda los datos del usuario (idUsuario, nombre, rol) para las rutas
        req.usuario = jwt.verify(token, process.env.JWT_SECRET);
        next();
    } catch (error) {
        return res.status(401).json({ mensaje: 'La sesión expiró, inicie sesión de nuevo' });
    }
}

// Deja pasar solo a los roles que tienen permiso sobre ese módulo
function permitirModulo(modulo) {
    return function (req, res, next) {
        const rolesPermitidos = PERMISOS[modulo] || [];
        if (!rolesPermitidos.includes(req.usuario.rol)) {
            return res.status(403).json({ mensaje: 'No tiene permiso para acceder a este módulo' });
        }
        next();
    };
}

module.exports = { verificarToken, permitirModulo };
