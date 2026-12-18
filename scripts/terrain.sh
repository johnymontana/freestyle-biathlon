#!/bin/bash
# Regenerate the park in a separate working directory. Requires GDAL 3, curl and Node.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
work=${1:-$(mktemp -d)}
mkdir -p "$work"
cd "$work"
echo "Source cache $PWD"
fetch_asset(){
  if [[ ! -s $2 ]]; then
    curl --fail --location --retry 3 "$1" --output "$2.part"
    mv "$2.part" "$2"
  fi
}
for t in n49w115 n49w114; do
  fetch_asset "https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/$t/USGS_13_$t.tif" "$t.tif"
done
for t in N49W114 N49W115 N48W115; do
  fetch_asset "https://s3.amazonaws.com/elevation-tiles-prod/skadi/${t:0:3}/$t.hgt.gz" "$t.hgt.gz"
  gzip -dc "$t.hgt.gz" > "$t.hgt"
done
for t in N48W114 N48W117; do
  fetch_asset "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_${t}_Map.tif" "$t.tif"
done
api='https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services'
fetch_asset "$api/GLAC_Boundary_2019/FeatureServer/6/query?where=1%3D1&outFields=*&outSR=4326&f=geojson" boundary.json
for layer in GlacierPeaks/0 GlacierLakes/2 GLAC_Trails_2019/3; do
  fetch_asset "$api/${layer%/*}/FeatureServer/${layer#*/}/query?where=1%3D1&outFields=*&outSR=4326&maxAllowableOffset=0.000054&geometryPrecision=6&f=geojson" "${layer%/*}.json"
done
# Later inputs take precedence. Use USGS wherever available.
warp=(-overwrite -t_srs EPSG:26912 -te 224000 5332000 344000 5444000 -tr 10 10 -of ENVI -wm 512 -multi -wo NUM_THREADS=4)
gdalwarp "${warp[@]}" -ot Int16 -r bilinear -dstnodata -9999 N48W115.hgt N49W114.hgt N49W115.hgt n49w114.tif n49w115.tif whole.bin
gdalwarp "${warp[@]}" -ot Byte -r near N48W114.tif N48W117.tif cover.bin
node "$root/scripts/pack.mjs" "$PWD"
mkdir -p "$root/terrain"
gdal_translate -of COG -co COMPRESS=DEFLATE -co PREDICTOR=YES -co NUM_THREADS=4 whole.bin "$root/terrain/Glacier-10m.tif"
