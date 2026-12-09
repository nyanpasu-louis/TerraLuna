import * as THREE from 'three';
import { LAKE_RINGS, LAND_RINGS } from '../data/earthLand';
import { CRATERS } from '../data/moonCraters';
import { MOON_MARE_RINGS } from '../data/moonMaria';
import { clamp, deg2rad } from '../astronomy/coordinateTransform';

/**
 * Equirectangular textures for the 3D globes, rasterised at load time from the
 * same vector sources the Mercator maps draw (Natural Earth land, USGS mare
 * units, the global crater catalogue). Nothing here is a photographic image:
 * the maps are generated geometry, so the globe carries exactly the same
 * coastlines and lunar features as the flat map.
 *
 * The texture only supplies albedo. Day / night shading is computed per pixel
 * in the globe shader from the real subsolar point.
 */

const TEXTURE_WIDTH = 2048;
const TEXTURE_HEIGHT = 1024;

const EARTH_COLORS = {
  ocean: '#a7bec0',
  land: '#82998d',
  coast: '#8d9a97',
};

const MOON_COLORS = {
  base: '#e8e5df',
  mare: '#aba59c',
  mareLine: 'rgba(130, 125, 116, 0.65)',
  craterFill: 'rgba(201, 195, 185, 0.5)',
  craterRim: 'rgba(150, 144, 134, 0.75)',
};

/** Deterministic PRNG so the grain is identical on every load (mulberry32). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return ctx;
}

function xForLon(lonDeg: number, width: number): number {
  return ((lonDeg + 180) / 360) * width;
}

function yForLat(latDeg: number, height: number): number {
  return ((90 - latDeg) / 180) * height;
}

/** Trace a flat [lon, lat, lon, lat, ...] ring into the current path. */
function traceRing(
  ctx: CanvasRenderingContext2D,
  ring: number[],
  width: number,
  height: number,
): void {
  ctx.beginPath();
  for (let i = 0; i + 1 < ring.length; i += 2) {
    const x = xForLon(ring[i], width);
    const y = yForLat(ring[i + 1], height);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Speckle of soft grain, kept very faint so it reads as paper rather than noise. */
function addGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  count: number,
  seed: number,
  light: string,
  dark: string,
): void {
  const random = mulberry32(seed);
  for (let i = 0; i < count; i += 1) {
    const x = random() * width;
    const y = random() * height;
    const r = 0.4 + random() * 1.1;
    ctx.fillStyle = random() > 0.5 ? light : dark;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEarth(): HTMLCanvasElement {
  const canvas = createCanvas(TEXTURE_WIDTH, TEXTURE_HEIGHT);
  const ctx = context2d(canvas);
  const width = TEXTURE_WIDTH;
  const height = TEXTURE_HEIGHT;

  ctx.fillStyle = EARTH_COLORS.ocean;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = EARTH_COLORS.land;
  for (const ring of LAND_RINGS) {
    traceRing(ctx, ring, width, height);
    ctx.fill();
  }

  ctx.strokeStyle = EARTH_COLORS.coast;
  // The texture is 2048 px for 360 deg, but the globe is shown ~450 px wide, so
  // the coast has to be a few texels wide to read like the map's 1 px stroke.
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  for (const ring of LAND_RINGS) {
    traceRing(ctx, ring, width, height);
    ctx.stroke();
  }

  ctx.fillStyle = EARTH_COLORS.ocean;
  for (const ring of LAKE_RINGS) {
    traceRing(ctx, ring, width, height);
    ctx.fill();
  }

  ctx.strokeStyle = EARTH_COLORS.coast;
  ctx.lineWidth = 2;
  for (const ring of LAKE_RINGS) {
    traceRing(ctx, ring, width, height);
    ctx.stroke();
  }

  addGrain(ctx, width, height, 7000, 20240320, 'rgba(255,252,244,0.05)', 'rgba(96,104,96,0.05)');

  return canvas;
}

function drawMoon(): HTMLCanvasElement {
  const canvas = createCanvas(TEXTURE_WIDTH, TEXTURE_HEIGHT);
  const ctx = context2d(canvas);
  const width = TEXTURE_WIDTH;
  const height = TEXTURE_HEIGHT;
  const pxPerDeg = width / 360;

  ctx.fillStyle = MOON_COLORS.base;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = MOON_COLORS.mare;
  for (const ring of MOON_MARE_RINGS) {
    traceRing(ctx, ring, width, height);
    ctx.fill();
  }

  ctx.strokeStyle = MOON_COLORS.mareLine;
  ctx.lineWidth = 1;
  ctx.lineJoin = 'round';
  for (const ring of MOON_MARE_RINGS) {
    traceRing(ctx, ring, width, height);
    ctx.stroke();
  }

  // Crater rims: the same catalogue the Mercator map uses, as an ellipse whose
  // longitude extent is stretched by 1/cos(lat) so the feature stays circular
  // on the sphere.
  for (const crater of CRATERS) {
    if (Math.abs(crater.lat) > 88) continue;
    const cosLat = Math.max(0.09, Math.cos(deg2rad(crater.lat)));
    const rx = (crater.r / cosLat) * pxPerDeg;
    const ry = crater.r * pxPerDeg;
    const x = xForLon(crater.lon, width);
    const y = yForLat(crater.lat, height);
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (crater.r >= 1.1) {
      ctx.fillStyle = MOON_COLORS.craterFill;
      ctx.fill();
    }
    ctx.strokeStyle = MOON_COLORS.craterRim;
    ctx.globalAlpha = clamp(0.2 + crater.r * 0.35, 0.2, 0.85);
    ctx.lineWidth = clamp(0.5 + crater.r * 0.5, 0.5, 2.4);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  addGrain(ctx, width, height, 9000, 3409581, 'rgba(255,253,248,0.06)', 'rgba(120,114,104,0.06)');

  return canvas;
}

const textureCache = new Map<'earth' | 'moon', THREE.CanvasTexture>();

/** Lazily rasterised, cached albedo texture for a body. */
export function getBodyTexture(body: 'earth' | 'moon'): THREE.CanvasTexture {
  const cached = textureCache.get(body);
  if (cached) return cached;

  const texture = new THREE.CanvasTexture(body === 'earth' ? drawEarth() : drawMoon());
  // Raw texel values: the globe composites in the same gamma space as the 2D
  // map, so no sRGB decode / encode may be applied anywhere.
  texture.colorSpace = THREE.NoColorSpace;
  // Row 0 of the canvas is the north pole and the sphere's v runs the same way,
  // so the image must be uploaded unflipped.
  texture.flipY = false;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  textureCache.set(body, texture);
  return texture;
}
