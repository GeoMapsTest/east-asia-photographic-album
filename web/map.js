/* OpenLayers and ol-mapbox-style are loaded from relative ./assets/ files. */
'use strict';

async function startAtlas() {
  // Browser fetch requests for our relative data and style files need HTTP.
  if (window.location.protocol === 'file:') {
    const message = 'Start the local server in notebook Step 8, then open the HTTP link in Step 9. '
      + 'Opening index.html as a file prevents the map data and style from loading.';
    const notice = document.getElementById('map-notice');
    notice.textContent = message;
    notice.hidden = false;
    document.getElementById('counts').textContent = 'Local HTTP server required. ' + message;
    document.querySelector('.map-legend').hidden = true;
    document.querySelectorAll('button, input, select').forEach(control => { control.disabled = true; });
    return; // Do not send tile requests from a file:// page.
  }

  const REGION = [72, 17, 142, 55]; // west, south, east, north in WGS84 degrees
  const popupElement = document.getElementById('popup');
  const popupBody = document.getElementById('popup-body');
  const popup = new ol.Overlay({
    element: popupElement,
    positioning: 'bottom-center',
    offset: [0, -15],
    stopEvent: true,
    autoPan: {margin: 20, animation: {duration: 200}},
  });

  const basemap = new ol.layer.Group();
  const view = new ol.View({center: ol.proj.fromLonLat([109, 35]), zoom: 4, minZoom: 2, maxZoom: 18});
  const map = new ol.Map({
    target: 'map',
    layers: [basemap],
    overlays: [popup],
    controls: [new ol.control.Zoom(), new ol.control.Attribution({collapsible: false}), new ol.control.ScaleLine()],
    view,
  });
  function regionalView() {
    view.fit(ol.proj.transformExtent(REGION, 'EPSG:4326', 'EPSG:3857'), {
      size: map.getSize(), padding: [40, 30, 35, 30], duration: 0,
    });
  }
  regionalView();
  document.getElementById('regional-view').addEventListener('click', regionalView);
  function basemapNotice(message) {
    const notice = document.getElementById('map-notice');
    notice.textContent = message;
    notice.hidden = false;
  }
  async function loadEnglishBasemap() {
    try {
      const response = await fetch('./assets/openfreemap-positron.json');
      if (!response.ok) throw new Error('Basemap style file is missing.');
      const style = await response.json();
      // Prefer English names; use a romanized name when English is unavailable.
      // Keep route numbers and other labels that do not contain a place name.
      const englishName = ['coalesce', ['get', 'name:en'], ['get', 'name_en'],
        ['get', 'name:latin'], ['get', 'name'], ''];
      for (const layer of style.layers) {
        const layout = layer.layout;
        if (!layout || !layout['text-field']) continue;
        if (JSON.stringify(layout['text-field']).includes('name')) layout['text-field'] = englishName;
        // Use a system font; no third-party font download is needed.
        layout['text-font'] = ['Arial'];
      }
      await olms.apply(basemap, style, {webfonts: false});
      olms.applyBackground(map, style);
      const attribution = '<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> '
        + '© <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> '
        + '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>';
      basemap.getLayers().forEach(layer => {
        const source = layer.getSource();
        if (!source) return;
        source.setAttributions(attribution);
        source.on('tileloaderror', () => basemapNotice(
          'Some OpenFreeMap tiles could not load. Check your internet connection. Entry markers and photograph popups still work.'
        ));
      });
    } catch (error) {
      console.error('Basemap:', error);
      basemapNotice('The English basemap could not load. Check the local assets folder and your internet connection. Entry markers and photograph popups still work.');
    }
  }
  // Data and record cards can load even when the remote basemap is unavailable.
  const basemapReady = loadEnglishBasemap();

  // Python has parsed the quoted CSV fields and combined the location features.
  const [featureResponse, catalogueResponse] = await Promise.all([
    fetch('./data/entries.geojson'), fetch('./data/catalogue.json'),
  ]);
  if (!featureResponse.ok || !catalogueResponse.ok) throw new Error('Map data not found. Run the CSV conversion cell and serve the web folder.');
  const [featureCollection, catalogue] = await Promise.all([featureResponse.json(), catalogueResponse.json()]);
  const allFeatures = new ol.format.GeoJSON().readFeatures(featureCollection, {
    dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857',
  });
  const byId = new Map(allFeatures.map(feature => [String(feature.getId()), feature]));
  const vectorSource = new ol.source.Vector({features: allFeatures});
  const clusterSource = new ol.source.Cluster({distance: 34, minDistance: 12, source: vectorSource});
  const styles = new Map();
  const markers = new ol.layer.Vector({
    source: clusterSource,
    style(cluster) {
      const size = cluster.get('features').length;
      if (!styles.has(size)) styles.set(size, new ol.style.Style({
        image: new ol.style.Circle({
          radius: size > 1 ? 15 : 7,
          fill: new ol.style.Fill({color: '#821e1a'}),
          stroke: new ol.style.Stroke({color: '#fffaf0', width: 2}),
        }),
        text: size > 1 ? new ol.style.Text({text: String(size), fill: new ol.style.Fill({color: '#fffaf0'}), font: 'bold 12px Arial'}) : undefined,
      }));
      return styles.get(size);
    },
  });
  map.addLayer(markers);

  document.getElementById('counts').textContent = `${catalogue.total} entries · ${catalogue.mapped} mapped · ${catalogue.unspecified} unspecified`;
  const fitEntries = () => {
    if (vectorSource.getFeatures().length) view.fit(vectorSource.getExtent(), {
      size: map.getSize(), padding: [70, 60, 50, 60], maxZoom: 10, duration: 250,
    });
  };
  document.getElementById('fit-entries').addEventListener('click', fitEntries);

  // Build content with textContent so the complete source entry is displayed as text.
  function externalURL(value) {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
    } catch { return null; }
  }
  function linkTo(url, text) {
    const a = document.createElement('a');
    a.href = url; a.textContent = text; a.target = '_blank'; a.rel = 'noopener';
    return a;
  }
  function renderCard(properties, target, onImageLoad = () => {}) {
    target.replaceChildren();
    const heading = document.createElement('h2');
    const commonsPage = externalURL(properties.commons_page);
    if (commonsPage) heading.append(linkTo(commonsPage, properties.name));
    else heading.textContent = properties.name;
    const entry = document.createElement('p');
    entry.className = 'item-entry';
    entry.textContent = properties.item_entry; // complete CSV value, without shortening
    target.append(heading, entry);

    const imageURL = externalURL(properties.wikimedia_commons_image_url);
    if (imageURL) {
      const figure = document.createElement('figure');
      const imageLink = linkTo(imageURL, '');
      const image = document.createElement('img');
      image.alt = `Historical photograph: ${properties.item_entry}`;
      image.loading = 'lazy'; image.decoding = 'async';
      const error = document.createElement('p');
      error.className = 'image-error'; error.hidden = true;
      error.textContent = 'The image could not load. Use the original-image link below.';
      image.addEventListener('error', () => {error.hidden = false;});
      image.addEventListener('load', onImageLoad, {once: true});
      image.src = imageURL; // actual full-size Wikimedia image URL from the CSV
      imageLink.append(image);
      const caption = document.createElement('figcaption');
      caption.append('Wikimedia Commons · ', linkTo(imageURL, 'Open original image'));
      figure.append(imageLink, error, caption);
      target.append(figure);
    }
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Location and point accuracy';
    details.append(summary);
    const statements = properties.mapped ? [
      `Location scope: ${properties.location_scope || 'general location'}.`,
      `Point method: ${(properties.point_method || 'reference point').replaceAll('_', ' ')}.`,
      properties.note || 'The point is a location reference, not a surveyed historical camera position.',
    ] : ['Location unspecified. This entry has no map feature and has not been placed at an invented coordinate.'];
    for (const text of statements) {
      const p = document.createElement('p'); p.textContent = text; details.append(p);
    }
    target.append(details);
    if (commonsPage) {
      const p = document.createElement('p'); p.className = 'source-link';
      p.append(linkTo(commonsPage, 'View the Commons file page and source information'));
      target.append(p);
    }
  }

  let group = [], current = 0;
  const picker = document.getElementById('group-picker');
  function closePopup() {popup.setPosition(undefined); popupElement.hidden = true;}
  function showGroupRecord(index) {
    current = index;
    const feature = group[current];
    renderCard(feature.getProperties(), popupBody, () => {
      if (!popupElement.hidden) popup.panIntoView({animation: {duration: 150}});
    });
    document.getElementById('group-count').textContent = `Entry ${feature.get('entry_number')} · record ${index + 1} of ${group.length} in this group`;
    document.getElementById('previous-record').disabled = current === 0;
    document.getElementById('next-record').disabled = current === group.length - 1;
    picker.value = String(index);
  }
  function openGroup(features, coordinate) {
    group = [...features].sort((a,b) => a.get('entry_number') - b.get('entry_number'));
    picker.replaceChildren();
    group.forEach((feature, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = `${feature.get('entry_number')}. ${feature.get('item_entry').slice(0, 90)}`;
      picker.append(option);
    });
    document.getElementById('group-picker-label').hidden = group.length < 2;
    popupElement.hidden = false;
    showGroupRecord(0);
    popup.setPosition(coordinate);
  }
  document.getElementById('popup-close').addEventListener('click', closePopup);
  document.getElementById('previous-record').addEventListener('click', () => showGroupRecord(current - 1));
  document.getElementById('next-record').addEventListener('click', () => showGroupRecord(current + 1));
  picker.addEventListener('change', () => showGroupRecord(Number(picker.value)));
  document.addEventListener('keydown', event => {if (event.key === 'Escape') closePopup();});

  map.on('singleclick', event => {
    const cluster = map.forEachFeatureAtPixel(event.pixel, feature => feature, {
      layerFilter: layer => layer === markers, hitTolerance: 5,
    });
    if (cluster) openGroup(cluster.get('features'), cluster.getGeometry().getCoordinates());
    else closePopup();
  });
  map.on('pointermove', event => {
    if (!event.dragging) map.getTargetElement().style.cursor = map.hasFeatureAtPixel(event.pixel, {
      layerFilter: layer => layer === markers, hitTolerance: 5,
    }) ? 'pointer' : '';
  });

  // Unspecified entries stay in the catalogue and use a separate, unanchored dialog.
  const unlocatedDialog = document.getElementById('unlocated-dialog');
  document.getElementById('unlocated-close').addEventListener('click', () => unlocatedDialog.close());
  function selectRecord(record) {
    closePopup();
    if (!record.mapped) {
      renderCard(record, document.getElementById('unlocated-body'));
      unlocatedDialog.showModal();
      return;
    }
    const feature = byId.get(record.entry_id);
    const point = feature.getGeometry().getCoordinates();
    view.setCenter(point);
    view.setZoom(Math.max(view.getZoom(), record.location_scope === 'province' ? 5 : 6));
    openGroup([feature], point);
  }
  function filterCatalogue() {
    closePopup();
    const query = document.getElementById('search').value.trim().toLocaleLowerCase();
    const status = document.getElementById('status-filter').value;
    const visible = catalogue.records.filter(record => {
      const statusMatches = status === 'all' || (status === 'mapped' ? record.mapped : !record.mapped);
      return statusMatches && `${record.item_entry} ${record.name}`.toLocaleLowerCase().includes(query);
    });
    const ids = new Set(visible.map(record => record.entry_id));
    vectorSource.clear();
    vectorSource.addFeatures(allFeatures.filter(feature => ids.has(String(feature.getId()))));
    const list = document.getElementById('entry-list');
    list.replaceChildren();
    for (const record of visible) {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.className = 'entry-button'; button.dataset.entryId = record.entry_id;
      const name = document.createElement('strong'); name.textContent = `Entry ${record.entry_number} · ${record.name}`;
      const caption = document.createElement('span'); caption.textContent = record.item_entry.length > 150 ? record.item_entry.slice(0,150) + '…' : record.item_entry;
      const status = document.createElement('small'); status.textContent = record.mapped ? 'View on map' : 'View record · location unspecified';
      button.append(name, caption, status);
      button.addEventListener('click', () => selectRecord(record));
      li.append(button); list.append(li);
    }
    document.getElementById('shown-count').textContent = `${visible.length} of ${catalogue.total} entries shown`;
  }
  document.getElementById('search').addEventListener('input', filterCatalogue);
  document.getElementById('status-filter').addEventListener('change', filterCatalogue);
  filterCatalogue();
  // Read-only inspection in the browser console can verify feature counts and projection.
  window.chinaAtlas = {map, basemap, basemapReady, vectorSource, clusterSource, allFeatures, catalogue};
}

startAtlas().catch(error => {
  console.error(error);
  document.getElementById('counts').textContent = `Could not load the map: ${error.message}`;
});
