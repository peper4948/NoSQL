const snit = 'https://geos1.snitcr.go.cr/';
const wmts = snit + 'Ortofoto2017/wmts';
const ignCredit = 'Instituto Geográfico Nacional · Registro Nacional de Costa Rica · SNIT';

export const imageryOptions = {
  esri: { label: 'Esri World Imagery', note: 'Mosaico mundial. Las fechas y la resolución varían por zona.',
    url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer' },
  ign5: { label: 'IGN 1:5.000', note: 'Ortofotos 2014–2017. Incluye las capas insulares del Coco y del Caño. Esri cubre las áreas sin imagen.',
    url: 'https://www.snitcr.go.cr/ico_servicios_ogc_info?k=bm9kbzo6NDM=&nombre=Ortofoto%202014-2017%205k' },
  ign1: { label: 'IGN 1:1.000', note: 'Ortofotos 2015–2018 con cobertura localizada. Acércate a un área cubierta para ver el detalle. Esri cubre las áreas sin imagen.',
    url: 'https://www.snitcr.go.cr/ico_servicios_ogc_info?k=bm9kbzo6NjA=&nombre=Ortofoto%202015-2018%201k' }
};

export function createIgnLayers(C, source) {
  const tilingScheme = new C.WebMercatorTilingScheme();
  const maximumLevel = 20;
  const credit = new C.Credit(ignCredit, true);

  function wms(path, layers, extent, minimumTerrainLevel) {
    return {
      provider: new C.WebMapServiceImageryProvider({
        url: snit + path + '/wms',
        layers,
        parameters: { version: '1.1.1', format: 'image/png', transparent: true },
        enablePickFeatures: false,
        tilingScheme,
        maximumLevel,
        rectangle: C.Rectangle.fromDegrees(...extent),
        credit
      }),
      minimumTerrainLevel
    };
  }

  if (source === 'ign1') {
    return [wms('Ortofoto1k', 'ortofoto2017_1000', [-86.5515, 2.20776, -81.3771, 11.7816], 8)];
  }

  const mainland = new C.WebMapTileServiceImageryProvider({
    url: wmts,
    layer: 'ortofoto2017_5000_altaresolucion',
    format: 'image/png',
    style: '_empty',
    tileMatrixSetID: 'EPSG:3857',
    tileMatrixLabels: Array.from({ length: maximumLevel + 1 }, (_, level) => 'EPSG:3857:' + level),
    tilingScheme,
    maximumLevel,
    rectangle: C.Rectangle.fromDegrees(-86.2, 7.95, -82.5421, 11.2378),
    credit
  });
  // WMS can return transparent imagery beyond the islands' actual raster footprint.
  return [
    { provider: mainland, minimumTerrainLevel: 5 },
    wms('Ortofoto2017', 'isladelcoco', [-87.19, 5.46, -87.00, 5.63], 5),
    wms('Ortofoto2017', 'isladelcanno', [-83.97, 8.63, -83.77, 8.79], 5)
  ];
}
