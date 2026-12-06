# Integración de MarViva Earth

Copia la carpeta `api/public/earth/` completa y publícala en `/earth/`. El módulo contiene su propio HTML, CSS y JavaScript. CesiumJS 1.138.0 y sus widgets se cargan desde jsDelivr. No se requieren Bootstrap, jQuery, la portada académica ni `api/public/extras/`.

Añade desde el menú principal un enlace `<a href="/earth/">MarViva Earth</a>`. Earth es una página independiente y no necesita agregar hojas de estilos ni scripts al menú. El enlace del logotipo vuelve al inicio del sitio. Los enlaces opcionales de **Módulos de gestión** apuntan a las rutas académicas actuales. Ajusta solo esos enlaces si el frontend del equipo cambia sus direcciones.

## Arranque local

1. Inicia MongoDB usando el servicio de tu instalación. En sistemas que usan el paquete oficial con systemd, el comando es `sudo systemctl start mongod`. Si el equipo usa Atlas, utiliza su URI en lugar de iniciar un servidor local. [Instalación de MongoDB Community](https://www.mongodb.com/docs/manual/administration/install-community-linux/)
2. Copia `.env.example` a `api/.env` si te falta esa configuración. Usa `PORT=5001` y la `MONGO_URI` del equipo. Para una instancia local de ejemplo, usa `mongodb://127.0.0.1:27017/MarViva`. El visor consulta los registros existentes y no requiere ejecutar el script de datos iniciales.
3. Ejecuta `npm ci` y `npm start` desde `api/`. Express sirve `public` desde ese directorio. Abre `http://localhost:5001/earth/`.

El mapa también abre en un servidor estático. Para poblar el catálogo, el frontend integrado debe servir las rutas GET de `/api/` en el mismo origen que `/earth/`. Si falla una ruta, las demás capas y el visor siguen operativos y el catálogo ofrece un botón para reintentar.

## Cesium ion

En una cuenta de Cesium ion, configura un token público limitado a lectura del activo 1, Cesium World Terrain, y al origen exacto de la aplicación. En Earth, usa **Configurar Cesium ion** para activarlo en ese navegador. El token se guarda localmente tras verificar que permite leer elevación real. Con el elipsoide de reserva, las imágenes de Esri, la navegación y los registros siguen disponibles antes de activar el relieve. [Configuración de tokens de Cesium ion](https://cesium.com/learn/ion/cesium-ion-access-tokens/)

## Datos académicos

Earth consulta `zonasconservacion`, `proyectos`, `actividades`, `observacionesespecies`, `registrosresiduos`, `reportesciudadanos` y `reportescampo` mediante GET en `/api/`. El punto de zona proviene del GeoJSON existente y se identifica como **ubicación exacta del punto registrado**. Un registro vinculado a ese punto se identifica como **ubicación aproximada por zona**. Cuando falta una relación con un punto válido, el registro aparece en **Pendientes de georreferenciación** y puede consultarse sin iniciar un vuelo. La agrupación reúne solo registros con coordenadas idénticas. Los colores de la leyenda representan las capas y los números indican cuántos registros visibles comparten el punto.

## Motor y cartografía

El visor conserva el vuelo nacional y de Golfo Dulce, navegación 2D y 3D, inclinación y giro, perfiles gráficos y luz solar. Usa Esri World Imagery como respaldo de las ortofotos oficiales del IGN. **Cartografía y calidad** permite cambiar la fuente, ajustar su opacidad y reintentar tras errores. Las diferencias de color y las franjas que se ven en algunas costas fueron reproducibles al variar geometría e iluminación. Se conservan como límite del mosaico, sin filtros adicionales de renderizado. ANOC queda pendiente por las respuestas sin CORS observadas.

La capa de límites del SINAC queda pendiente. El WFS oficial devolvió una geometría Polygon de `PNE:areas_silvestres_protegidas` en formato GeoJSON con HTTP 200. La respuesta no incluyó `Access-Control-Allow-Origin` para el visor en localhost. Tampoco se verificó una licencia específica para redistribuir el archivo como copia local. Las zonas académicas siguen siendo puntos y no representan un límite oficial. [Áreas Silvestres Protegidas del SINAC](https://www.sinac.go.cr/ES/asp/Paginas/default.aspx) · [Capacidades del WFS oficial](https://geos1pne.sirefor.go.cr/wfs?SERVICE=WFS&REQUEST=GetCapabilities)

## Verificación de cierre

Se verificaron WebGL, controles de cámara, fichas, selección directa de un marcador y recuperación de la API y de imágenes en Chromium y Firefox. Se probaron los cinco encuadres de Golfo Dulce, Golfo de Nicoya, Marino Ballena, Isla del Coco y Puntarenas con una fuente Esri y un catálogo de prueba en memoria a partir del script académico. La prueba incluyó 320 px de ancho y una simulación HTTP 503 para Reportes de campo. Ninguna prueba escribió en MongoDB.

La sesión local de navegador con el token existente confirmó Cesium World Terrain e IGN 1:5.000 en Golfo Dulce. En sesiones nuevas, el visor funcionó sin token. Las cifras comparativas del motor de las fases anteriores están en el README raíz de la copia de trabajo. Los tiempos y FPS de un equipo de pruebas no son una garantía para otros dispositivos.

## Alcance del commit

Incluye únicamente `api/public/earth/`. La portada `api/public/index.html`, las doce vistas de gestión, `api/public/extras/` y el `README.md` raíz contienen cambios anteriores que se conservan fuera de este commit. `server.js`, los modelos, las rutas, las dependencias, la semilla y los scripts de CRUD pertenecen al proyecto académico existente.
