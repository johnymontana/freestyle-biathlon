"""Offline GDAL bridge for scenery-data.mjs. No GIS dependencies in either build."""

import json
import math
import sys

from osgeo import gdal, ogr, osr

gdal.UseExceptions()
ogr.UseExceptions()
osr.SetPROJEnableNetwork(False)
gdal.SetConfigOption("GDAL_PAM_ENABLED", "NO")


def crs(epsg):
    ref = osr.SpatialReference()
    ref.ImportFromEPSG(epsg)
    ref.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return ref


def vectors(source, bounds):
    path = source["path"]
    if "member" in source:
        path = "/vsizip/" + path + "/" + source["member"]
    ds = ogr.Open(path)
    layer = ds.GetLayerByName(source["layer"])
    if (not layer.GetSpatialRef().IsSame(crs(26912))
            or layer.GetFeatureCount() != source["features"]):
        raise ValueError("Unexpected vector projection or feature count")
    layer.SetSpatialFilterRect(*bounds)
    features = []
    for feature in layer:
        geometry = feature.GetGeometryRef()
        # Several older vegetation polygons have self-intersecting rings.
        if geometry and not geometry.IsValid():
            geometry = geometry.MakeValid().RemoveLowerDimensionSubGeoms()
            feature.SetGeometry(geometry)
        if not geometry or geometry.IsEmpty() or geometry.GetDimension() != 2:
            raise ValueError("Invalid polygon in " + path)
        features.append(feature.ExportToJson(as_object=True))
    json.dump(features, sys.stdout)


def checked_tile(source, band):
    ds = gdal.Open(source["path"])
    ref = ds.GetSpatialRef()
    if ref.GetAuthorityCode("PROJCS") != str(source["epsg"]):
        raise ValueError("Unexpected horizontal CRS")
    if source["epsg"] == 6514:
        if (ref.GetAuthorityCode("VERT_CS") != "5703"
                or ref.GetTargetLinearUnits("VERT_CS") != 1
                or ds.GetRasterBand(band).GetUnitType() != "metre"):
            raise ValueError("Expected NAVD88 height in metres")
    step = source["step"]
    west, south, east, north = source["bounds"]
    collar = source.get("collar", 0)
    width, height = round((east - west) / step), round((north - south) / step)
    affine = (west - collar * step, step, 0, north + collar * step, 0, -step)
    if (ds.RasterXSize != width + 2 * collar or ds.RasterYSize != height + 2 * collar
            or any(abs(a - b) > 0.0001 for a, b in zip(ds.GetGeoTransform(), affine))):
        raise ValueError("Unexpected raster footprint")
    # GDAL has already converted PixelIsPoint ties to a corner affine.
    # Crop USGS collars, snap sub-mm jitter and transform horizontal axes only.
    return gdal.Translate("", ds, format="VRT", bandList=[band],
                          srcWin=[collar, collar, width, height],
                          outputSRS=crs(source["epsg"]),
                          outputBounds=[west, north, east, south])


def raster(sources, bounds, w, h, band):
    first = sources[0]
    for item in sources[1:]:
        if any(item.get(k) != first.get(k) for k in ("family", "epsg", "step", "project", "date")):
            raise ValueError("Mosaic one aligned acquisition at a time")
    tiles = [checked_tile(source, band) for source in sources]
    step = first["step"]
    transform = osr.CoordinateTransformation(crs(26912), crs(first["epsg"]))
    extent = transform.TransformBounds(*bounds, 21)
    # Work only on the requested window plus interpolation support. Include
    # padding even at the outer source edge to expose unsupported footprints.
    origin = first["bounds"][:2]
    if not any(a < extent[2] and b < extent[3] and c > extent[0] and d > extent[1]
               for a, b, c, d in (source["bounds"] for source in sources)):
        sys.stdout.buffer.write(bytes(w * h * 8))
        return
    padded = []
    for i, edge in enumerate(extent):
        start = origin[i % 2]
        offset = (edge - start) / step
        cell = math.floor(offset) - 2 if i < 2 else math.ceil(offset) + 2
        padded.append(start + step * cell)
    # Services without NoData still have an outer edge. Carry that coverage as
    # a second plane. For DEM and satellite grids preserve the actual mask.
    alpha = tiles[0].GetRasterBand(1).GetMaskFlags() == gdal.GMF_ALL_VALID
    mosaic = gdal.BuildVRT("", tiles, outputBounds=padded, addAlpha=alpha,
                           xRes=step, yRes=step, resolution="user", strict=True)
    if mosaic is None:
        sys.stdout.buffer.write(bytes(w * h * 8))
        return
    pair = gdal.Translate("", mosaic, format="VRT", outputType=gdal.GDT_Float32,
                          options=["-b", "1", "-b", "2" if alpha else "mask",
                                   "-mask", "none", "-a_nodata", "none"])
    pair.GetRasterBand(2).SetColorInterpretation(gdal.GCI_Undefined)
    # Interpolate coverage using exactly the same kernel as the values. The
    # caller rejects partial support instead of filling gaps from nearby cells.
    result = gdal.Warp("", pair, format="MEM", outputBounds=bounds, width=w, height=h,
                       dstSRS=crs(26912), resampleAlg=first["sampling"],
                       overviewLevel="NONE", errorThreshold=0)
    for i in (1, 2):
        sys.stdout.buffer.write(result.GetRasterBand(i).ReadRaster())


if __name__ == "__main__":
    job = json.load(sys.stdin)
    if "band" in job:
        raster(**job)
    else:
        vectors(job["sources"][0], job["bounds"])
