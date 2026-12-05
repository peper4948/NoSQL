require('dotenv').config();

const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const mongoose = require("mongoose");
const { verificarToken, permitirModulo } = require("./middleware/auth");

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

if (!process.env.JWT_SECRET) {
    console.error("Falta JWT_SECRET en el archivo .env");
    process.exit(1);
}

// Rutas públicas: registro, login y perfil
app.use('/api/auth', require('./routes/AuthRoutes'));

// Rutas protegidas: piden sesión iniciada y que el rol tenga permiso sobre el módulo
function protegida(modulo, archivo) {
    app.use('/api/' + modulo, verificarToken, permitirModulo(modulo), require('./routes/' + archivo));
}


protegida('usuarios', 'UsuariosRoutes');
protegida('proyectos', 'ProyectoRoutes');
protegida('avances', 'AvancesRoutes');

protegida('zonasconservacion', 'ZonasConservacionRoutes');
protegida('observacionesespecies', 'ObservacionesEspeciesRoutes');
protegida('registrosresiduos', 'RegistrosResiduosRoutes');

protegida('reportescampo', 'ReportesCampoRoutes');
protegida('reportesciudadanos', 'ReportesCiudadanosRoutes');
protegida('donantes', 'DonantesRoutes');

protegida('actividades', 'ActividadesRoutes');
protegida('inscripciones', 'InscripcionesRoutes');
protegida('alianzas', 'AlianzasRoutes');

mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log("BD conectada");

        app.listen(PORT, () => {
            console.log(`Serve API http://localhost:${PORT}`);
        });
    })
    .catch((error) => {
        console.error("Error al conectar con la BD", error);
    });