"""Recorta las alturas de copa (Meta/WRI CHM v2) al área urbana de Colón."""
import sys
import numpy as np
import rasterio
from rasterio.merge import merge
from rasterio.warp import transform_bounds

src_dir, out_path = sys.argv[1], sys.argv[2]
# Casco urbano + periurbano (lon/lat WGS84)
W, S, E, N = -58.195, -32.262, -58.098, -32.192
files = [f"{src_dir}/2103211010.tif", f"{src_dir}/2103211012.tif"]
dss = [rasterio.open(f) for f in files]
bounds = transform_bounds("EPSG:4326", dss[0].crs, W, S, E, N)
arr, tr = merge(dss, bounds=bounds)
arr = arr[0]
prof = dss[0].profile.copy()
prof.update(height=arr.shape[0], width=arr.shape[1], transform=tr, compress="deflate", tiled=True, count=1)
with rasterio.open(out_path, "w", **prof) as d:
    d.write(arr, 1)
print("shape", arr.shape, "min/max", arr.min(), arr.max(), "pct>2m", round((arr > 2).mean() * 100, 1))
print("hist", np.bincount(arr.ravel(), minlength=40)[:40].tolist())
