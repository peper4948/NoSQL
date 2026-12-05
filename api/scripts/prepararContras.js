// Prepara las contraseñas de los usuarios que ya están en la base para que puedan iniciar sesión.
// Uso: npm run contras   (correrlo una vez, después de cargar el script de las 12 colecciones)
//
// - Los usuarios del script traen un hash BCrypt de ejemplo que no corresponde a ninguna
//   contraseña conocida; a esos se les asigna CONTRA_INICIAL.
// - Los usuarios creados antes del login guardaban la contraseña en texto plano;
//   a esos se les encripta la misma contraseña que ya tenían.
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Usuario = require('../models/usuarios');

const CONTRA_INICIAL = 'MarViva2026';
const HASH_DE_EJEMPLO = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

async function main() {
    await mongoose.connect(process.env.MONGO_URI);
    const usuarios = await Usuario.find();
    let asignadas = 0;
    let encriptadas = 0;

    for (const usuario of usuarios) {
        if (usuario.contra === HASH_DE_EJEMPLO) {
            usuario.contra = await bcrypt.hash(CONTRA_INICIAL, 10);
            asignadas++;
        } else if (!usuario.contra.startsWith('$2')) {
            usuario.contra = await bcrypt.hash(usuario.contra, 10);
            encriptadas++;
        } else {
            continue;
        }
        if (usuario.correo) usuario.correo = usuario.correo.trim().toLowerCase();
        await usuario.save();
    }

    console.log(`Contraseña "${CONTRA_INICIAL}" asignada a ${asignadas} usuario(s) del script.`);
    console.log(`Contraseña en texto plano encriptada en ${encriptadas} usuario(s).`);
    await mongoose.disconnect();
}

main().catch(function (error) {
    console.error('Error:', error.message);
    process.exit(1);
});
