import { createMap } from './map.js';
import { imageryOptions } from './imagery.js';
import { connectTerrainSettings } from './config.js';
import { buildRecords, fetchLayer, layers, locationText, normalize, relatedRecords } from './records.js';

const element = id => document.getElementById(id);
// Modo proyectos (/earth/?modo=proyectos): vista simplificada que se incrusta en la página de Proyectos.
// Solo muestra proyectos; las zonas se cargan únicamente para ubicarlos en el mapa.
const modoProyectos = new URLSearchParams(location.search).get('modo') === 'proyectos';
if (modoProyectos) document.body.classList.add('earth-modo-proyectos');
const catalog = element('catalog');
const catalogToggle = element('catalog-toggle');
const context = element('context');
const search = element('search');
const province = element('province');
const mobile = matchMedia('(max-width: 760px)');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const themeToggle = element('earth-theme');
const themeKey = 'marviva-earth-theme';
let theme;
try { theme = localStorage.getItem(themeKey) === 'light' ? 'light' : 'dark'; } catch { theme = 'dark'; }
function showTheme() {
  document.body.dataset.earthTheme = theme;
  themeToggle.textContent = theme === 'dark' ? '☀ Claro' : '☾ Oscuro';
}
showTheme();
themeToggle.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  showTheme();
  try { localStorage.setItem(themeKey, theme); } catch {}
});
const pageSize = 30;
const enabled = new Set(modoProyectos ? ['proyectos'] : Object.keys(layers));
const capasACargar = modoProyectos ? ['zonasconservacion', 'proyectos'] : Object.keys(layers);
const layerData = {};
const pending = new Set();
const failed = new Set();
let records = [];
let byLocation = new Map();
let selectedKey;
let selectedFrom;
let map;
let mappedLimit = pageSize;
let unmappedLimit = pageSize;
let lastCount;

const fields = {
  idZona: 'ID de zona', idProyecto: 'ID de proyecto', idActividad: 'ID de actividad',
  idCoordinador: 'ID de coordinador', idResponsable: 'ID de responsable', idUsuario: 'ID de usuario',
  idObservacion: 'ID de observación', idRegistroResiduo: 'ID de registro',
  idReporteCiudadano: 'ID de reporte', idReporteCampo: 'ID de reporte',
  provincia: 'Provincia', tipo: 'Tipo', estado: 'Estado', activa: 'Activa',
  fecha: 'Fecha', fechaInicio: 'Fecha de inicio', fechaFin: 'Fecha de fin',
  fechaRecoleccion: 'Fecha de recolección', objetivos: 'Objetivos',
  cupoMaximo: 'Cupo máximo', especie: 'Especie', cantidad: 'Cantidad',
  cantidadKg: 'Cantidad (kg)', tipoResiduo: 'Tipo de residuo',
  ciudadano: 'Ciudadano', colaborador: 'Colaborador', actividad: 'Actividad',
  tipo_reporte: 'Tipo de reporte'
};

function setCatalog(open) {
  catalog.hidden = !open;
  catalogToggle.setAttribute('aria-expanded', String(open));
  if (open && mobile.matches && !context.hidden) closeContext(false);
}
setCatalog(!mobile.matches);
mobile.addEventListener('change', () => setCatalog(!mobile.matches));
catalogToggle.addEventListener('click', () => setCatalog(catalog.hidden));

function addLayers() {
  for (const [key, config] of Object.entries(layers)) {
    const label = document.createElement('label');
    label.title = config.label;
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = true;
    toggle.setAttribute('aria-label', config.label);
    toggle.addEventListener('change', () => {
      if (toggle.checked) enabled.add(key);
      else enabled.delete(key);
      resetResults();
    });
    const dot = document.createElement('span');
    dot.className = 'earth-dot';
    dot.setAttribute('aria-hidden', 'true');
    dot.style.setProperty('--layer-color', config.color);
    label.append(toggle, dot, config.short);
    element('layers').append(label);
  }
}

// Zonas de la base con ubicación válida, para el selector "Volar a…"
function zonasConPunto() {
  return records.filter(r => r.layer === 'zonasconservacion' && r.point)
    .sort((a, b) => String(a.row.nombre).localeCompare(String(b.row.nombre), 'es'));
}
function llenarVolarA() {
  const volar = element('volar-zona');
  const zonas = zonasConPunto();
  const actual = volar.value;
  volar.replaceChildren(new Option('Volar a…', ''),
    ...zonas.map(z => new Option(z.row.nombre || ('Zona ' + z.row.idZona), String(z.row.idZona))));
  if (zonas.some(z => String(z.row.idZona) === actual)) volar.value = actual;
  volar.disabled = !map || !zonas.length;
  volar.hidden = !zonas.length && !pending.size;
}

function updateProvinces() {
  const current = province.value;
  const values = new Map(['Alajuela', 'Cartago', 'Guanacaste', 'Heredia', 'Limón', 'Puntarenas', 'San José']
    .map(name => [normalize(name), name]));
  for (const record of records) {
    const key = normalize(record.province);
    if (key && !values.has(key)) values.set(key, record.province);
  }
  province.replaceChildren(new Option('Todas las provincias', ''),
    ...[...values].sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([key, name]) => new Option(name, key)));
  if (values.has(current)) province.value = current;
}

function recordButton(record, subtitle) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  const title = document.createElement('strong');
  const category = document.createElement('small');
  title.textContent = record.name;
  category.textContent = subtitle;
  button.type = 'button';
  button.dataset.record = record.key;
  if (selectedKey === record.key) button.setAttribute('aria-current', 'true');
  button.append(title, category);
  button.addEventListener('click', () => selectRecord(record, button));
  item.append(button);
  return item;
}

function renderList(list, more, rows, limit) {
  list.replaceChildren(...rows.slice(0, limit).map(record => recordButton(record, [
    layers[record.layer].short, record.province,
    record.point ? (record.layer === 'zonasconservacion' ? 'Punto exacto registrado' : 'Aproximada por zona') : ''
  ].filter(Boolean).join(' · '))));
  const remaining = rows.length - limit;
  more.hidden = remaining <= 0;
  if (remaining > 0) more.textContent = 'Mostrar ' + Math.min(remaining, pageSize) + ' más';
}

function render() {
  const terms = normalize(search.value).split(/\s+/).filter(Boolean);
  const visible = records.filter(record => enabled.has(record.layer) &&
    (!province.value || normalize(record.province) === province.value) &&
    terms.every(term => record.search.includes(term)));
  const located = [];
  const unlocated = [];
  byLocation = new Map();

  for (const record of visible) {
    if (!record.point) {
      unlocated.push(record);
      continue;
    }
    located.push(record);
    const key = record.point.join(',');
    if (!byLocation.has(key)) byLocation.set(key, { point: record.point, color: layers[record.layer].color, records: [] });
    byLocation.get(key).records.push(record);
  }

  renderList(element('mapped'), element('more-mapped'), located, mappedLimit);
  renderList(element('unmapped'), element('more-unmapped'), unlocated, unmappedLimit);
  element('pending').hidden = !unlocated.length;
  element('pending-label').textContent = 'Pendientes de georreferenciación (' + unlocated.length + ')';
  element('loading').hidden = !pending.size;
  element('retry').hidden = !failed.size || Boolean(pending.size);
  const count = element('count');
  count.hidden = !visible.length && Boolean(pending.size);
  count.textContent = visible.length + (visible.length === 1 ? ' registro' : ' registros');
  if (lastCount !== visible.length && !reduceMotion.matches) {
    count.animate([{ transform: 'scale(.9)', opacity: .5 }, { transform: 'scale(1)', opacity: 1 }], { duration: 230 });
  }
  lastCount = visible.length;

  const messages = [];
  if (pending.size) messages.push('Cargando ' + pending.size + ' de ' + capasACargar.length + ' capas…');
  if (failed.size) messages.push('Sin conexión con: ' + [...failed].map(key => layers[key].label).join(', ') + '.');
  if (!visible.length && !pending.size && failed.size !== capasACargar.length) messages.push('Sin resultados para los filtros seleccionados.');
  element('data-status').textContent = messages.join(' ');
  element('data-status').hidden = !messages.length;

  const selected = records.find(record => record.key === selectedKey);
  if (selected) fillContext(selected);
  map?.setMarkers([...byLocation.values()].map(group => ({
    point: group.point, color: group.color, count: group.records.length, text: group.records[0].name
  })));
  map?.select(selected?.point, selected?.name);
}

function resetResults() {
  mappedLimit = pageSize;
  unmappedLimit = pageSize;
  render();
}
search.addEventListener('input', resetResults);
province.addEventListener('change', resetResults);
for (const [id, next] of [['more-mapped', () => mappedLimit += pageSize], ['more-unmapped', () => unmappedLimit += pageSize]]) {
  element(id).addEventListener('click', event => {
    const list = event.target.previousElementSibling;
    const oldCount = list.children.length;
    next();
    render();
    list.children[oldCount]?.querySelector('button')?.focus();
  });
}

function fieldValue(key, value) {
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (Array.isArray(value)) return value.filter(item => typeof item === 'string').join(' · ');
  if (key.startsWith('fecha') && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10).split('-').reverse().join('/');
  }
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function fillContext(record) {
  element('context-type').textContent = layers[record.layer].label;
  element('context-title').textContent = record.name;
  element('context-description').textContent = record.row.descripcion ?? '';
  const coordinate = record.point?.map(value => value.toFixed(4));
  element('context-location').textContent = locationText(record) +
    (coordinate ? ' · ' + coordinate[1] + '°, ' + coordinate[0] + '°' : '');
  const facts = document.createDocumentFragment();
  for (const [key, label] of Object.entries(fields)) {
    const value = fieldValue(key, key === 'provincia' ? record.province : record.row[key]);
    if (!value) continue;
    const term = document.createElement('dt');
    const definition = document.createElement('dd');
    term.textContent = label;
    definition.textContent = value;
    facts.append(term, definition);
  }
  element('context-fields').replaceChildren(facts);
  const photos = Array.isArray(record.row.fotografias) ? record.row.fotografias : [];
  const photoLinks = document.createElement('ul');
  for (const value of photos) {
    if (typeof value !== 'string' || !/^https?:[/][/]/i.test(value) || !URL.canParse(value)) continue;
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = value;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Fotografía ' + (photoLinks.children.length + 1);
    item.append(link);
    photoLinks.append(item);
  }
  if (photoLinks.children.length) {
    const term = document.createElement('dt');
    const definition = document.createElement('dd');
    term.textContent = 'Fotografías';
    definition.append(photoLinks);
    element('context-fields').append(term, definition);
  }
  const group = record.point && byLocation.get(record.point.join(','));
  const colocated = (group?.records ?? []).filter(item => item.key !== record.key);
  const colocatedKeys = new Set(colocated.map(item => item.key));
  element('at-location').hidden = !colocated.length;
  element('at-location-title').textContent = 'En esta ubicación (' + (colocated.length + 1) + ')';
  element('at-location-items').replaceChildren(...colocated.map(item =>
    recordButton(item, layers[item.layer].short + ' · ' + locationText(item))));
  const related = relatedRecords(record, records).filter(item => !colocatedKeys.has(item.key));
  element('related').hidden = !related.length;
  element('related-items').replaceChildren(...related.map(item => recordButton(item, layers[item.layer].short)));
}

function highlightLists() {
  for (const button of document.querySelectorAll('.earth-records button')) {
    if (button.dataset.record === selectedKey) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }
}

function selectRecord(record, trigger) {
  if (context.hidden || (trigger && !context.contains(trigger))) selectedFrom = trigger;
  selectedKey = record.key;
  fillContext(record);
  if (mobile.matches) setCatalog(false);
  context.hidden = false;
  highlightLists();
  element('context-title').focus({ preventScroll: true });
  context.scrollTop = 0;
  map?.select(record.point, record.name);
  if (record.point) map?.flyTo(record.point);
}

function closeContext(restoreFocus = true) {
  context.hidden = true;
  selectedKey = undefined;
  highlightLists();
  map?.select(null);
  if (!restoreFocus) return;
  if (selectedFrom?.isConnected && !catalog.hidden) selectedFrom.focus();
  else catalogToggle.focus();
}
element('close-context').addEventListener('click', () => closeContext());
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.querySelector('dialog[open]') && !context.hidden) closeContext();
});

async function load(keys) {
  for (const key of keys) {
    failed.delete(key);
    pending.add(key);
  }
  render();
  await Promise.all(keys.map(async key => {
    try {
      layerData[key] = await fetchLayer(key);
    } catch {
      failed.add(key);
    } finally {
      pending.delete(key);
      records = buildRecords(layerData);
      updateProvinces();
      llenarVolarA();
      render();
    }
  }));
}

const baseImagery = element('base-imagery');
const renderProfile = element('render-profile');
baseImagery.replaceChildren(...Object.entries(imageryOptions).map(([key, source]) => new Option(source.label, key)));

function showBase(source, notice = '') {
  const metadata = imageryOptions[source];
  baseImagery.value = source;
  element('base-info').textContent = metadata.note;
  element('base-source').href = metadata.url;
  element('base-opacity-setting').hidden = source === 'esri';
  element('base-error').textContent = notice;
  element('base-error').hidden = !notice;
  element('retry-imagery').hidden = !notice;
}

function connectCartography() {
  const dialog = element('cartography-dialog');
  const button = element('cartography');
  button.disabled = false;
  button.addEventListener('click', () => dialog.showModal());
  element('cartography-close').addEventListener('click', () => dialog.close());
  let saved = null;
  try { saved = localStorage.getItem('marviva-earth-render-profile'); } catch {}
  if ([...renderProfile.options].some(option => option.value === saved)) renderProfile.value = saved;
  map.setProfile(renderProfile.value);
  renderProfile.addEventListener('change', () => {
    map.setProfile(renderProfile.value);
    try { localStorage.setItem('marviva-earth-render-profile', renderProfile.value); } catch {}
  });
  baseImagery.addEventListener('change', () => map.setBase(baseImagery.value));
  element('retry-imagery').addEventListener('click', () => map.retryImagery());
  element('base-opacity').addEventListener('input', event => {
    const value = event.target.valueAsNumber;
    element('base-opacity-value').textContent = value + ' %';
    map.setBaseOpacity(value / 100);
  });
  showBase('esri');
}

const fullscreen = element('fullscreen');
if (document.fullscreenEnabled) {
  fullscreen.hidden = false;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await element('atlas').requestFullscreen();
    } catch {
      fullscreen.title = 'Pantalla completa no disponible';
    }
  });
  document.addEventListener('fullscreenchange', () => {
    fullscreen.setAttribute('aria-label', document.fullscreenElement ? 'Salir de pantalla completa' : 'Activar pantalla completa');
  });
}

element('retry').addEventListener('click', () => load([...failed]));
if (!modoProyectos) addLayers();
else {
  element('catalog-heading').textContent = 'Proyectos';
  element('results-heading').textContent = 'Tocá un proyecto para verlo en el mapa';
  search.placeholder = 'Buscar proyecto o provincia';
  document.querySelector('label[for="search"]').textContent = 'Buscar proyecto';
}
load(capasACargar);
createMap({
  status: message => { element('map-status').textContent = message; },
  baseChanged: showBase,
  imageryFailed: failed => {
    const retry = element('retry-imagery');
    retry.hidden = !failed && element('base-error').hidden;
  },
  qualityChanged: ({ effective, webgl, antialias }) => {
    const label = [...renderProfile.options].find(option => option.value === effective)?.text;
    const adjusted = renderProfile.value !== effective ? ' · Ajuste automático por hardware' : '';
    element('render-info').textContent = label + ' · WebGL ' + webgl + ' · MSAA ' + antialias + '×' + adjusted;
  },
  pick: key => {
    const matches = byLocation.get(key)?.records;
    const record = matches?.find(row => row.key === selectedKey) ?? matches?.[0];
    if (record) selectRecord(record);
  },
  telemetry: (coords, height, heading, ground, pitch) => {
    element('coordinates').textContent = (ground ? 'Cursor ' : 'Cámara ') + (coords || '—');
    element('altitude').textContent = 'Altura ' + height.toLocaleString('es-CR') + ' km';
    element('compass').style.transform = 'rotate(' + -heading + 'deg)';
    element('pitch').hidden = pitch === null;
    element('pitch').textContent = pitch === null ? '' : 'Inclinación ' + pitch + '°';
    const perspective = element('perspective');
    const label = pitch > 76 ? 'Vista cine' : 'Vista aérea';
    if (perspective.textContent !== label) perspective.textContent = label;
    perspective.title = pitch > 76 ? 'Activar perspectiva cinematográfica' : 'Activar vista aérea';
  },
  modeChanged: is2D => {
    const button = element('mode');
    button.textContent = is2D ? '3D' : '2D';
    button.title = 'Cambiar a vista ' + button.textContent;
    button.setAttribute('aria-label', button.title);
    for (const control of document.querySelectorAll('[data-earth-3d]')) control.disabled = is2D;
  }
}).then(view => {
  map = view;
  connectTerrainSettings(map.setTerrainToken);
  connectCartography();
  render();
  const controls = {
    north: map.north, home: map.home, mode: map.toggleMode,
    'zoom-in': () => map.zoom(1), 'zoom-out': () => map.zoom(-1),
    'tilt-down': () => map.adjustView(0, -10), 'tilt-up': () => map.adjustView(0, 10),
    'turn-left': () => map.adjustView(-20, 0), 'turn-right': () => map.adjustView(20, 0),
    perspective: map.togglePerspective,
  };
  const volar = element('volar-zona');
  volar.addEventListener('change', () => {
    const zona = zonasConPunto().find(z => String(z.row.idZona) === volar.value);
    if (!zona) return;
    if (!context.hidden) closeContext(false);
    if (mobile.matches) setCatalog(false);
    map.volarA(zona.point);
  });
  llenarVolarA();
  for (const [id, action] of Object.entries(controls)) {
    const button = element(id);
    button.disabled = false;
    button.addEventListener('click', action);
  }
}).catch(() => {
  element('map-status').textContent = 'Mapa 3D no disponible. Comprueba la conexión y WebGL. El catálogo sigue disponible.';
});
