"""Build the native P3 ground/index pair and rasterize vegetation and shoreline exclusions."""
from array import array
import json
from pathlib import Path
import runpy
import sys

from osgeo import gdal, ogr

window = runpy.run_path(str(Path(__file__).with_name("scenery-window.py")))
job = json.load(sys.stdin)
west, south, east, north = job["bounds"]
step = job["step"]
size = (east - west) // step
utm = window["crs"](26912)
memory = gdal.GetDriverByName("MEM")
out = sys.stdout.buffer

# Each feature gets the index of a compatible form, never a species observation.
# Historical disturbance and species that lack a counterpart stay neutral.
communities = memory.Create("", size, size, 1, gdal.GDT_Byte)
communities.SetGeoTransform((west, step, 0, north, 0, -step))
communities.SetSpatialRef(utm)
vegetation = job["vegetation"]
ds = ogr.Open("/vsizip/" + vegetation["path"] + "/" + vegetation["member"])
layer = ds.GetLayerByName(vegetation["layer"])
layer.SetSpatialFilterRect(*job["bounds"])
for form, codes in enumerate(job["classes"], 1):
    names = ",".join("'" + code + "'" for code in codes)
    layer.SetAttributeFilter(f"MAP_CLASS IN ({names}) AND XYZ_MOD NOT LIKE 'X%' AND XYZ_MOD NOT LIKE 'Y%'")
    gdal.RasterizeLayer(communities, [1], layer, burn_values=[form])

# Exclude every intersected cell, including partial shoreline cells. Keep only
# island interiors for planting so no candidates overhang the mapped water.
ds = ogr.Open(job["lakes"])
layer = ds.GetLayer(0)
layer.SetSpatialFilterRect(*job["bounds"])
layer.SetAttributeFilter("TYPE = 'per'")
gdal.RasterizeLayer(communities, [1], layer, burn_values=[255], options=["ALL_TOUCHED=TRUE"])
layer.SetAttributeFilter("TYPE = 'island'")
islands = ogr.GetDriverByName("MEM").CreateDataSource("")
land = islands.CreateLayer("land", utm, ogr.wkbMultiPolygon)
for island in layer:
    interior = island.GetGeometryRef().Buffer(-step)
    if not interior.IsEmpty():
        feature = ogr.Feature(land.GetLayerDefn())
        feature.SetGeometry(ogr.ForceToMultiPolygon(interior))
        land.CreateFeature(feature)
gdal.RasterizeLayer(communities, [1], land, burn_values=[0])
out.write(communities.ReadRaster())

if job["ground"]:
    source = job["ground"]
    native = window["checked_tile"](source, 1)
    out.write(native.ReadRaster())
    # Transform the indices of native 8 m bins. Height subtraction must stay
    # in the original measurement grid with no vertical transformation.
    count = 1000 // step
    ids = memory.Create("", count, count, 1, gdal.GDT_UInt16)
    ids.SetSpatialRef(native.GetSpatialRef())
    ids.SetGeoTransform((source["bounds"][0], step, 0, source["bounds"][3], 0, -step))
    ids.GetRasterBand(1).WriteRaster(0, 0, count, count, array("H", range(1, 1 + count * count)))
    projected = gdal.Warp("", ids, format="MEM", outputBounds=job["bounds"],
                          dstSRS=utm, width=size, height=size, resampleAlg="near", errorThreshold=0)
    out.write(projected.ReadRaster())
