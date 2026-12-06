// Each key corresponds to an existing collection GET route.
export const layers = {
  zonasconservacion: { label: 'Zonas de conservación', short: 'Zonas', color: '#74f2c0', id: 'idZona', title: 'nombre', empty: 'No se encontraron zonas de conservación' },
  proyectos: { label: 'Proyectos', short: 'Proyectos', color: '#6dc9ff', id: 'idProyecto', title: 'nombre', empty: 'No se encontraron proyectos' },
  actividades: { label: 'Actividades', short: 'Actividades', color: '#f9cf72', id: 'idActividad', title: 'nombre', empty: 'No se encontraron actividades' },
  observacionesespecies: { label: 'Observaciones de especies', short: 'Especies', color: '#d7b9ff', id: 'idObservacion', title: 'especie', empty: 'No se encontraron observaciones' },
  registrosresiduos: { label: 'Registros de residuos', short: 'Residuos', color: '#ffb380', id: 'idRegistroResiduo', title: 'tipoResiduo', empty: 'No se encontraron registros de residuos' },
  reportesciudadanos: { label: 'Reportes ciudadanos', short: 'R. ciudadanos', color: '#ffaabf', id: 'idReporteCiudadano', title: 'tipo_reporte' },
  reportescampo: { label: 'Reportes de campo', short: 'R. de campo', color: '#b2e1f6', id: 'idReporteCampo', title: 'actividad' }
};

export function normalize(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

// Sesión de MarViva (la guarda el login en localStorage). La API exige el token.
function readSession() {
  try {
    const session = JSON.parse(localStorage.getItem('marviva_sesion'));
    if (!session?.token) return null;
    const payload = JSON.parse(atob(session.token.split('.')[1]));
    return payload.exp * 1000 > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export async function fetchLayer(key) {
  const session = readSession();
  if (!session) {
    window.location.replace('/login.html?volver=' + encodeURIComponent('/earth/'));
    return [];
  }
  // Capas de módulos a los que el rol no tiene acceso: se dejan vacías sin pedirlas
  if (Array.isArray(session.modulos) && !session.modulos.includes(key)) return [];

  const response = await fetch('/api/' + key, {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: 'Bearer ' + session.token },
    signal: AbortSignal.timeout(12000)
  });
  if (response.status === 401) {
    window.location.replace('/login.html?volver=' + encodeURIComponent('/earth/'));
    return [];
  }
  if (response.status === 403) return [];
  const body = await response.json();
  if (response.status === 404 && body?.mensaje === layers[key].empty && layers[key].empty) return [];
  if (!response.ok || !Array.isArray(body)) throw new Error('Respuesta inesperada de la API');
  return body.filter(row => row && typeof row === 'object' && !Array.isArray(row));
}

function point(geometry) {
  if (geometry?.type !== 'Point' || !Array.isArray(geometry.coordinates)) return null;
  const [longitude, latitude] = geometry.coordinates;
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) ||
      Math.abs(longitude) > 180 || Math.abs(latitude) > 90) return null;
  return [longitude, latitude];
}

function id(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim()) && Number.isSafeInteger(Number(value))) return String(Number(value));
  return null;
}

function indexById(rows, field) {
  const byId = new Map();
  for (const row of rows) {
    const key = id(row[field]);
    if (key !== null) byId.set(key, byId.has(key) ? null : row);
  }
  return byId;
}

export function buildRecords(data) {
  const zones = indexById(data.zonasconservacion ?? [], 'idZona');
  const projects = indexById(data.proyectos ?? [], 'idProyecto');
  const activities = indexById(data.actividades ?? [], 'idActividad');
  return Object.entries(layers).flatMap(([layer, config]) => (data[layer] ?? []).map((row, position) => {
    const isZone = layer === 'zonasconservacion';
    const activity = layer === 'actividades' ? row : activities.get(id(row.idActividad));
    const project = layer === 'proyectos' ? row : projects.get(id(row.idProyecto ?? activity?.idProyecto));
    const zoneKey = id(row.idZona ?? activity?.idZona ?? project?.idZona);
    const zone = isZone ? row : zones.get(zoneKey);
    const province = row.provincia || zone?.provincia || project?.provincia || '';
    const name = row[config.title] || config.label + ' · ' + (row[config.id] ?? 'Registro');
    return {
      key: layer + ':' + String(row._id ?? row[config.id] ?? position),
      layer,
      row,
      name,
      zone,
      project,
      activity,
      point: point(zone?.ubicacion),
      province,
      search: normalize([name, row.descripcion, province, row.tipo, row.estado, row[config.id], zone?.nombre, zone?.provincia, project?.nombre].join(' '))
    };
  }));
}

export function locationText(record) {
  if (!record.point) return 'Pendiente de georreferenciación';
  if (record.layer === 'zonasconservacion') return 'Ubicación exacta del punto registrado';
  return 'Ubicación aproximada · ' + (record.zone.nombre || 'Zona de conservación');
}

export function relatedRecords(current, records) {
  return records.filter(record => record !== current && (
    (current.zone && current.zone === record.zone) ||
    (current.project && current.project === record.project) ||
    (current.activity && current.activity === record.activity)
  ));
}
