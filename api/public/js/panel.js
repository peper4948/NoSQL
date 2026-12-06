// =====================================================
// panel.js — Panel principal: saludo, agua animada, indicadores,
// bloque por provincia y módulos. Usa MODULOS y obtenerSesion() de auth.js.
// =====================================================
(function () {
    const sesion = obtenerSesion();
    if (!sesion) return; // auth.js ya redirige al login

    const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const punteroFino = window.matchMedia('(pointer: fine)').matches;

    // ---------- Íconos (trazos simples, 24x24) ----------
    const ICONOS = {
        usuarios: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.6.2 4.4 1.9 5 4.9"/>',
        proyectos: '<path d="M3 7.5a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
        avances: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
        zonasconservacion: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
        observacionesespecies: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        registrosresiduos: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
        actividades: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
        inscripciones: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 3.5h6v3H9z"/><path d="M9 13l2 2 4-4"/>',
        alianzas: '<circle cx="8.5" cy="12" r="5"/><circle cx="15.5" cy="12" r="5"/>',
        reportescampo: '<path d="M6 3.5h8l4 4V20.5H6z"/><path d="M14 3.5v4h4"/><path d="M9 12h6M9 15.5h6"/>',
        reportesciudadanos: '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a7.5 7.5 0 0 1 0 11"/>',
        donantes: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'
    };
    function icono(clave, tam) {
        return '<svg viewBox="0 0 24 24" width="' + (tam || 22) + '" height="' + (tam || 22) +
            '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            (ICONOS[clave] || ICONOS.proyectos) + '</svg>';
    }

    // ---------- Saludo y fecha ----------
    const hora = new Date().getHours();
    $('#saludo').text(hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches');
    $('#nombreUsuario').text(sesion.usuario.nombre.split(' ')[0]);
    $('#rolUsuario').text(sesion.usuario.rol);
    $('#fechaHoy').text(new Date().toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long' }));
    $('#resumenModulos').text(sesion.modulos.length === 1 ? 'Tenés acceso a 1 módulo' : 'Tenés acceso a ' + sesion.modulos.length + ' módulos');

    if (new URLSearchParams(window.location.search).get('sinPermiso')) {
        $('#avisoPermiso').removeClass('d-none');
    }

    // ---------- Datos reales de la API ----------
    // Trae los registros de un módulo. Si la API responde 404 (colección vacía), cuenta como 0.
    function traer(clave) {
        return new Promise(function (resolver) {
            $.ajax({ type: 'GET', url: '/api/' + clave, dataType: 'json' })
                .done(function (datos) { resolver(Array.isArray(datos) ? datos : []); })
                .fail(function () { resolver([]); });
        });
    }

    // Indicadores en orden de prioridad: se muestran los primeros 4 a los que el rol tiene acceso
    const INDICADORES = [
        { clave: 'proyectos', texto: 'Proyectos activos', calcular: function (d) { return d.filter(function (p) { return String(p.estado).toUpperCase() === 'ACTIVO'; }).length; } },
        { clave: 'avances', texto: 'Avances registrados' },
        { clave: 'zonasconservacion', texto: 'Zonas de conservación' },
        { clave: 'actividades', texto: 'Actividades' },
        { clave: 'reportesciudadanos', texto: 'Reportes ciudadanos' },
        { clave: 'reportescampo', texto: 'Reportes de campo' },
        { clave: 'observacionesespecies', texto: 'Observaciones de especies' },
        { clave: 'inscripciones', texto: 'Inscripciones' },
        { clave: 'usuarios', texto: 'Usuarios', calcular: function (d) { return d.filter(function (u) { return u.activo; }).length; }, textoAlt: 'Usuarios activos' },
        { clave: 'donantes', texto: 'Donantes' },
        { clave: 'alianzas', texto: 'Alianzas' },
        { clave: 'registrosresiduos', texto: 'Registros de residuos' }
    ];
    const indicadores = INDICADORES.filter(function (i) { return sesion.modulos.includes(i.clave); }).slice(0, 4);

    // Fuente del bloque por provincia (el mapa 3D se montará aquí más adelante)
    const FUENTES_MAPA = [
        { clave: 'proyectos', etiqueta: 'Por provincia', titulo: 'Proyectos en Costa Rica', singular: 'proyecto', plural: 'proyectos', fecha: 'fechaInicio' },
        { clave: 'zonasconservacion', etiqueta: 'Por provincia', titulo: 'Zonas de conservación', singular: 'zona', plural: 'zonas' },
        { clave: 'reportesciudadanos', etiqueta: 'Por provincia', titulo: 'Reportes ciudadanos', singular: 'reporte', plural: 'reportes', fecha: 'fecha' },
        { clave: 'reportescampo', etiqueta: 'Por provincia', titulo: 'Reportes de campo', singular: 'reporte', plural: 'reportes', fecha: 'fecha' },
        { clave: 'observacionesespecies', etiqueta: 'Por provincia', titulo: 'Observaciones de especies', singular: 'observación', plural: 'observaciones' }
    ];
    const fuenteMapa = FUENTES_MAPA.find(function (f) { return sesion.modulos.includes(f.clave); });

    // Pinta los indicadores vacíos mientras cargan
    const $indicadores = $('#indicadores');
    $indicadores.css('--cols', Math.max(1, Math.min(indicadores.length, fuenteMapa ? 2 : 4)));
    indicadores.forEach(function (ind, i) {
        $indicadores.append(
            '<article class="tarjeta-bento indicador inclinable aparece cargando" style="animation-delay:' + (i * 90) + 'ms" data-clave="' + ind.clave + '">' +
            '<div class="brillo"></div>' +
            '<div><div class="indicador-valor">0</div><p class="indicador-texto">' + (ind.textoAlt || ind.texto) + '</p></div>' +
            '</article>'
        );
    });
    if (fuenteMapa) {
        $('#bento').addClass('con-mapa').toggleClass('pocos-indicadores', indicadores.length <= 2);
        $('#tarjetaMapa').removeClass('d-none').addClass('aparece').css('animation-delay', '200ms');
        $('#mapaEtiqueta').text(fuenteMapa.etiqueta);
        $('#mapaTitulo').text(fuenteMapa.titulo);
        // La flecha abre MarViva Earth, el visor 3D con todos los registros georreferenciados
        $('#mapaEnlace').attr({ href: '/earth/', 'aria-label': 'Abrir MarViva Earth (mapa 3D)', title: 'Abrir MarViva Earth' });
    }

    // Pinta los grupos de módulos
    const grupos = {};
    sesion.modulos.forEach(function (clave) {
        const m = MODULOS[clave];
        if (m) (grupos[m.grupo] = grupos[m.grupo] || []).push(clave);
    });
    let retraso = 300;
    Object.keys(grupos).forEach(function (grupo) {
        const $grupo = $('<div class="grupo-modulos">').append($('<h2 class="grupo-titulo">').text(grupo));
        const $rejilla = $('<div class="rejilla-modulos">');
        grupos[grupo].forEach(function (clave) {
            const m = MODULOS[clave];
            const $tarjeta = $('<a class="tarjeta-bento tarjeta-modulo-bento inclinable aparece">')
                .attr('href', m.url).css('animation-delay', retraso + 'ms');
            retraso += 60;
            $tarjeta.append('<div class="brillo"></div>');
            $tarjeta.append($('<div>')
                .append($('<p class="modulo-nombre">').text(m.nombre))
                .append($('<p class="modulo-total" data-total="' + clave + '">').text('Cargando…')));
            $tarjeta.append('<span class="modulo-flecha" aria-hidden="true">→</span>');
            $rejilla.append($tarjeta);
        });
        $('#gruposModulos').append($grupo.append($rejilla));
    });

    // Trae todos los módulos del rol en paralelo y llena los números
    Promise.all(sesion.modulos.map(function (clave) {
        return traer(clave).then(function (datos) { return [clave, datos]; });
    })).then(function (pares) {
        const datos = {};
        pares.forEach(function (p) { datos[p[0]] = p[1]; });

        indicadores.forEach(function (ind) {
            const lista = datos[ind.clave] || [];
            const valor = ind.calcular ? ind.calcular(lista) : lista.length;
            const $t = $indicadores.find('[data-clave="' + ind.clave + '"]').removeClass('cargando');
            contar($t.find('.indicador-valor')[0], valor);
        });

        sesion.modulos.forEach(function (clave) {
            const n = (datos[clave] || []).length;
            $('[data-total="' + clave + '"]').text(n === 1 ? '1 registro' : n + ' registros');
        });

        if (fuenteMapa) pintarProvincias(datos[fuenteMapa.clave] || []);
    });

    // Número que sube de 0 al valor real
    function contar(el, valor) {
        if (reducirMovimiento || valor === 0) { el.textContent = valor; return; }
        const inicio = performance.now(), duracion = 1100;
        (function paso(ahora) {
            const t = Math.min(1, (ahora - inicio) / duracion);
            const suave = 1 - Math.pow(1 - t, 3);
            el.textContent = Math.round(valor * suave);
            if (t < 1) requestAnimationFrame(paso);
        })(inicio);
    }

    // ---------- Mapa de Costa Rica por provincia ----------
    // Quita tildes y pasa a minúscula para comparar "Limón", "LIMON" o "limon" como la misma provincia
    function normalizar(texto) {
        return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    }

    function pintarProvincias(lista) {
        const nombres = Object.keys(MAPA_CR.provincias);
        const porClave = {};
        nombres.forEach(function (n) { porClave[normalizar(n)] = n; });

        const conteo = {};
        nombres.forEach(function (n) { conteo[n] = 0; });
        lista.forEach(function (r) {
            const nombre = porClave[normalizar(r.provincia)];
            if (nombre) conteo[nombre]++;
        });

        const max = Math.max(1, Math.max.apply(null, nombres.map(function (n) { return conteo[n]; })));
        const conDatos = nombres.filter(function (n) { return conteo[n] > 0; });
        $('#mapaResumen').text(conDatos.length
            ? 'Presencia en ' + conDatos.length + ' de 7 provincias · ' + lista.length + ' en total'
            : 'Todavía no hay registros con provincia.');

        // Color según la cantidad: más registros, turquesa más intenso
        function relleno(n) {
            if (!n) return 'rgba(255, 255, 255, .1)';
            const t = n / max;
            const luz = 52 + t * 22; // sobre fondo oscuro: más registros, turquesa más brillante
            return 'hsl(180, ' + (50 + t * 25) + '%, ' + luz + '%)';
        }

        // SVG del mapa
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 ' + MAPA_CR.w + ' ' + MAPA_CR.h);
        const gProv = document.createElementNS(ns, 'g');
        const gMarcas = document.createElementNS(ns, 'g');

        nombres.forEach(function (n, i) {
            const datos = MAPA_CR.provincias[n];
            const path = document.createElementNS(ns, 'path');
            path.setAttribute('d', datos.d);
            path.setAttribute('class', 'prov' + (conteo[n] ? ' con-datos' : ''));
            path.setAttribute('data-prov', n);
            path.style.fill = relleno(conteo[n]);
            path.style.animationDelay = (i * 70) + 'ms';
            gProv.appendChild(path);

            if (conteo[n]) {
                const g = document.createElementNS(ns, 'g');
                g.setAttribute('class', 'marca');
                g.setAttribute('data-prov', n);
                g.setAttribute('transform', 'translate(' + datos.cx + ',' + datos.cy + ')');
                g.innerHTML = '<circle class="marca-pulso" r="22"></circle>' +
                    '<circle class="marca-punto" r="18"></circle>' +
                    '<text class="marca-num" text-anchor="middle" dy="6">' + conteo[n] + '</text>';
                gMarcas.appendChild(g);
            }
        });
        svg.appendChild(gProv);
        svg.appendChild(gMarcas);
        $('#mapaSvg').empty().append(svg);

        // Lista con barras (todas las provincias, de más a menos)
        const filas = nombres.slice().sort(function (a, b) { return conteo[b] - conteo[a] || a.localeCompare(b); });
        const $ul = $('#barrasProvincia').empty();
        filas.forEach(function (n) {
            const $li = $('<li class="barra-fila">').attr('data-prov', n).toggleClass('sin-datos', !conteo[n]);
            $li.append($('<span class="barra-nombre">').text(n));
            $li.append('<span class="barra-pista"><span class="barra-relleno" data-ancho="' + (conteo[n] / max * 100) + '"></span></span>');
            $li.append($('<span class="barra-total">').text(conteo[n]));
            $ul.append($li);
        });
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                $ul.find('.barra-relleno').each(function () { this.style.width = this.dataset.ancho + '%'; });
            });
        });

        // Resaltado cruzado mapa <-> lista y tooltip
        const $tip = $('#mapaTooltip');
        const singular = fuenteMapa.singular, plural = fuenteMapa.plural;
        function resaltar(n, e) {
            $('#contenedorMapa [data-prov]').removeClass('activa');
            if (!n) { $tip.removeClass('visible'); return; }
            $('#contenedorMapa [data-prov="' + n + '"]').addClass('activa');
            $tip.html('<strong></strong><span></span>');
            $tip.find('strong').text(n);
            $tip.find('span').text(conteo[n] === 1 ? '1 ' + singular : conteo[n] + ' ' + plural);
            if (e) {
                const r = document.getElementById('contenedorMapa').getBoundingClientRect();
                $tip.css({ left: (e.clientX - r.left + 14) + 'px', top: (e.clientY - r.top + 14) + 'px' });
            } else {
                $tip.css({ left: '', top: '' });
            }
            $tip.addClass('visible');
        }
        $('#contenedorMapa')
            .on('mousemove', '[data-prov]', function (e) { resaltar($(this).attr('data-prov'), e); })
            .on('mouseleave', '[data-prov]', function () { resaltar(null); });

        if (indicadores.length <= 2) pintarMinis(lista, conteo, conDatos.length);
    }

    // ---------- Mini indicadores (rellenan la columna cuando hay pocos indicadores) ----------
    function pintarMinis(lista, conteo, provinciasConDatos) {
        const minis = [];
        minis.push({ valor: provinciasConDatos + ' de 7', texto: 'Provincias con presencia' });

        const principal = Object.keys(conteo).sort(function (a, b) { return conteo[b] - conteo[a]; })[0];
        minis.push({ valor: conteo[principal] ? principal : '—', texto: 'Provincia principal' });

        if (fuenteMapa.fecha) {
            const fechas = lista.map(function (r) { return new Date(r[fuenteMapa.fecha]); })
                .filter(function (f) { return !isNaN(f); });
            const hoy = new Date();
            const esteMes = fechas.filter(function (f) {
                return f.getMonth() === hoy.getMonth() && f.getFullYear() === hoy.getFullYear();
            }).length;
            minis.push({ valor: String(esteMes), texto: 'Este mes', numero: esteMes });

            const ultima = fechas.length ? new Date(Math.max.apply(null, fechas)) : null;
            minis.push({
                valor: ultima ? ultima.toLocaleDateString('es-CR', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '—',
                texto: 'Último registro'
            });
        }

        const $minis = $('<div class="minis">');
        minis.forEach(function (m, i) {
            const $m = $('<article class="tarjeta-bento mini inclinable aparece">').css('animation-delay', (120 + i * 70) + 'ms');
            $m.append('<div class="brillo"></div>');
            const $valor = $('<div class="mini-valor">').text(m.valor);
            $m.append($valor).append($('<p class="mini-texto">').text(m.texto));
            $minis.append($m);
            if (typeof m.numero === 'number') contar($valor[0], m.numero);
        });
        $indicadores.append($minis);
    }

    // ---------- Inclinación 3D y brillo que sigue al cursor ----------
    if (punteroFino && !reducirMovimiento) {
        $(document).on('mousemove', '.inclinable', function (e) {
            const r = this.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
            this.style.transform = 'perspective(900px) rotateX(' + ((0.5 - y) * 6) + 'deg) rotateY(' + ((x - 0.5) * 6) + 'deg) translateY(-2px)';
            this.style.setProperty('--x', (x * 100) + '%');
            this.style.setProperty('--y', (y * 100) + '%');
        });
        $(document).on('mouseleave', '.inclinable', function () { this.style.transform = ''; });
    }

    // ---------- Agua animada (WebGL) ----------
    const lienzoAgua = document.getElementById('agua');
    const gl = lienzoAgua.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
    let dibujarAgua = null;

    if (gl) {
        const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
        // Luz del sol filtrada en el agua: líneas brillantes que se deforman con el tiempo
        const FRAG = [
            'precision mediump float;',
            'uniform vec2 res; uniform float t; uniform vec2 mouse;',
            'float luz(vec2 p, float t){',
            '  float v = 0.0;',
            '  for (int k = 0; k < 3; k++) {',
            '    float fk = float(k);',
            '    vec2 q = p * (1.0 + fk * 0.55) + vec2(t * 0.12 * (fk + 1.0), -t * 0.09 * (fk + 1.0));',
            '    q += 0.65 * vec2(sin(q.y * 1.6 + t * 0.7 + fk), sin(q.x * 1.4 - t * 0.6 + fk * 2.0));',
            '    q += 0.35 * vec2(sin(q.y * 3.1 - t * 0.5), sin(q.x * 2.7 + t * 0.4));',
            '    float w = sin(q.x) * sin(q.y);',
            '    v += pow(1.0 - abs(w), 7.0);',
            '  }',
            '  return v / 3.0;',
            '}',
            'void main(){',
            '  vec2 uv = gl_FragCoord.xy / res;',
            '  vec2 p = (gl_FragCoord.xy - 0.5 * res) / res.y * 3.2;',
            '  p += (mouse - 0.5) * 0.25;',
            '  vec3 hondo = vec3(0.02, 0.15, 0.20);',
            '  vec3 medio = vec3(0.04, 0.33, 0.39);',
            '  vec3 claro = vec3(0.10, 0.52, 0.55);',
            '  vec3 col = mix(hondo, medio, smoothstep(0.0, 0.7, uv.y));',
            '  col = mix(col, claro, smoothstep(0.55, 1.0, uv.y) * 0.6);',
            '  float c = luz(p, t);',
            '  col += vec3(0.55, 0.92, 0.90) * c * (0.25 + 0.55 * uv.y);',
            // rayos de sol suaves desde arriba
            '  float rayos = 0.5 + 0.5 * sin(p.x * 2.2 + sin(t * 0.3) * 1.5 + uv.y * 1.5);',
            '  col += vec3(0.6, 0.9, 0.9) * pow(rayos, 6.0) * uv.y * 0.12;',
            '  col *= 0.85 + 0.15 * smoothstep(0.0, 0.4, uv.y);',
            '  gl_FragColor = vec4(col, 1.0);',
            '}'
        ].join('\n');

        function compilar(tipo, codigo) {
            const s = gl.createShader(tipo);
            gl.shaderSource(s, codigo); gl.compileShader(s);
            return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
        }
        const vs = compilar(gl.VERTEX_SHADER, VERT), fs = compilar(gl.FRAGMENT_SHADER, FRAG);
        if (vs && fs) {
            const prog = gl.createProgram();
            gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
            if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
                gl.useProgram(prog);
                const buf = gl.createBuffer();
                gl.bindBuffer(gl.ARRAY_BUFFER, buf);
                gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
                const loc = gl.getAttribLocation(prog, 'p');
                gl.enableVertexAttribArray(loc);
                gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
                const uRes = gl.getUniformLocation(prog, 'res');
                const uT = gl.getUniformLocation(prog, 't');
                const uMouse = gl.getUniformLocation(prog, 'mouse');
                const raton = { x: 0.5, y: 0.5 };
                // En celular se dibuja a menor resolución para no gastar batería
                const escala = window.innerWidth < 768 ? 0.45 : Math.min(window.devicePixelRatio || 1, 1.5) * 0.6; // el agua cubre toda la pantalla: se dibuja a menor resolución

                function ajustar() {
                    lienzoAgua.width = Math.max(1, Math.floor(lienzoAgua.clientWidth * escala));
                    lienzoAgua.height = Math.max(1, Math.floor(lienzoAgua.clientHeight * escala));
                    gl.viewport(0, 0, lienzoAgua.width, lienzoAgua.height);
                }
                ajustar();
                window.addEventListener('resize', ajustar);
                window.addEventListener('mousemove', function (e) {
                    const r = lienzoAgua.getBoundingClientRect();
                    raton.x = (e.clientX - r.left) / r.width;
                    raton.y = 1 - (e.clientY - r.top) / r.height;
                });

                dibujarAgua = function (seg) {
                    gl.uniform2f(uRes, lienzoAgua.width, lienzoAgua.height);
                    gl.uniform1f(uT, seg);
                    gl.uniform2f(uMouse, raton.x, raton.y);
                    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
                    // El agua es la escena que refracta el vidrio: se avisa al motor en el mismo cuadro
                    if (window.LGRefraction) { LGRefraction.invalidate(lienzoAgua); LGRefraction.renderNow(); }
                };
            }
        }
    }

    // ---------- Burbujas que suben y se apartan del cursor ----------
    const lienzoB = document.getElementById('burbujas');
    const ctx = lienzoB.getContext('2d');
    const burbujas = [];
    const cursor = { x: -999, y: -999 };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function ajustarBurbujas() {
        lienzoB.width = lienzoB.clientWidth * dpr;
        lienzoB.height = lienzoB.clientHeight * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ajustarBurbujas();
    window.addEventListener('resize', ajustarBurbujas);

    const cantidad = window.innerWidth < 768 ? 16 : 34;
    for (let i = 0; i < cantidad; i++) {
        burbujas.push({
            x: Math.random() * lienzoB.clientWidth,
            y: Math.random() * lienzoB.clientHeight,
            r: 1 + Math.random() * 3.2,
            v: 0.15 + Math.random() * 0.45,
            fase: Math.random() * Math.PI * 2,
            dx: 0
        });
    }
    window.addEventListener('mousemove', function (e) {
        const r = lienzoB.getBoundingClientRect();
        cursor.x = e.clientX - r.left; cursor.y = e.clientY - r.top;
    });
    document.addEventListener('mouseleave', function () { cursor.x = cursor.y = -999; });

    function dibujarBurbujas(seg) {
        const w = lienzoB.clientWidth, h = lienzoB.clientHeight;
        ctx.clearRect(0, 0, w, h);
        burbujas.forEach(function (b) {
            b.y -= b.v;
            const ddx = b.x - cursor.x, ddy = b.y - cursor.y, d = Math.hypot(ddx, ddy);
            if (d < 90) b.dx += (ddx / (d || 1)) * (90 - d) * 0.006; // se aparta del cursor
            b.dx *= 0.94;
            b.x += b.dx + Math.sin(seg * 1.2 + b.fase) * 0.25;
            if (b.y < -10) { b.y = h + 10; b.x = Math.random() * w; }
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,255,255,' + (0.08 + b.r * 0.04) + ')';
            ctx.strokeStyle = 'rgba(255,255,255,' + (0.25 + b.r * 0.05) + ')';
            ctx.lineWidth = 0.8;
            ctx.fill(); ctx.stroke();
        });
    }

    // ---------- Bucle de animación (se pausa fuera de pantalla) ----------
    let visible = true, activo = !document.hidden;
    // La escena está fija detrás de toda la página: solo se pausa si la pestaña no está activa
    document.addEventListener('visibilitychange', function () { activo = !document.hidden; });

    if (reducirMovimiento) {
        if (dibujarAgua) dibujarAgua(8.0); // un solo cuadro, sin movimiento
    } else {
        const t0 = performance.now();
        (function bucle(ahora) {
            if (visible && activo) {
                const seg = (ahora - t0) / 1000;
                if (dibujarAgua) dibujarAgua(seg);
                dibujarBurbujas(seg);
            }
            requestAnimationFrame(bucle);
        })(t0);
    }

    // ---------- Confirma con el servidor que la sesión sigue válida ----------
    $.ajax({ type: 'GET', url: '/api/auth/perfil', dataType: 'json' })
        .done(function (d) { if (d.usuario.rol !== sesion.usuario.rol) cerrarSesion(); })
        .fail(function (xhr) { if (xhr.status === 401) cerrarSesion(); });
})();