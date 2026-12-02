"""Regenerate the simplified vector-data modules in src/data.

Inputs (download them into one folder, pass it with --input); each one is
optional, missing files are simply skipped:

  ne50_land.json   Natural Earth 1:50m land (public domain)
                   https://github.com/martynafford/natural-earth-geojson
                   50m/physical/ne50_land.json
  ne50_lakes.json  Natural Earth 1:50m lakes (public domain)
                   50m/physical/ne50_lakes.json
  mare_fortezzo.geojson
                   Mare units of the USGS "Unified Map of the Moon" (Fortezzo et
                   al. 2020), exported as GeoJSON from the ArcGIS feature service:
                   https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/
                     Features_Fortezzo_et_al_2020_Unified_Map_of_the_Moon/FeatureServer/7/query
                     ?where=FIRST_UnitSymbol IN ('Em','Im1','Im2')
                     &outFields=FIRST_UnitSymbol&returnGeometry=true
                     &outSR=4326&maxAllowableOffset=0.05&f=geojson
                   The layer is a Mercator mosaic clipped at +-57 deg latitude.
  mare.geojson     Named maria polygons (leggo15/LunarMap, USGS-derived)
                   https://github.com/leggo15/LunarMap public/data/mare.geojson
                   Only used to complete the maria that cross the 57 deg cut.
  craters.geojson  Global lunar crater catalogue with angular radii
                   https://github.com/leggo15/LunarMap public/data/craters.geojson

Usage:
  python scripts/generate-vector-data.py --input <folder-with-jsons>

Requires shapely (`pip install shapely`) to dissolve the mare units.
The output is committed; re-run only when you want to change the detail level.
"""

import argparse
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "src", "data")

# Simplification tuning (degrees). Lower = more detail, larger bundle.
LAND_EPS = 0.1
LAND_MIN_AREA = 0.006
LAKE_EPS = 0.06
LAKE_MIN_AREA = 0.05

MARE_UNITS = ("Em", "Im1", "Im2")
MARE_EPS = 0.08
MARE_MIN_AREA = 0.05
# The USGS unit layer is a Mercator mosaic clipped at +-57 deg; the maria that
# reach past that edge are completed from the named-maria polygons.
MARE_SUPPLEMENT_LAT = 56.0
MARE_POLAR_NAMES = ("Mare Frigoris", "Mare Humboldtianum")
MARE_FULL_NAMES = ("Mare Australe",)

# The crater catalogue encodes the angular diameter / 10.22 instead of a radius.
CRATER_RADIUS_SCALE = 5.11
CRATER_MIN_RADIUS = 0.2


def load(folder, name):
    path = os.path.join(folder, name)
    if not os.path.exists(path):
        print(f"skip {name} (not found)")
        return None
    with open(path, encoding="utf-8") as handle:
        return json.load(handle)


def rdp(points, eps):
    """Ramer-Douglas-Peucker simplification of a list of [lon, lat]."""
    if len(points) < 3:
        return points
    first, last = points[0], points[-1]
    dx, dy = last[0] - first[0], last[1] - first[1]
    denom = math.hypot(dx, dy)
    best_i, best_d = 0, -1.0
    for i in range(1, len(points) - 1):
        px, py = points[i]
        if denom == 0:
            d = math.hypot(px - first[0], py - first[1])
        else:
            d = abs(dy * px - dx * py + last[0] * first[1] - last[1] * first[0]) / denom
        if d > best_d:
            best_i, best_d = i, d
    if best_d > eps:
        return rdp(points[: best_i + 1], eps)[:-1] + rdp(points[best_i:], eps)
    return [first, last]


def ring_area(points):
    area = 0.0
    for i, (x1, y1) in enumerate(points):
        x2, y2 = points[(i + 1) % len(points)]
        area += x1 * y2 - x2 * y1
    return abs(area) * 0.5


def clean_ring(ring, eps, min_area):
    """Simplify one closed ring into a flat [lon, lat, ...] list."""
    pts = [[float(p[0]), float(p[1])] for p in ring if p and len(p) >= 2]
    if len(pts) > 3 and pts[0] == pts[-1]:
        pts = pts[:-1]
    if len(pts) < 3 or ring_area(pts) < min_area:
        return None
    simplified = rdp(pts + [pts[0]], eps)[:-1]
    flat = []
    for x, y in simplified:
        rx, ry = round(x, 2), round(y, 2)
        if flat and flat[-1] == rx and flat[-2] == ry:
            continue
        flat.extend((rx, ry))
    return flat if len(flat) >= 6 else None


def flat_rings(geometry, eps, min_area):
    if not geometry:
        return []
    if geometry.get("type") == "Polygon":
        polys = [geometry.get("coordinates") or []]
    elif geometry.get("type") == "MultiPolygon":
        polys = geometry.get("coordinates") or []
    else:
        return []
    rings = []
    for poly in polys:
        if poly:
            ring = clean_ring(poly[0], eps, min_area)
            if ring:
                rings.append(ring)
    return rings


def clip_north(ring, min_lat):
    """Sutherland-Hodgman clip of a [lon, lat, ...] ring to lat >= min_lat."""
    points = [(ring[i], ring[i + 1]) for i in range(0, len(ring), 2)]
    if points and points[0] == points[-1]:
        points = points[:-1]
    out = []
    for i, current in enumerate(points):
        previous = points[i - 1]
        current_in = current[1] >= min_lat
        previous_in = previous[1] >= min_lat
        if current_in:
            if not previous_in:
                t = (min_lat - previous[1]) / (current[1] - previous[1])
                out.append([previous[0] + t * (current[0] - previous[0]), min_lat])
            out.append([current[0], current[1]])
        elif previous_in:
            t = (min_lat - previous[1]) / (current[1] - previous[1])
            out.append([previous[0] + t * (current[0] - previous[0]), min_lat])
    flat = []
    for x, y in out:
        rx, ry = round(x, 2), round(y, 2)
        if flat and flat[-1] == rx and flat[-2] == ry:
            continue
        flat.extend((rx, ry))
    return flat if len(flat) >= 6 else None


def fmt_rows(rows):
    return ",\n".join("[" + ",".join(str(v) for v in row) + "]" for row in rows)


def write(path, header, body):
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(header)
        handle.write(body)
    print(f"wrote {os.path.relpath(path)} ({os.path.getsize(path)} bytes)")


def write_earth(land, lakes):
    land_rings = []
    if land is not None:
        for feature in land["features"]:
            land_rings.extend(flat_rings(feature.get("geometry"), LAND_EPS, LAND_MIN_AREA))
    lake_rings = []
    if lakes is not None:
        for feature in lakes["features"]:
            lake_rings.extend(flat_rings(feature.get("geometry"), LAKE_EPS, LAKE_MIN_AREA))
    if land is None and lakes is None:
        return
    write(
        os.path.join(OUT_DIR, "earthLand.ts"),
        "/* eslint-disable */\n"
        "// Auto-generated from Natural Earth 1:50m land + lakes (public domain).\n"
        "// Flat [lon, lat, lon, lat, ...] rings; do not edit by hand.\n\n",
        "export const LAND_RINGS: number[][] = [\n"
        + fmt_rows(land_rings)
        + "\n];\n\n"
        "export const LAKE_RINGS: number[][] = [\n"
        + fmt_rows(lake_rings)
        + "\n];\n",
    )


def write_moon_mare(units, legacy):
    if units is None:
        return

    from shapely.geometry import Polygon
    from shapely.ops import unary_union

    parts = []
    for feature in units["features"]:
        symbol = (feature.get("properties") or {}).get("FIRST_UnitSymbol")
        if symbol not in MARE_UNITS:
            continue
        geometry = feature.get("geometry") or {}
        if geometry.get("type") == "MultiPolygon":
            polys = geometry.get("coordinates") or []
        elif geometry.get("type") == "Polygon":
            polys = [geometry.get("coordinates") or []]
        else:
            continue
        for poly in polys:
            if not poly:
                continue
            shell = [(float(p[0]), float(p[1])) for p in poly[0]]
            holes = [[(float(p[0]), float(p[1])) for p in ring] for ring in poly[1:]]
            if len(shell) < 3:
                continue
            polygon = Polygon(shell, holes)
            if not polygon.is_valid:
                polygon = polygon.buffer(0)
            if not polygon.is_empty:
                parts.append(polygon)

    # Complete the maria that run past the source map's 57 deg Mercator cut.
    if legacy is not None:
        by_name = {}
        for feature in legacy["features"]:
            name = (feature.get("properties") or {}).get("name")
            rings = (feature.get("geometry") or {}).get("coordinates") or []
            if name and rings:
                cleaned = clean_ring(rings[0], MARE_EPS, 0.0)
                if cleaned:
                    by_name[name] = [(cleaned[i], cleaned[i + 1]) for i in range(0, len(cleaned), 2)]
        for name in MARE_POLAR_NAMES:
            ring = by_name.get(name)
            if not ring:
                continue
            flat = [v for point in ring for v in point]
            clipped = clip_north(flat, MARE_SUPPLEMENT_LAT)
            if clipped:
                parts.append(
                    Polygon([(clipped[i], clipped[i + 1]) for i in range(0, len(clipped), 2)])
                )
        for name in MARE_FULL_NAMES:
            ring = by_name.get(name)
            if ring:
                parts.append(Polygon(ring))

    if not parts:
        return

    # Dissolve the units into one silhouette and drop the internal holes, so the
    # maria read as continuous dark plains; craters are drawn as their own layer.
    merged = unary_union(parts)
    shells = list(merged.geoms) if hasattr(merged, "geoms") else [merged]
    merged = unary_union([Polygon(shell.exterior) for shell in shells if shell.geom_type == "Polygon"])
    merged = merged.simplify(MARE_EPS, preserve_topology=True)

    rings = []
    for geometry in list(merged.geoms) if hasattr(merged, "geoms") else [merged]:
        if geometry.geom_type != "Polygon":
            continue
        flat = []
        for x, y in geometry.exterior.coords:
            rx, ry = round(x, 2), round(y, 2)
            if flat and flat[-1] == rx and flat[-2] == ry:
                continue
            flat.extend((rx, ry))
        if len(flat) >= 8 and flat[0] == flat[-2] and flat[1] == flat[-1]:
            flat = flat[:-2]
        if not flat:
            continue
        if ring_area([(flat[i], flat[i + 1]) for i in range(0, len(flat), 2)]) >= MARE_MIN_AREA:
            rings.append(flat)
    rings.sort(
        key=lambda ring: -ring_area([(ring[i], ring[i + 1]) for i in range(0, len(ring), 2)])
    )

    header = (
        "/* eslint-disable */\n"
        "// Auto-generated from the USGS Unified Map of the Moon, 1:5M\n"
        "// (Fortezzo et al. 2020): the Em / Im1 / Im2 mare units dissolved into one\n"
        "// silhouette per mare. Flat [lon, lat, ...] rings, selenographic degrees\n"
        "// (east positive), largest first. Do not edit by hand.\n\n"
    )
    body = "export const MOON_MARE_RINGS: number[][] = [\n" + fmt_rows(rings) + "\n];\n"
    write(os.path.join(OUT_DIR, "moonMaria.ts"), header, body)


def write_moon_craters(craters):
    if craters is None:
        return
    rows = []
    for feature in craters["features"]:
        props = feature.get("properties") or {}
        coords = (feature.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2:
            continue
        try:
            lon, lat = float(coords[0]), float(coords[1])
            radius = float(props.get("radius") or 0) * CRATER_RADIUS_SCALE
        except (TypeError, ValueError):
            continue
        if radius >= CRATER_MIN_RADIUS:
            name = props.get("name") or ""
            # Basins are not craters and their catalogue radii follow a different
            # convention; skip them so they do not become oversized circles.
            if "basin" in name.lower():
                continue
            rows.append((round(lon, 2), round(lat, 2), round(radius, 3), name))
    rows.sort(key=lambda c: -c[2])
    write(
        os.path.join(OUT_DIR, "moonCraters.ts"),
        "/* eslint-disable */\n"
        "// Auto-generated global lunar crater catalogue (leggo15/LunarMap, USGS-derived).\n"
        "// Selenographic degrees; r is the angular radius in degrees.\n\n"
        "export interface LunarCrater {\n"
        "  lon: number;\n"
        "  lat: number;\n"
        "  r: number;\n"
        "  name: string;\n"
        "}\n\n",
        "export const CRATERS: LunarCrater[] = [\n"
        + ",\n".join(
            '  { lon: %s, lat: %s, r: %s, name: "%s" }'
            % (lon, lat, r, name.replace('"', "'"))
            for lon, lat, r, name in rows
        )
        + "\n];\n",
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="folder with the source files")
    args = parser.parse_args()
    folder = args.input

    write_earth(load(folder, "ne50_land.json"), load(folder, "ne50_lakes.json"))
    write_moon_mare(load(folder, "mare_fortezzo.geojson"), load(folder, "mare.geojson"))
    write_moon_craters(load(folder, "craters.geojson"))


if __name__ == "__main__":
    main()
