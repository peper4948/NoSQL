// =====================================================
// glass-init.js — activa Liquid Glass (aproximación web, no el motor de Apple)
// Se carga después de auth.js, Bootstrap y los scripts de /vendor/liquid-glass/.
// - LG.init(): comportamiento de los [data-lg-*] (presión, accesibilidad, respaldo v1).
// - LGRefraction.autoAttach(): refracción WebGL en cada [data-lg-glass] sobre su escena
//   ([data-lg-backdrop-source]). Si no hay WebGL2 o el usuario pidió menos transparencia,
//   cada superficie queda con el material de respaldo (.lg-glass).
// =====================================================
$(function () {
    if (!window.LG || !window.LGRefraction) return;
    LG.init();
    LGRefraction.autoAttach(document);

    // Si cambian las preferencias de accesibilidad del sistema, se vuelve a evaluar
    ['(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)', '(prefers-reduced-motion: reduce)']
        .forEach(function (q) {
            const mq = window.matchMedia(q);
            if (mq.addEventListener) mq.addEventListener('change', function () { LGRefraction.refresh(); });
        });
});
