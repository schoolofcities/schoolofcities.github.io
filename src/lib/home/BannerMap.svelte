<script>
	// A faint map of Toronto behind the home banner: OpenStreetMap's Shortbread vector
	// tiles, drawn as water, roads, and rail only, in a few shades of the banner's own
	// colour, with no labels. It can be dragged a little. It is loaded in the browser only,
	// after the page, so until then (and offline) the banner is just its plain colour.
	//
	// No colour is written here. The map library needs colours as strings, not CSS
	// variables, so they are read in the browser: the background from the banner itself
	// (its background-color in +page.svelte, a brand token), and the campus rings from
	// --brandLightBlue in styles.css. Change the banner's colour there and the map follows.
	import { onMount } from 'svelte';
	import 'maplibre-gl/dist/maplibre-gl.css';

	// "rgb(0, 127, 163)" (how a browser reports a colour) -> [0, 127, 163].
	const channels = (rgb) => rgb.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);

	// A colour moved a fraction `t` of the way towards `to`, as a string the map can use.
	const mix = (from, to, t) => `rgb(${from.map((c, i) => Math.round(c + (to[i] - c) * t)).join(', ')})`;

	// The banner's colour, and shades of it: water a little darker, streets a little lighter
	// (but only just), rail lightest.
	function shadesOf(background) {
		const base = channels(background);
		return {
			background,
			water: mix(base, [0, 0, 0], 0.1),
			minor: mix(base, [255, 255, 255], 0.03),
			major: mix(base, [255, 255, 255], 0.08),
			rail: mix(base, [255, 255, 255], 0.13)
		};
	}

	// The three University of Toronto campuses, each a faint dot with rings spreading out
	// from it like sound, the way the Toronto sound map draws its points.
	const CAMPUSES = [
		{ name: 'St. George', lngLat: [-79.3957, 43.6629] },
		{ name: 'Mississauga', lngLat: [-79.6639, 43.549] },
		{ name: 'Scarborough', lngLat: [-79.1866, 43.7845] }
	];
	const PERIOD = 6000; // ms for a ring to spread out and fade
	const RINGS = 3;
	const REACH = 120; // px a ring spreads to

	const widthByZoom = (small, big) => ['interpolate', ['linear'], ['zoom'], 9, small, 13, big];

	// The map's style, in the colours from shadesOf().
	const styleFor = (colour) => ({
		version: 8,
		sources: {
			osm: {
				type: 'vector',
				tiles: ['https://vector.openstreetmap.org/shortbread_v1/{z}/{x}/{y}.mvt'],
				maxzoom: 14
			}
		},
		layers: [
			{ id: 'background', type: 'background', paint: { 'background-color': colour.background } },
			{ id: 'ocean', type: 'fill', source: 'osm', 'source-layer': 'ocean', paint: { 'fill-color': colour.water } },
			{ id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water_polygons', paint: { 'fill-color': colour.water } },
			{
				id: 'rivers',
				type: 'line',
				source: 'osm',
				'source-layer': 'water_lines',
				paint: { 'line-color': colour.water, 'line-width': widthByZoom(0.8, 3) }
			},
			{
				id: 'minor-streets',
				type: 'line',
				source: 'osm',
				'source-layer': 'streets',
				minzoom: 9.5,
				filter: ['in', ['get', 'kind'], ['literal', ['tertiary', 'unclassified', 'residential', 'living_street']]],
				layout: { 'line-cap': 'round', 'line-join': 'round' },
				paint: { 'line-color': colour.minor, 'line-width': widthByZoom(0.4, 1.4) }
			},
			{
				id: 'major-streets',
				type: 'line',
				source: 'osm',
				'source-layer': 'streets',
				filter: ['in', ['get', 'kind'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
				layout: { 'line-cap': 'round', 'line-join': 'round' },
				paint: { 'line-color': colour.major, 'line-width': widthByZoom(0.7, 2.6) }
			},
			{
				id: 'rail',
				type: 'line',
				source: 'osm',
				'source-layer': 'streets',
				// Main lines, subway, and light rail. In these tiles a yard, siding, spur, or
				// crossover is the track with a `service` tag, and a running line has none.
				filter: [
					'all',
					['in', ['get', 'kind'], ['literal', ['rail', 'light_rail', 'subway']]],
					['!', ['has', 'service']]
				],
				paint: { 'line-color': colour.rail, 'line-width': widthByZoom(0.7, 1.6) }
			}
		]
	});

	let container = $state();
	let ready = $state(false);

	onMount(() => {
		let map;
		let gone = false;

		(async () => {
			const { default: maplibregl } = await import('maplibre-gl');
			if (gone) return;

			// A finger is for scrolling the page, so touch screens get no dragging.
			const canDrag = matchMedia('(hover: hover) and (pointer: fine)').matches;

			// The colours, read from the page (see the top of this file): the banner's own
			// background, which this map sits in, and the brand light blue for the campus rings.
			const colour = shadesOf(getComputedStyle(container.parentElement).backgroundColor);
			const wave = getComputedStyle(document.documentElement).getPropertyValue('--brandLightBlue').trim();

			map = new maplibregl.Map({
				container,
				style: styleFor(colour),
				center: [-79.43, 43.7],
				zoom: 10, // only until the campuses are fitted, just below
				minZoom: 6,
				maxZoom: 12,
				// Turned 17 degrees clockwise, which brings the lakeshore level (as in the dot
				// chart's Toronto view); fitCampuses keeps it.
				bearing: -17,
				attributionControl: false,
				interactive: canDrag,
				// Panning only: no zooming, turning, or tilting, and the wheel is left to the page.
				scrollZoom: false,
				boxZoom: false,
				doubleClickZoom: false,
				touchZoomRotate: false,
				touchPitch: false,
				dragRotate: false,
				keyboard: false,
				fadeDuration: 0
			});
			// The zoom follows the width: the map is fitted so the three campuses are always
			// in view, with room around them (and clear of the right-hand fade). It is fitted
			// again whenever the banner changes size.
			const bounds = new maplibregl.LngLatBounds();
			for (const campus of CAMPUSES) bounds.extend(campus.lngLat);
			function fitCampuses() {
				const { clientWidth: w, clientHeight: h } = map.getContainer();
				const fades = w > 0 && getComputedStyle(map.getContainer()).maskImage !== 'none';
				map.fitBounds(bounds, {
					padding: {
						top: Math.max(40, h * 0.14),
						bottom: Math.max(40, h * 0.14),
						left: Math.max(40, w * 0.07),
						right: Math.max(40, w * (fades ? 0.22 : 0.07))
					},
					bearing: -17,
					maxZoom: 11.5,
					duration: 0
				});
			}
			fitCampuses();
			map.on('resize', fitCampuses);
			map.on('load', () => (ready = true));

			// ---- The campuses: one canvas over the map, redrawn each frame so it follows
			// the map when it is dragged. With reduced motion, a still picture: the dots and
			// one ring each.
			const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
			const canvas = document.createElement('canvas');
			canvas.setAttribute('aria-hidden', 'true');
			canvas.style.cssText = 'position:absolute;inset:0;pointer-events:none';
			map.getContainer().appendChild(canvas);
			const ctx = canvas.getContext('2d');

			function fit() {
				const dpr = window.devicePixelRatio || 1;
				const { clientWidth: w, clientHeight: h } = map.getContainer();
				canvas.width = w * dpr;
				canvas.height = h * dpr;
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			}
			fit();
			map.on('resize', () => {
				fit();
				if (reduced) draw(0);
			});

			function draw(now) {
				const { clientWidth: w, clientHeight: h } = map.getContainer();
				ctx.clearRect(0, 0, w, h);
				ctx.strokeStyle = wave;
				ctx.fillStyle = wave;
				for (const campus of CAMPUSES) {
					const { x, y } = map.project(campus.lngLat);
					for (let i = 0; i < (reduced ? 1 : RINGS); i++) {
						const t = reduced ? 0.45 : (now / PERIOD + i / RINGS) % 1;
						const fade = Math.pow(1 - t, 1.5);
						const r = 6 + REACH * t;
						ctx.globalAlpha = fade * 0.07; // a soft wide line under a thin one
						ctx.lineWidth = 7;
						ctx.beginPath();
						ctx.arc(x, y, r, 0, 6.2832);
						ctx.stroke();
						ctx.globalAlpha = fade * 0.3;
						ctx.lineWidth = 1.5;
						ctx.beginPath();
						ctx.arc(x, y, r, 0, 6.2832);
						ctx.stroke();
					}
					ctx.globalAlpha = 0.14; // the dot, with a halo
					ctx.beginPath();
					ctx.arc(x, y, 11, 0, 6.2832);
					ctx.fill();
					ctx.globalAlpha = 0.45;
					ctx.beginPath();
					ctx.arc(x, y, 4.5, 0, 6.2832);
					ctx.fill();
				}
			}

			if (reduced) {
				map.on('render', () => draw(0));
			} else {
				const loop = (now) => {
					if (gone) return;
					draw(now);
					requestAnimationFrame(loop);
				};
				requestAnimationFrame(loop);
			}
			map.on('error', () => {}); // offline, or a tile failed: the plain banner colour stays
		})();

		return () => {
			gone = true;
			map?.remove();
		};
	});
</script>

<div class="map" class:ready bind:this={container} aria-hidden="true"></div>

<style>
	/* The left two thirds of the banner, behind the title text, easing out at its right
	   edge into the plain banner colour the chart sits on. Below 1100px the banner stacks, and
	   the map spans it. */
	.map {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: 66.667%;
		mask-image: linear-gradient(to right, #000 82%, transparent 100%);
		opacity: 0;
		transition: opacity 0.8s;
		cursor: grab;
	}

	.map.ready {
		opacity: 1;
	}

	@media screen and (max-width: 1100px) {
		.map {
			width: 100%;
			mask-image: none;
		}
	}

	.map:active {
		cursor: grabbing;
	}

	/* The library's own canvas and container are styled by its stylesheet; this only
	   keeps its stray focus ring off. */
	.map :global(canvas) {
		outline: none;
	}
</style>
