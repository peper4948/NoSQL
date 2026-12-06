import { createIgnLayers, imageryOptions } from './imagery.js';

const cesiumBuild = 'https://cdn.jsdelivr.net/npm/cesium@1.138.0/Build/Cesium/';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
// Incluye la Isla del Coco y el territorio continental.
const nationalBounds = [-87.45, 4.9, -82.15, 11.65];
const golfoDulce = [-83.26, 8.63]; // Punto de mira dentro del golfo, al noroeste de su boca.
const cinematicPitch = -35;

const rendering = {
  rendimiento: { error: 2.8, compactError: 3.2, pixels: 1050000, compactPixels: 820000, dpr: 1.05, aa: 1, cache: 75, descendants: 12 },
  equilibrado: { error: 1.65, compactError: 2.15, pixels: 1950000, compactPixels: 1150000, dpr: 1.45, aa: 2, cache: 115, descendants: 20 },
  ultra: { error: 1.12, compactError: 1.65, pixels: 3400000, compactPixels: 1500000, dpr: 1.9, aa: 4, cache: 165, descendants: 20 }
};

function loadCesium() {
  window.CESIUM_BASE_URL = cesiumBuild;
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = cesiumBuild + 'Cesium.js';
    script.onload = () => window.Cesium ? resolve(window.Cesium) : reject(new Error('Biblioteca no disponible'));
    script.onerror = reject;
    document.head.append(script);
  });
}

export async function createMap({ status, pick, telemetry, modeChanged, qualityChanged, baseChanged, imageryFailed }) {
  const C = await loadCesium();
  const ellipsoid = new C.EllipsoidTerrainProvider();
  const widget = new C.CesiumWidget('map', {
    baseLayer: false,
    terrainProvider: ellipsoid,
    useBrowserRecommendedResolution: false,
    requestRenderMode: true,
    maximumRenderTimeChange: Infinity,
    clock: new C.Clock({
      currentTime: C.JulianDate.fromIso8601('2026-03-20T14:50:00Z'),
      shouldAnimate: false
    })
  });
  const { scene, camera } = widget;
  const national = C.Rectangle.fromDegrees(...nationalBounds);
  const nationalSphere = C.BoundingSphere.fromRectangle3D(national);
  const compact = matchMedia('(pointer: coarse), (max-width: 760px)');
  const duration = seconds => reducedMotion.matches ? 0 : seconds;
  const neutral = C.Color.fromCssColorString('#133346');
  const ink = C.Color.fromCssColorString('#09232d');
  const white = C.Color.WHITE;
  const points = scene.primitives.add(new C.PointPrimitiveCollection());
  const labels = scene.primitives.add(new C.LabelCollection({ scene }));
  const labelDistance = new C.DistanceDisplayCondition(0, 70000);
  const markers = new Map();
  let selectedCoordinate = null;
  let selectedTitle = '';
  let esriLayer;
  let esriLoading = false;
  let esriWarning = false;
  let imageryStatus = 'Cargando imágenes satelitales…';
  let imageryPending = false;
  let selectedBase = 'esri';
  let photographicOpacity = 1;
  let ignLayers = [];
  let ignTileWarning = false;
  let terrainStatus = 'Sin relieve · configura Cesium ion';
  let terrainAttempt = 0;
  let stopTerrainErrors;
  let currentProfile = 'equilibrado';
  const gl = scene.canvas.getContext('webgl2');
  const samples = gl?.getParameter(gl.MAX_SAMPLES) ?? 1;
  const limited = (navigator.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4 ||
    (gl?.getParameter(gl.MAX_TEXTURE_SIZE) ?? 4096) < 8192;
  const sayStatus = () => {
    const base = selectedBase === 'esri' ? '' : imageryOptions[selectedBase].label + ' · ';
    const warning = ignTileWarning ? ' · Respaldo parcial de Esri' : '';
    status(base + imageryStatus + warning + (imageryPending ? ' · Cargando detalle…' : '') + ' · ' + terrainStatus);
  };

  scene.globe.baseColor = neutral;
  scene.globe.dynamicAtmosphereLightingFromSun = true;
  scene.globe.lambertDiffuseMultiplier = 1.12;
  scene.globe.showSkirts = true;
  scene.globe.showWaterEffect = false;
  scene.verticalExaggeration = 1.12;
  scene.screenSpaceCameraController.minimumZoomDistance = 100;
  scene.screenSpaceCameraController.maximumZoomDistance = 20000000;
  function updateQuality() {
    const effective = limited && currentProfile === 'ultra' ? 'equilibrado' : currentProfile;
    const profile = rendering[effective];
    const { clientWidth, clientHeight } = scene.canvas;
    const pixelRatio = window.devicePixelRatio || 1;
    const budget = compact.matches ? profile.compactPixels : profile.pixels;
    const ratio = Math.min(pixelRatio, profile.dpr, compact.matches ? 1.45 : Infinity,
      Math.sqrt(budget / Math.max(1, clientWidth * clientHeight)));
    const scale = ratio / pixelRatio;
    if (widget.resolutionScale !== scale) widget.resolutionScale = scale;
    scene.globe.maximumScreenSpaceError = compact.matches ? profile.compactError : profile.error;
    scene.globe.tileCacheSize = compact.matches ? Math.min(profile.cache, 110) : profile.cache;
    scene.globe.loadingDescendantLimit = profile.descendants;
    scene.globe.showWaterEffect = scene.terrainProvider !== ellipsoid && effective !== 'rendimiento';
    const antialias = Math.min(samples, compact.matches ? Math.min(2, profile.aa) : profile.aa);
    scene.msaaSamples = antialias;
    qualityChanged?.({ effective, limited, webgl: gl ? 2 : 1, antialias });
    scene.requestRender();
  }

  function setProfile(profile) {
    currentProfile = Object.hasOwn(rendering, profile) ? profile : 'equilibrado';
    updateQuality();
  }

  updateQuality();
  new ResizeObserver(updateQuality).observe(widget.container);
  compact.addEventListener('change', updateQuality);

  showNational(0);
  sayStatus();

  async function loadEsri() {
    if (esriLoading) return;
    esriLoading = true;
    imageryStatus = 'Cargando imágenes satelitales…';
    esriWarning = false;
    imageryFailed?.(false);
    sayStatus();
    try {
      const provider = await C.ArcGisMapServerImageryProvider.fromUrl(imageryOptions.esri.url, {
        enablePickFeatures: false,
        credit: 'Esri World Imagery'
      });
      if (esriLayer) widget.imageryLayers.remove(esriLayer);
      esriLayer = new C.ImageryLayer(provider, {
        saturation: 1.035,
        contrast: 1.035,
        gamma: 1.12,
        maximumAnisotropy: compact.matches ? 6 : 16
      });
      widget.imageryLayers.add(esriLayer, 0);
      imageryStatus = 'Satélite · Esri';
      provider.errorEvent.addEventListener(() => {
        if (esriWarning || esriLayer.imageryProvider !== provider) return;
        esriWarning = true;
        imageryStatus = 'Algunas teselas satelitales no están disponibles';
        imageryFailed?.(true);
        sayStatus();
      });
      scene.requestRender();
    } catch {
      esriWarning = true;
      imageryStatus = 'Imágenes satelitales no disponibles';
      imageryFailed?.(true);
    } finally {
      esriLoading = false;
      sayStatus();
    }
  }
  loadEsri();

  function retryImagery() {
    if (ignTileWarning) setBase(selectedBase);
    if (esriWarning) loadEsri();
  }

  function setBase(source, notice = '') {
    if (!Object.hasOwn(imageryOptions, source)) return;
    for (const layer of ignLayers) widget.imageryLayers.remove(layer);
    ignLayers = [];
    ignTileWarning = false;
    selectedBase = source;
    if (source !== 'esri') {
      try {
        for (const { provider, minimumTerrainLevel } of createIgnLayers(C, source)) {
          const layer = new C.ImageryLayer(provider, { minimumTerrainLevel, alpha: photographicOpacity });
          provider.errorEvent.addEventListener(() => {
            if (ignTileWarning || !ignLayers.includes(layer)) return;
            ignTileWarning = true;
            baseChanged?.(selectedBase, 'Algunas teselas del IGN no se pudieron cargar. Esri cubre esos sectores.');
            sayStatus();
          });
          widget.imageryLayers.add(layer);
          ignLayers.push(layer);
        }
      } catch {
        setBase('esri', 'No se pudo abrir el servicio del IGN. Se mantuvo Esri.');
        return;
      }
    }
    baseChanged?.(selectedBase, notice);
    imageryFailed?.(esriWarning);
    sayStatus();
    scene.requestRender();
  }

  function setBaseOpacity(opacity) {
    photographicOpacity = C.Math.clamp(opacity, 0, 1);
    for (const layer of ignLayers) layer.alpha = photographicOpacity;
    scene.requestRender();
  }

  function displayTerrain(provider) {
    stopTerrainErrors?.();
    stopTerrainErrors = undefined;
    scene.terrainProvider = provider;
    scene.globe.enableLighting = provider !== ellipsoid;
    updateQuality();
    if (provider !== ellipsoid) {
      stopTerrainErrors = provider.errorEvent.addEventListener(() => {
        terrainStatus = 'Relieve real ×1,12 · algunas teselas no disponibles';
        sayStatus();
      });
    }
    scene.requestRender();
  }

  async function setTerrainToken(token) {
    const attempt = ++terrainAttempt;
    if (!token) {
      displayTerrain(ellipsoid);
      terrainStatus = 'Sin relieve · configura Cesium ion';
      sayStatus();
      return true;
    }

    terrainStatus = 'Verificando relieve de Costa Rica…';
    sayStatus();
    try {
      const resource = await C.IonResource.fromAssetId(1, { accessToken: token });
      const provider = await C.CesiumTerrainProvider.fromUrl(resource, {
        requestVertexNormals: true,
        requestWaterMask: true
      });
      // A real mesh sample near Irazú confirms the token can read elevation data in Costa Rica.
      const [sample] = await C.sampleTerrain(provider, 10, [C.Cartographic.fromDegrees(-83.852, 9.979)], true);
      if (!Number.isFinite(sample.height) || sample.height <= 0) throw new Error('Muestra de relieve no válida');
      if (attempt !== terrainAttempt) return false;

      displayTerrain(provider);
      terrainStatus = 'Relieve real ×1,12 · Cesium ion';
      sayStatus();
      return true;
    } catch {
      if (attempt === terrainAttempt) {
        terrainStatus = scene.terrainProvider === ellipsoid
          ? 'Sin relieve · verifica el token de Cesium ion'
          : 'Relieve activo · verifica el nuevo token';
        sayStatus();
      }
      return false;
    }
  }

  function surfacePosition(point) {
    const location = C.Cartographic.fromDegrees(...point);
    location.height = (scene.globe.getHeight(location) ?? 0) + 20;
    return C.Cartographic.toCartesian(location);
  }

  scene.globe.tileLoadProgressEvent.addEventListener(remaining => {
    const loading = remaining > 0;
    if (loading !== imageryPending) {
      imageryPending = loading;
      sayStatus();
    }
    if (loading) return;
    for (const marker of markers.values()) {
      const position = surfacePosition(marker.point);
      marker.dot.position = position;
      marker.label.position = position;
    }
    scene.requestRender();
  });

  function styleMarker(key, marker) {
    const active = selectedCoordinate === key;
    marker.dot.pixelSize = active ? 19 : marker.count > 1 ? 13 : 10;
    marker.dot.outlineWidth = active ? 3 : 2;
    marker.dot.outlineColor = active ? white : ink;
    marker.label.distanceDisplayCondition = active || marker.count > 1 ? undefined : labelDistance;
    marker.label.text = active ? selectedTitle || marker.title
      : marker.count > 1 ? String(marker.count) : marker.title;
  }

  function setMarkers(groups) {
    const visible = new Set();
    for (const group of groups) {
      const key = group.point.join(',');
      visible.add(key);
      let marker = markers.get(key);
      if (!marker) {
        const id = { coordinate: key };
        const position = surfacePosition(group.point);
        const dot = points.add({ id, position, disableDepthTestDistance: Number.POSITIVE_INFINITY });
        const label = labels.add({
          id, position, font: '600 12px system-ui', fillColor: white,
          showBackground: true, backgroundColor: ink.withAlpha(.84),
          horizontalOrigin: C.HorizontalOrigin.CENTER, verticalOrigin: C.VerticalOrigin.BOTTOM,
          pixelOffset: new C.Cartesian2(0, -12),
          disableDepthTestDistance: Number.POSITIVE_INFINITY
        });
        marker = { dot, label, point: group.point };
        markers.set(key, marker);
      }
      marker.count = group.count;
      marker.title = group.text;
      marker.dot.color = C.Color.fromCssColorString(group.color);
      styleMarker(key, marker);
    }
    for (const [key, marker] of markers) {
      if (!visible.has(key)) {
        points.remove(marker.dot);
        labels.remove(marker.label);
        markers.delete(key);
      }
    }
    scene.requestRender();
  }

  function select(point, title = '') {
    const previous = selectedCoordinate;
    selectedCoordinate = point?.join(',') ?? null;
    selectedTitle = title;
    if (markers.has(previous) && previous !== selectedCoordinate) styleMarker(previous, markers.get(previous));
    if (markers.has(selectedCoordinate)) styleMarker(selectedCoordinate, markers.get(selectedCoordinate));
    scene.requestRender();
  }

  function orbit(target, heading, pitch, range, seconds) {
    const frame = C.Transforms.eastNorthUpToFixedFrame(target);
    const turn = C.Math.toRadians(heading);
    const sinHeading = Math.sin(turn);
    const cosHeading = Math.cos(turn);
    const destination = new C.Cartesian3();
    const direction = new C.Cartesian3();
    const ellipsoid = scene.globe.ellipsoid;

    // Solve the angle at the camera, where the local horizon differs from the
    // horizon at the target by several degrees on a country-scale shot.
    let low = 0;
    let high = Math.PI / 2;
    for (let i = 0; i < 14; i++) {
      const elevation = (low + high) / 2;
      const horizontal = range * Math.cos(elevation);
      const offset = new C.Cartesian3(-horizontal * sinHeading, -horizontal * cosHeading,
        range * Math.sin(elevation));
      C.Matrix4.multiplyByPoint(frame, offset, destination);
      C.Cartesian3.normalize(C.Cartesian3.subtract(target, destination, direction), direction);
      const zenith = ellipsoid.geodeticSurfaceNormal(destination);
      const localPitch = C.Math.toDegrees(Math.asin(C.Math.clamp(C.Cartesian3.dot(direction, zenith), -1, 1)));
      if (localPitch > pitch) low = elevation;
      else high = elevation;
    }
    const right = C.Matrix4.multiplyByPointAsVector(frame, new C.Cartesian3(cosHeading, -sinHeading, 0),
      new C.Cartesian3());
    const up = C.Cartesian3.normalize(C.Cartesian3.cross(right, direction, new C.Cartesian3()), new C.Cartesian3());
    camera.flyTo({
      destination,
      orientation: { direction, up },
      duration: duration(seconds),
      easingFunction: C.EasingFunction.SINUSOIDAL_IN_OUT
    });
    scene.requestRender();
  }

  function showNational(seconds) {
    if (scene.mode === C.SceneMode.SCENE2D) {
      camera.flyTo({ destination: national, duration: duration(seconds) });
      return;
    }
    const halfFov = Math.min(camera.frustum.fovy, camera.frustum.fov) / 2;
    const range = nationalSphere.radius * 1.04 / Math.sin(halfFov);
    orbit(surfacePosition([-84.65, 8.55]), -20, cinematicPitch, range, seconds);
  }

  function currentFocus() {
    const { clientWidth, clientHeight } = scene.canvas;
    const center = new C.Cartesian2(clientWidth / 2, clientHeight / 2);
    const ray = camera.getPickRay(center);
    const target = scene.globe.pick(ray, scene) ?? camera.pickEllipsoid(center) ??
      surfacePosition([C.Math.toDegrees(camera.positionCartographic.longitude),
        C.Math.toDegrees(camera.positionCartographic.latitude)]);
    return {
      target,
      heading: C.Math.toDegrees(camera.heading),
      pitch: C.Math.toDegrees(camera.pitch),
      range: C.Math.clamp(C.Cartesian3.distance(camera.positionWC, target), 450, 8500000)
    };
  }

  function adjustView(headingDelta, pitchDelta) {
    if (scene.mode !== C.SceneMode.SCENE3D) return;
    const { target, heading, pitch, range } = currentFocus();
    orbit(target, heading + headingDelta, C.Math.clamp(pitch + pitchDelta, -89, -16), range, .42);
  }

  function flyTo(point) {
    if (scene.mode === C.SceneMode.MORPHING) scene.completeMorph();
    if (scene.mode === C.SceneMode.SCENE2D) {
      const [longitude, latitude] = point;
      camera.flyTo({
        destination: C.Rectangle.fromDegrees(longitude - .17, latitude - .14, longitude + .17, latitude + .14),
        duration: duration(1.05)
      });
      return;
    }
    const pitch = C.Math.toDegrees(camera.pitch) < -76 ? -89 : cinematicPitch;
    orbit(surfacePosition(point), 30, pitch, 23500, 2.15);
  }

  let pointer;
  let lastHeading;
  let lastAltitude;
  let lastCoords;
  let lastPitch;
  function updateTelemetry() {
    const ray = pointer && camera.getPickRay(pointer);
    const ground = ray && scene.globe.pick(ray, scene);
    const location = ground ? C.Cartographic.fromCartesian(ground) : camera.positionCartographic;
    const coords = location && [C.Math.toDegrees(location.latitude), C.Math.toDegrees(location.longitude)]
      .map(value => value.toFixed(4) + '°').join(' / ');
    const altitude = Math.round(camera.positionCartographic.height / 100) / 10;
    const heading = Math.round(C.Math.toDegrees(camera.heading));
    const pitch = scene.mode === C.SceneMode.SCENE3D ? Math.round(-C.Math.toDegrees(camera.pitch)) : null;
    if (coords !== lastCoords || altitude !== lastAltitude || heading !== lastHeading || pitch !== lastPitch) {
      telemetry(coords, altitude, heading, Boolean(ground), pitch);
      lastPitch = pitch;
      lastCoords = coords;
      lastAltitude = altitude;
      lastHeading = heading;
    }
  }

  const handler = new C.ScreenSpaceEventHandler(scene.canvas);
  handler.setInputAction(({ position }) => {
    const target = scene.pick(position)?.id?.coordinate;
    if (target) pick(target);
  }, C.ScreenSpaceEventType.LEFT_CLICK);
  handler.setInputAction(({ endPosition }) => {
    pointer = C.Cartesian2.clone(endPosition, pointer);
    scene.requestRender();
  }, C.ScreenSpaceEventType.MOUSE_MOVE);
  scene.canvas.addEventListener('pointerleave', () => {
    pointer = undefined;
    scene.requestRender();
  });
  scene.postRender.addEventListener(updateTelemetry);
  scene.morphComplete.addEventListener(() => modeChanged(scene.mode === C.SceneMode.SCENE2D));
  updateTelemetry();

  return {
    setMarkers, select, flyTo, setTerrainToken, setProfile, setBase, setBaseOpacity, retryImagery,
    home() {
      if (scene.mode === C.SceneMode.MORPHING) scene.completeMorph();
      showNational(1.75);
    },
    adjustView,
    togglePerspective() {
      if (scene.mode !== C.SceneMode.SCENE3D) return;
      const { target, heading, pitch, range } = currentFocus();
      orbit(target, heading, pitch < -76 ? cinematicPitch : -89, range, .85);
    },
    showGolfoDulce() {
      if (scene.mode === C.SceneMode.MORPHING) scene.completeMorph();
      if (scene.mode !== C.SceneMode.SCENE3D) scene.morphTo3D(0);
      orbit(surfacePosition(golfoDulce), -30, -24, 24000, 2.5);
    },
    north() {
      if (scene.mode === C.SceneMode.MORPHING) scene.completeMorph();
      if (scene.mode === C.SceneMode.SCENE3D) {
        camera.flyTo({ destination: C.Cartesian3.clone(camera.positionWC),
          orientation: { heading: 0, pitch: camera.pitch, roll: 0 }, duration: duration(.6) });
      } else {
        camera.setView({ orientation: { heading: 0, pitch: -C.Math.PI_OVER_TWO, roll: 0 } });
      }
      scene.requestRender();
    },
    zoom(direction) {
      const distance = Math.max(200, camera.positionCartographic.height * .22);
      if (direction > 0) camera.zoomIn(distance);
      else camera.zoomOut(distance);
      scene.requestRender();
    },
    toggleMode() {
      if (scene.mode === C.SceneMode.MORPHING) return;
      if (scene.mode === C.SceneMode.SCENE2D) scene.morphTo3D(duration(.85));
      else scene.morphTo2D(duration(.85));
    }
  };
}
