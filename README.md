# 亞東印畫輯 / East Asia Photographic Album: an interactive finding aid

VAULT DS711 .P48, Special Collections and Archives, University of Missouri-Columbia.

An OpenLayers map and searchable catalogue of 170 finding-aid entries. The catalogue includes 149 mapped points and 21 entries with unspecified locations. Record popups display the complete finding-aid entry and its Wikimedia Commons photograph. The contemporary basemap prefers English place names and falls back to romanized or local names when English is unavailable.

## Run locally with Jupyter

1. Download or clone this repository and start Jupyter in its root folder.
2. Open [China_OpenLayers.ipynb](China_OpenLayers.ipynb) with a Python 3 kernel.
3. Run the cells in order. The notebook regenerates the files in `web`.
4. Use the HTTP link generated in Steps 8–9; keep the kernel running while previewing.

For an existing generated site, run this from the repository root:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory web
```

Then open <http://127.0.0.1:8000/index.html>. All project file references are relative. Basemap tiles and Wikimedia images require internet access; no API key is needed.

## Publish with GitHub Pages

The [Pages workflow](.github/workflows/pages.yml) publishes only the `web` folder, placing `web/index.html` at the site's root. It runs after pushes to `main` and can also be run manually.

In repository **Settings → Pages**, choose **GitHub Actions** as the publishing source. After a successful workflow run, the `github-pages` environment links to the deployed site. No Python server is needed on GitHub Pages.

After editing the CSV or notebook, rerun the notebook's generation cells and commit the updated notebook, source CSV, and generated web files. The workflow deploys the generated files as committed; it does not execute Jupyter.

## Data and location accuracy

The source CSV is [data/photographs_of_china_commons_locations.csv](data/photographs_of_china_commons_locations.csv). Its columns are `item_entry`, `wikimedia_commons_image_url`, and `location_geojson`.

Location cells contain WGS84 GeoJSON point features or `unspecified`. Province, river, and general-area points are representative locations rather than exact camera positions. Each mapped record retains its location method and explanatory note in the popup.

## Credits

Identified and initial translation using Google Translate by Marian Toledo Candelaria.

Updated translations, corrections to the Japanese captions, and historical and linguistic context by Dr. Jingzhou Zhang (School of Information Sciences and Learning Technologies, University of Missouri-Columbia).

The site footer contains the supplied publication details and four Tōyō Bunko volume links. The CSS and popup styling reference [MoEML's Agas Map](https://mapoflondon.uvic.ca/agas.htm).

Basemap service: [OpenFreeMap](https://openfreemap.org/), with OpenMapTiles and OpenStreetMap attribution displayed on the map. OpenLayers, ol-mapbox-style, and basemap-style licence information is included in [web/assets](web/assets/). Photograph source information is linked from each record's Wikimedia Commons file page.
