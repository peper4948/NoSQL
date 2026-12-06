// Le pone una contraseña nueva a un usuario y muestra cómo está en la base.
// Uso: node scripts/resetContra.js <correo> <contraseñaNueva>
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Usuario = require('../models/usuarios');

async function main() {
    const [correo, contraNueva] = process.argv.slice(2);
    if (!correo || !contraNueva) {
        console.log('Uso: node scripts/resetContra.js <correo> <contraseñaNueva>');
        process.exit(1);
    }

    await mongoose.connect(process.env.MONGO_URI);
    const usuario = await Usuario.findOne({ correo: correo.trim().toLowerCase() });

    if (!usuario) {
        console.log('No existe un usuario con el correo', correo);
        const admins = await Usuario.find({ rol: 'ADMIN' }).select('correo activo');
        console.log('Usuarios ADMIN en la base:', admins.map(a => a.correo + (a.activo ? '' : ' (inactivo)')));
    } else {
        usuario.contra = await bcrypt.hash(contraNueva, 10);
        usuario.activo = true;
        await usuario.save();
        console.log('Listo:', usuario.correo, '| rol:', usuario.rol, '| activo: sí | contraseña nueva:', contraNueva);
    }
    await mongoose.disconnect();
}

main().catch(function (e) { console.error('Error:', e.message); process.exit(1); });