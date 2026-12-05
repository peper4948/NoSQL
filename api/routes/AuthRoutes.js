const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Usuario = require('../models/usuarios');
const { modulosDeRol } = require('../config/permisos');
const { verificarToken } = require('../middleware/auth');

// Arma el token y los datos que se le devuelven al navegador
function respuestaSesion(usuario) {
    const datos = { idUsuario: usuario.idUsuario, nombre: usuario.nombre, rol: usuario.rol };
    const token = jwt.sign(datos, process.env.JWT_SECRET, { expiresIn: '8h' });
    return { token, usuario: datos, modulos: modulosDeRol(usuario.rol) };
}

// REGISTRO: cualquier persona puede crear una cuenta, siempre como CIUDADANO.
// Los demás roles los asigna un ADMIN desde el módulo de usuarios.
router.post('/registro', async (req, res) => {
    try {
        const { nombre, correo, contra } = req.body;

        if (!nombre || !correo || !contra) {
            return res.status(400).json({ mensaje: 'Nombre, correo y contraseña son obligatorios' });
        }
        if (contra.length < 6) {
            return res.status(400).json({ mensaje: 'La contraseña debe tener al menos 6 caracteres' });
        }

        const existe = await Usuario.findOne({ correo: correo.trim().toLowerCase() });
        if (existe) {
            return res.status(400).json({ mensaje: 'Ya existe una cuenta con ese correo' });
        }

        // El idUsuario es el siguiente número disponible
        const ultimo = await Usuario.findOne().sort({ idUsuario: -1 });
        const idUsuario = ultimo ? ultimo.idUsuario + 1 : 1;

        const nuevo = await Usuario.create({
            idUsuario,
            nombre: nombre.trim(),
            correo: correo.trim().toLowerCase(),
            contra: await bcrypt.hash(contra, 10),
            rol: 'CIUDADANO',
            activo: true
        });

        res.status(201).json(respuestaSesion(nuevo));
    } catch (error) {
        res.status(400).json({ mensaje: error.message });
    }
});

// LOGIN: valida correo y contraseña y devuelve el token
router.post('/login', async (req, res) => {
    try {
        const { correo, contra } = req.body;

        if (!correo || !contra) {
            return res.status(400).json({ mensaje: 'Correo y contraseña son obligatorios' });
        }

        const usuario = await Usuario.findOne({ correo: correo.trim().toLowerCase() });
        const contraValida = usuario ? await bcrypt.compare(contra, usuario.contra) : false;

        // Mismo mensaje en ambos casos para no revelar qué correos existen
        if (!usuario || !contraValida) {
            return res.status(401).json({ mensaje: 'Correo o contraseña incorrectos' });
        }
        if (!usuario.activo) {
            return res.status(403).json({ mensaje: 'La cuenta está desactivada' });
        }

        res.json(respuestaSesion(usuario));
    } catch (error) {
        res.status(500).json({ mensaje: error.message });
    }
});

// PERFIL: devuelve los datos de quien tiene la sesión abierta
router.get('/perfil', verificarToken, async (req, res) => {
    try {
        const usuario = await Usuario.findOne({ idUsuario: req.usuario.idUsuario }).select('-contra');
        if (!usuario || !usuario.activo) {
            return res.status(401).json({ mensaje: 'La sesión ya no es válida' });
        }
        res.json({ usuario, modulos: modulosDeRol(usuario.rol) });
    } catch (error) {
        res.status(500).json({ mensaje: error.message });
    }
});

module.exports = router;
