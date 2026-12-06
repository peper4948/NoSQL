// =====================================================
// escena-agua.js — Fondo de agua animada (WebGL) + burbujas, reutilizable.
// Requiere en la página:
//   <div class="escena-fondo"><canvas id="agua" data-lg-backdrop-source data-lg-dynamic></canvas>
//   <canvas id="burbujas"></canvas><div class="velo-escena"></div></div>
// El agua es la escena que refracta el vidrio líquido del menú.
// =====================================================
(function () {
    if (!document.getElementById('agua')) return;
    const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

})();
