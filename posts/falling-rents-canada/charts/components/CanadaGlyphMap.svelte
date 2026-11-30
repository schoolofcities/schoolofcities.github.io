<script>
    import { geoIdentity, geoPath } from 'd3';
    import { untrack } from 'svelte';
    import MapTooltip from './MapTooltip.svelte';
    import RentTooltipBody from './RentTooltipBody.svelte';
    import { FALLING_RENT_CLASS_COLORS, FALLING_RENT_DECLINE_COLOR } from '../colors.js';

    let {
        frames,              // [{ id: 'main', ... }, { id: 'bc' | 'on' | 'qc', fit, extent, region, rotation, order, row, ... }] — see the plotting-data notebook
        cities = [],         // [{ city, pct_change, base_rent, latest_rent }]; frame points index into this
        tiltDeg = 15,        // arrow lean from vertical, clockwise (chosen in the notebook by minimising arrow overlaps)
        keyTitle = ['Net change in asking rent, %'],   // legend caption, one string per line
        measure = 'nominal', // 'nominal' | 'real' — which net change the arrows show (real = after inflation)
        classBreaksNominal = [25, 50, 75],   // % change thresholds between the 4 size classes, nominal view
        classBreaksReal = [10, 25, 40],      // … and for the after-inflation view
        ariaLabel = 'Map of net change in asking rents by city',
        baseQuarter = '',    // pop-up: "Q1 2019"
        latestQuarter = '',  // pop-up: "Q1 2026"
        realYear = 2026,     // pop-up: the dollars after-inflation rents are expressed in
        scaleUp = null,      // pop-up: $ that fills the dollar bar to the right of its line (shared across the page's pop-ups)
        scaleDown = null,    // pop-up: $ that fills it to the left
        controlsAt = $bindable(null),  // where the chart's toggle goes, under the legend ({ right | left, top } px), so the page can place it
        controlsH = 0,       // height to keep free for it
    } = $props();

    // Four size classes: arrows get longer, thicker and darker with the class, stepping along an orange-to-plum spectrum (see constants.js).
    const CLASS_COLORS      = FALLING_RENT_CLASS_COLORS;
    const CLASS_LEN_FRAC    = [0.36, 0.58, 0.80, 1];    // share of the longest arrow length
    const CLASS_STROKE      = [2.1, 2.1, 2.7, 3.3];     // px — the first class (and a decline, drawn like it) as thick as the second
    const DECLINE_COLOR     = FALLING_RENT_DECLINE_COLOR;                // a value below zero (only possible after inflation) is drawn as a blue arrow pointing down
    const FALLBACK_WIDTH    = 700;  // px — used before the container is first measured
    const PAD_X             = 12;   // px — left/right gutter around the national map
    const TIP_GAP           = 6;    // px — gap between the tallest glyph tip and the top edge of its frame
    const MIN_HIT_HALF      = 8;    // px — minimum touch-target half-width
    const MIN_HIT_HEIGHT    = 16;   // px — minimum touch-target height
    const FADE_FRACTION     = 0.14; // share of the national map's height over which the northern crop fades out
    const OVERLAY_MIN_WIDTH = 600;  // px — narrower than this, insets form two rows and the key moves above the map
    const BC_WIDTH_FRAC     = 0.22; // desktop: Southern BC box width as a share of the map width
    const BC_MIN_WIDTH      = 150;  // px — floor, so Vancouver and Victoria keep room for their labels as the chart narrows
        const BC_GAP            = 30;   // px — gap between the national map's southern border and the BC box
    const LEADER_SPREAD     = 8;    // px — how far apart a region's leader lines land on its inset box
    const INSET_PAD         = 6;    // px — padding inside an inset box
    const INSET_GAP         = 8;    // px — gap between neighbouring inset boxes
    const CAPTION_H         = 18;   // px — room under each inset box for its title
    const MIN_LABEL_MAIN    = 500;  // px — the national map shows city labels only when at least this wide
    const KEY_SPACING       = 32;   // px — distance between legend arrows, all equal (the decline's included); as close as the labels allow without touching
    const BESIDE_KEY_SPACING = 40;  // px — 720, for its 11.5px labels
    const STRIP_KEY_SPACING = 37;   // px — the same, in the legend strip above the map (below the 1080 width)
    const KEY_TITLE_LINE    = 12;   // px — line height of the legend caption

    let containerWidth = $state(null);
    let width = $derived(containerWidth ?? FALLBACK_WIDTH);

    let main   = $derived(frames.find(f => f.id === 'main'));
    let insets = $derived(frames.filter(f => f.id !== 'main').sort((a, b) => a.order - b.order));

    let overlay  = $derived(width >= OVERLAY_MIN_WIDTH);
    let small    = $derived(width < 500);
    // Wide (the 1080 version): one larger national map with no insets, since there is room for every city on it, and all text at
    // 12px. Everything narrower is drawn exactly as before.
    const WIDE_MIN_WIDTH = 1000;  // px
    const WIDE_KEY_SPACING = 38;  // px between legend arrows: as close as the 12px labels under them allow ("Decline" sits to the side)
    const WIDE_KEY_LINE = 15;     // px line height of the legend caption at 12px
    const KEY_TITLE_NUDGE_Y = 10; // px down — wide: the legend caption, from just above the tallest arrow under it
    let wide     = $derived(width >= WIDE_MIN_WIDTH);
    let keyLine  = $derived(wide ? WIDE_KEY_LINE : beside ? BESIDE_KEY_LINE : KEY_TITLE_LINE);
    // 720: the toggle and the hint under it sit to the right of the legend strip (at 360 there isn't room, so the toggle goes under it)
    let beside   = $derived(overlay && !wide);
    const STRIP_TOP_BESIDE = 10;  // px — 720: the legend strip starts this far down
    const BESIDE_CAPTION_DROP = 10;  // px — 720: the legend caption, down from the strip's top toward the arrows
    const SMALL_HINT_H     = 34;  // px — 360: room under the toggle for the hint
    const BESIDE_KEY_LINE  = 14;  // px — 720: line height of the legend caption at 11.5px
    const BESIDE_GAP     = 48;   // px between the legend's right edge and the toggle
    const BESIDE_BLOCK_H = 56;   // px — the toggle and the hint under it, roughly, for centring them on the legend's arrows

    // Wide: one inset, the Windsor–Quebec City corridor (the cities of the Southern Ontario and Southern Quebec insets), placed in
    // the blank space at the bottom left. Built from the national map's own coordinates, rotated so the corridor lies flat, since
    // the two insets' data are each rotated about their own centre and so can't be joined.
    const CORRIDOR_ANGLE  = -41;  // degrees, anticlockwise: Windsor to Quebec City runs about 41° up from the horizontal
    const CORRIDOR_PAD    = 45;   // km of land kept beyond the outermost cities, at each side
    const CORRIDOR_W_FRAC = 0.44; // the inset's width as a share of the map width…
    const CORRIDOR_EXTRA  = 10;   // …plus this many px, and it starts at the chart's left edge (in line with the hint above), not inset by PAD_X
    const CORRIDOR_GAP    = 26;   // px between Canada's southern border and the top of the inset
    // Hand nudges, px to the right (negative = left), to ease overlaps between neighbouring arrows in the corridor inset only
    const WIDE_LABEL_NUDGE_Y = { 'Vancouver': 6 };   // px down, national map labels, wide only
    // Corridor inset labels pinned under their arrow: the lines each is set on, and whether it takes its arrow's colour
    const CORRIDOR_PINS = {
        'Toronto': { lines: ['Toronto'], colour: true, dy: -3 },
        'Windsor': { lines: ['Windsor'], dx: 2, dy: -1 },
        'Quebec City': { lines: ['Quebec', 'City'] },
        'Sherbrooke': { lines: ['Sherbrooke'] },
    };
    const CORRIDOR_LABEL_NUDGE_Y = {};                 // px down (negative = up), the corridor inset's other labels
    const CORRIDOR_HIDE = new Set(['London']);         // corridor labels left off (hover or tap still names them)
    const COLOUR_LABELS = new Set(['Toronto']);        // labels drawn in their arrow's colour, at every width
    // Wide: province names on the national map. Abbreviated for the small Maritime provinces; [dx, dy] px nudges where the
    // middle of a province lands on arrows.
    const SHORT_PROVINCES = new Set(['New Brunswick', 'Nova Scotia', 'Prince Edward Island']);
    const PROVINCE_LINES = { 'British Columbia': ['British', 'Columbia'] };   // names set on more than one line
    const NO_PROVINCE_LABEL = new Set(['Prince Edward Island']);   // no city of the 40 is there, so no name either
    const PROVINCE_LABEL_NUDGE = {
        'British Columbia': [0, -67], 'Alberta': [0, -65], 'Saskatchewan': [6, -53], 'Ontario': [25, 10],
        'Newfoundland and Labrador': [0, 9], 'Prince Edward Island': [18, -5], 'New Brunswick': [-9, -4], 'Nova Scotia': [40, -10],
    };
    // 360: hand fixes in its insets (bc, on, qc): labels pinned under their arrow, and px nudges right (negative = left) to ease overlaps
    const SMALL_PINS  = { qc: { 'Montreal': { lines: ['Montreal'] } }, on: { 'Toronto': { lines: ['Toronto'], colour: true } } };
    const SMALL_NUDGE = { on: { 'Kitchener–Cambridge–Waterloo': -8, 'Guelph': 3, 'Brantford': -4, 'Hamilton': 4 } };
    const BESIDE_CORRIDOR_NUDGE = { 'Toronto': -2 };   // 720: further px nudges in the corridor inset, on top of those above
    const CORRIDOR_NUDGE  = { 'Toronto': -4, 'St. Catharines–Niagara': 2, 'Guelph': 2, 'Kitchener–Cambridge–Waterloo': -2 };
    let corridor = $derived.by(() => {
        const ids = new Set(insets.filter((f) => f.id !== 'bc').flatMap((f) => f.points.map((p) => p.i)));
        const pts = main.points.filter((p) => ids.has(p.i));
        const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
        const a = (CORRIDOR_ANGLE * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
        const rot = ([x, y]) => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos];
        const unrot = ([x, y]) => [cx + (x - cx) * cos + (y - cy) * sin, cy - (x - cx) * sin + (y - cy) * cos];
        const points = pts.map((p) => { const [x, y] = rot([p.x, p.y]); return { ...p, x, y }; });
        const fit = [
            Math.min(...points.map((p) => p.x)) - CORRIDOR_PAD, Math.min(...points.map((p) => p.y)) - CORRIDOR_PAD,
            Math.max(...points.map((p) => p.x)) + CORRIDOR_PAD, Math.max(...points.map((p) => p.y)) + CORRIDOR_PAD,
        ];
        const deep = (c) => (typeof c[0] === 'number' ? rot(c) : c.map(deep));
        const labels = insets.filter((f) => f.id !== 'bc').flatMap((f) => f.labels)
            .filter((l, j, all) => all.findIndex((m) => m.i === l.i) === j);
        return {
            id: 'corridor', title: '', rotation: CORRIDOR_ANGLE, ids,   // no title: the outline and leader lines say where it is
            fit, extent: fit, points, labels,
            region: [[fit[0], fit[1]], [fit[2], fit[1]], [fit[2], fit[3]], [fit[0], fit[3]]].map(unrot),
            provinces: { type: 'FeatureCollection', features: main.provinces.features.map((ft) => ({ ...ft, geometry: { ...ft.geometry, coordinates: deep(ft.geometry.coordinates) } })) },
        };
    });
    let maxLen   = $derived(Math.min(70, Math.max(38, width * 0.10)));    // px length of the longest arrow
    let fontSize = $derived(small ? 11 : 12);

    const valueOf   = (c) => (measure === 'real' ? c.real_pct : c.pct_change);
    let classBreaks = $derived(measure === 'real' ? classBreaksReal : classBreaksNominal);
    // Switching the view grows or shrinks each arrow from its length in one view to its length in the other (its colour fades,
    // in CSS): 0 = before inflation, 1 = after. Labels and hover areas follow the chosen view at once. None for reduced motion.
    const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let MIX_TARGET = $derived(measure === 'real' ? 1 : 0);
    const MIX_MS = 500;
    // Runs mix from where it is to the chosen view's end, eased, on each switch (at once for reduced motion)
    let mix = $state(untrack(() => MIX_TARGET));   // starts at the chosen view, no animation
    $effect(() => {
        const to = MIX_TARGET, from = untrack(() => mix);
        if (from === to) return;
        if (reduceMotion) { mix = to; return; }
        const start = performance.now();
        const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);   // cubic in-out
        let raf;
        const step = (now) => {
            const k = Math.min(1, (now - start) / MIX_MS);
            mix = from + (to - from) * ease(k);
            if (k < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    });
    // A decline (v < 0) gets no size class: it is drawn at the shortest length, in its own colour, pointing the other way
    const classOfWith = (v, breaks) => (v < 0 ? 0 : breaks.filter(b => v >= b).length);   // 0 … breaks.length
    const classOf   = (v, b = classBreaks) => classOfWith(v, b);
    // Length is by the size of the change, either way: a 15% decline is as long as a 10–25% increase
    const lenFor    = (v, b = classBreaks) => maxLen * CLASS_LEN_FRAC[classOfWith(Math.abs(v), b)];
    const strokeFor = (v, b = classBreaks) => CLASS_STROKE[classOf(v, b)] * (small ? 0.9 : 1);   // a decline (class 0) is drawn exactly like the 0–10 arrow, just blue and pointing down
    const colorFor  = (v) => (v < 0 ? DECLINE_COLOR : CLASS_COLORS[classOf(v)]);
    // The longest an arrow can be in EITHER view, so the layout (headroom above each frame) is the same in both and nothing moves when the view is switched
    const layoutLen = (c) => maxLen * CLASS_LEN_FRAC[Math.max(classOfWith(Math.abs(c.pct_change), classBreaksNominal), classOfWith(Math.abs(c.real_pct), classBreaksReal))];
    // The legend's decline arrow starts on the same line as the others and points down, by this much (px): the legend's labels
    // and caption sit below it. It is drawn as long as the arrow of the class the map's one decline (-15%) falls in.
    // The class of the map's largest decline (after inflation; e.g. Toronto's -15.3%), so the legend's decline arrow is the same
    // length as the one on the map, whatever the breaks are
    let declineKeyClass = $derived(classOfWith(Math.abs(Math.min(0, ...cities.map((c) => c.real_pct))), classBreaksReal));
    const DECLINE_LABEL_ROOM = 48;   // px — where the legend starts at the map's left edge, room for "Decline" to the left of its dot
    let keyDrop = $derived(Math.ceil(Math.abs(Math.cos((tiltDeg * Math.PI) / 180)) * maxLen * CLASS_LEN_FRAC[declineKeyClass]));
    // Short labels (the legend caption carries the % sign): "0–25", "25–50", "50–75", "75+"
    let classLabels = $derived(classBreaks.map((b, i) => `${i === 0 ? 0 : classBreaks[i - 1]}–${b}`).concat(`${classBreaks[classBreaks.length - 1]}+`));
    // A value inside each class, used to draw the legend arrows
    let classKeyValues = $derived.by(() => {
        const b = classBreaks, last = b.length - 1;
        return [b[0] * 0.6, ...b.slice(1).map((v, i) => (b[i] + v) / 2), b[last] + (b[last] - (b[last - 1] ?? 0)) * 0.6];
    });

    // Headroom above a frame = just enough that its tallest glyph tip stays inside the frame
    function headroomFor(points, top, k) {
        return Math.ceil(Math.max(
            TIP_GAP,
            ...points.map(p => layoutLen(cities[p.i]) - (top - p.y) * k + TIP_GAP),
        ));
    }

    // Planar km → px. geoIdentity is x' = k·x + tx, y' = −k·y + ty once reflectY is on.
    // (x0, y1) is the frame coordinate that lands at the pixel (left, top).
    function makeProjection(x0, y1, k, left, top) {
        return geoIdentity().reflectY(true).scale(k).translate([left - x0 * k, top + y1 * k]);
    }

    // ── Layout ────────────────────────────────────────────────────────────────
    // Desktop: national map on top; Southern BC sits in the blank space just south of BC; Southern Ontario and Southern
    // Quebec span the full width in one row underneath; the legend fills the blank space between the BC box and Ontario's outline.
    // Phone: the legend is a strip above the map and the insets pack into two rows.

    let layout = $derived.by(() => {
        const innerW = width - PAD_X * 2;

        // Below the 1080 width, the legend is a strip above the map, laid out like the wide one: the caption (two lines), then
        // the arrows on one line, then the toggle under them, clear of the decline arrow's tip
        const stripTop = beside ? STRIP_TOP_BESIDE : 0;
        // Where there's room (720), the toggle and the hint go to the right of the legend instead, centred on its arrows.
        const keyOriginY = stripTop + 12 + keyLine + 6 + maxLen;
        const legendBottom = keyOriginY + Math.max(keyDrop, 18);
        const stripControlsTop = beside
            ? Math.max(0, Math.round(keyOriginY - (maxLen - 16) / 2 - BESIDE_BLOCK_H / 2))
            : legendBottom + 10;
        const keyH    = wide ? 0 : beside ? legendBottom + 8 : stripControlsTop + controlsH + SMALL_HINT_H;
        const kMain   = innerW / (main.extent[2] - main.extent[0]);
        const mainH   = (main.extent[3] - main.extent[1]) * kMain;
        const mainTop = keyH + headroomFor(main.points, main.extent[3], kMain);
        const mainBottom = mainTop + mainH;
        const mainProj = makeProjection(main.extent[0], main.extent[3], kMain, PAD_X, mainTop);

        // Box size for one inset at scale k
        const size = (f, k) => {
            const hr = Math.max(INSET_PAD, headroomFor(f.points, f.fit[3], k));
            const mapH = (f.fit[3] - f.fit[1]) * k;
            return { f, k, hr, mapH, bw: (f.fit[2] - f.fit[0]) * k + INSET_PAD * 2, bh: hr + mapH + INSET_PAD };
        };

        const boxes = [];
        let y = mainBottom + (overlay ? 16 : 12);
        let bcBox = null;

        // Wide: the national map, and the corridor inset at its bottom left, just below Canada's southern border there (the chart
        // grows taller only if the inset doesn't fit above the map's bottom edge).
        if (wide) {
            const cf = corridor;
            const k = (innerW * CORRIDOR_W_FRAC + PAD_X + CORRIDOR_EXTRA - INSET_PAD * 2) / (cf.fit[2] - cf.fit[0]);
            const s = size(cf, k);
            const x0 = 0, x1 = s.bw;
            let border = -Infinity;
            const walk = (c) => {
                if (typeof c[0] !== 'number') return c.forEach(walk);
                const [x, y] = mainProj(c);
                if (x >= x0 && x <= x1) border = Math.max(border, y);
            };
            main.provinces.features.forEach((ft) => walk(ft.geometry.coordinates));
            const top = Math.max(border + CORRIDOR_GAP, mainBottom - s.bh - CAPTION_H);
            const box = { x: x0, y: top, w: s.bw, h: s.bh };
            boxes.push({ ...s, box });
            // the toggle sits under the legend's labels, clear of the decline arrow's tip
            const controlsTop = mainBottom - 20 + Math.max(keyDrop, 20) + 14;
            return { kMain, mainH, mainTop, mainBottom, keyH, boxes, bcBox, mainProj, controlsTop,
                height: Math.max(mainBottom + 16 + keyLine + keyDrop, top + s.bh + CAPTION_H, controlsTop + controlsH + 4) };
        }

        if (overlay) {
            const bc = insets.find(f => f.id === 'bc');
            if (bc) {
                const ringBottom = Math.max(...bc.region.map(pt => mainProj(pt)[1]));
                const k = (Math.max(innerW * BC_WIDTH_FRAC, BC_MIN_WIDTH) - INSET_PAD * 2) / (bc.fit[2] - bc.fit[0]);
                const s = size(bc, k);
                bcBox = { x: 0, y: ringBottom + BC_GAP, w: s.bw, h: s.bh };   // at the chart's left edge, in line with the legend strip's caption
                boxes.push({ ...s, box: bcBox });
                y = Math.max(y, bcBox.y + bcBox.h + CAPTION_H + 6);
            }
        }

        // 720: in place of the Southern Ontario and Southern Quebec insets, the 1080 version's Windsor–Quebec City corridor, full width
        const rest = beside ? [corridor] : insets.filter(f => !(overlay && f.id === 'bc'));
        const rowGroups = overlay ? [rest] : [0, 1].map(r => insets.filter(f => f.row === r)).filter(r => r.length);

        for (const row of rowGroups) {
            // Box widths are proportional to each inset's visible width times its zoom factor
            const fitW = f => (f.fit[2] - f.fit[0]) * (f.zoom ?? 1);
            const rowW = overlay ? width : innerW;   // 720: the Ontario and Quebec boxes span the chart's full width, edge to edge
            const avail = rowW - (row.length - 1) * INSET_GAP - row.length * INSET_PAD * 2;
            const kBase = avail / row.reduce((sum, f) => sum + fitW(f), 0);

            const sized = row.map(f => size(f, kBase * (f.zoom ?? 1)));
            // every box in a row gets the row's height; spare height is split above/below the map
            const rowH = Math.max(...sized.map(s => s.bh));
            let x = overlay ? 0 : PAD_X;
            for (const s of sized) {
                boxes.push({ ...s, hr: s.hr + (rowH - s.bh) / 2, box: { x, y, w: s.bw, h: rowH } });
                x += s.bw + INSET_GAP;
            }
            y += rowH + CAPTION_H + 6;
        }

        return { kMain, mainH, mainTop, mainBottom, keyH, keyOriginY, boxes, bcBox, mainProj, controlsTop: stripControlsTop, height: y - 6 };
    });

    // ── Glyphs ────────────────────────────────────────────────────────────────

    let theta = $derived((tiltDeg * Math.PI) / 180);
    let ux = $derived(Math.sin(theta));    // unit vector along the arrow (screen coords, y down)
    let uy = $derived(-Math.cos(theta));
    let px = $derived(Math.cos(theta));    // perpendicular to it
    let py = $derived(Math.sin(theta));

    // One arrow at pixel (x, y) for value v. Shared by the data arrows and the legend.
    // An arrow's drawn shape at (x, y): signed length s (negative = a decline, pointing down) and shaft width sw
    function arrowShape(x, y, s, sw) {
        const len = Math.abs(s);
        const dir = s < 0 ? -1 : 1;                              // a decline points the opposite way (down and to the left)
        const dx = dir * ux, dy = dir * uy;
        const tipX = x + dx * len, tipY = y + dy * len;
        const head = Math.min(len, 2.4 * sw + 3.2);
        const hw = head * 0.36;
        const baseX = tipX - dx * head, baseY = tipY - dy * head;   // where the head meets the shaft
        return {
            tipX, tipY, radius: sw * 0.9 + 0.6,
            shaft: { x1: x, y1: y, x2: baseX + dx, y2: baseY + dy },
            points: `${tipX},${tipY} ${baseX + px * hw},${baseY + py * hw} ${baseX - px * hw},${baseY - py * hw}`,
        };
    }
    // Its signed length and width in a view (v the value, b that view's class breaks)
    const arrowSize = (v, b) => ({ s: (v < 0 ? -1 : 1) * lenFor(v, b), sw: strokeFor(v, b) });

    // An arrow as drawn while the view changes: between its two views' sizes (the arrow as it stands when there's no change)
    function tweenGlyph(g, t) {
        if (!g.views || t === (measure === 'real' ? 1 : 0)) return g;
        const a = g.views.nom, b = g.views.real;
        const sw = a.sw + (b.sw - a.sw) * t;
        return { ...g, sw, ...arrowShape(g.x, g.y, a.s + (b.s - a.s) * t, sw) };
    }

    function makeGlyph(x, y, v, views = null) {
        const cls = classOf(v);
        const len = lenFor(v);
        const sw = strokeFor(v);
        const dir = v < 0 ? -1 : 1;
        const dx = dir * ux, dy = dir * uy;
        const shape = arrowShape(x, y, dir * len, sw);
        const { tipX, tipY } = shape;
        const pad = 6;
        const g = {
            x, y, len, v, cls, sw, color: colorFor(v), views,
            ...shape,
            hitMinX: Math.min(x, tipX) - pad, hitW: Math.abs(tipX - x) + pad * 2,
            hitMinY: Math.min(y, tipY) - pad, hitH: Math.abs(tipY - y) + pad * 2,
            samples: [],
        };
        for (let t = 0; t <= len; t += 5) g.samples.push([x + dx * t, y + dy * t, sw / 2 + 1]);
        return g;
    }

    // ── Label placement ───────────────────────────────────────────────────────
    // Labels are tried in priority order (major cities first). Each is put at the nearest free spot around its OWN city dot
    // (arrows lean up-right, so the clear sides are usually right, left and below), rejecting any spot that
    //   • hits an arrow or an already-placed label, or
    //   • sits closer to another city's dot than to its own (which would read as that city's label).
    // If no spot within MAX_LABEL_DIST fits, the label is left off — hover / tap still names the city.

    const SHAFT_CLEARANCE = 9;   // px along an arrow from its dot that stays off-limits to other cities' labels, even when crossings are tolerated
    const MAX_LABEL_DIST = 34;   // px — farthest the nearest edge of a label may be from its dot
    const LEADER_MIN = 8;        // px — a label further than this from its dot gets a thin leader line, so there is no doubt whose it is
    const CLEAR_MARGIN = 2.5;    // px — in the first passes the label must be at least this much nearer its own dot than to any other dot

    function rectHitsCircle(r, cx, cy, rad) {
        const nx = Math.max(r[0], Math.min(cx, r[2])), ny = Math.max(r[1], Math.min(cy, r[3]));
        return (nx - cx) ** 2 + (ny - cy) ** 2 < rad * rad;
    }
    const distToRect = (r, px, py) => Math.hypot(Math.max(r[0] - px, 0, px - r[2]), Math.max(r[1] - py, 0, py - r[3]));

    function placeLabels(glyphs, order, bounds, reserved = []) {
        const byIndex = new Map(glyphs.map(g => [g.i, g]));
        const allSamples = glyphs.flatMap(g => g.samples.map(s => ({ s, owner: g.i, t: Math.hypot(s[0] - g.x, s[1] - g.y) })));
        const placed = [...reserved], labels = [];
        const cw = fontSize * 0.52;

        for (const entry of order) {
            const g = byIndex.get(entry.i);
            if (!g || g.faint) continue;
            const text = entry.text ?? cities[g.i].city;
            const w = text.length * cw + 2;

            // Every spot beside / below / above the dot, nearest first
            const spots = [];
            for (const dy of [4, 15, -6, 26, -17, 37, -28, 48, -39]) {
                spots.push({ anchor: 'start', x: g.x + 7, y: g.y + dy, x0: g.x + 7 });
                spots.push({ anchor: 'end',   x: g.x - 7, y: g.y + dy, x0: g.x - 7 - w });
            }
            for (const dy of [16, 28, 40, 52]) {
                spots.push({ anchor: 'middle', x: g.x,     y: g.y + dy, x0: g.x - w / 2 });
                spots.push({ anchor: 'start',  x: g.x + 4, y: g.y + dy, x0: g.x + 4 });
                spots.push({ anchor: 'end',    x: g.x - 4, y: g.y + dy, x0: g.x - 4 - w });
            }
            for (const c of spots) {
                c.r = [c.x0, c.y - fontSize + 2, c.x0 + w, c.y + 2];
                // closeness = gap between the dot and the label's nearest edge (so long names aren't penalised), centre distance as a tie-break
                c.d = distToRect(c.r, g.x, g.y) + 0.02 * Math.hypot((c.r[0] + c.r[2]) / 2 - g.x, (c.r[1] + c.r[3]) / 2 - g.y);
            }
            spots.sort((a, b) => a.d - b.d);

            // Tried in order: (1) touches nothing and is clearly nearest its own dot; (2) the same, with the margin waived;
            // then, major cities only, (3)/(4) the same again but a spot may cross another city's arrow shaft — never its dot, never this
            // city's own arrow — because the label's white halo keeps it readable and a missing major city reads worse than a crossing.
            const passes = entry.major
                ? [{ cross: false, margin: CLEAR_MARGIN }, { cross: false, margin: 0 }, { cross: true, margin: CLEAR_MARGIN }, { cross: true, margin: 0 },
                   { cross: true, margin: null, maxD: 60 }]   // last resort for a major city: anywhere it fits, tied to its dot by a leader line
                : [{ cross: false, margin: CLEAR_MARGIN }, { cross: false, margin: 0 }];
            let done = false;
            for (const pass of passes) {
                for (const c of spots) {
                    if (c.d > (pass.maxD ?? MAX_LABEL_DIST)) break;
                    const r = c.r;
                    if (r[0] < bounds.x0 || r[2] > bounds.x1 || r[1] < bounds.y0 || r[3] > bounds.y1) continue;
                    if (placed.some(p => r[0] < p[2] && r[2] > p[0] && r[1] < p[3] && r[3] > p[1])) continue;
                    if (allSamples.some(({ s, owner, t }) => {
                        if (!rectHitsCircle(r, s[0], s[1], s[2])) return false;
                        if (owner === g.i) return t >= 6;                     // a glyph's own first few pixels (its base) don't count against its label
                        return !pass.cross || t < SHAFT_CLEARANCE;
                    })) continue;
                    const own = distToRect(r, g.x, g.y);
                    const nx = Math.max(r[0], Math.min(g.x, r[2])), ny = Math.max(r[1], Math.min(g.y, r[3]));   // the point of the label nearest the dot
                    if (pass.margin !== null) {
                        if (own > LEADER_MIN) {
                            // a leader line will tie this label to its dot, so it may sit further away — but the line must not run past another city's dot,
                            // and no other dot may touch the label
                            const segLen2 = (nx - g.x) ** 2 + (ny - g.y) ** 2 || 1;
                            if (glyphs.some(o => {
                                if (o.i === g.i) return false;
                                if (distToRect(r, o.x, o.y) < 4) return true;
                                const t = Math.max(0, Math.min(1, ((o.x - g.x) * (nx - g.x) + (o.y - g.y) * (ny - g.y)) / segLen2));
                                return Math.hypot(o.x - (g.x + t * (nx - g.x)), o.y - (g.y + t * (ny - g.y))) < o.radius + 3;
                            })) continue;
                        } else {
                            // right beside its dot: no other city's dot may be as near to the label as ours
                            const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
                            const ownC = Math.hypot(cx - g.x, cy - g.y);
                            if (glyphs.some(o => {
                                if (o.i === g.i) return false;
                                const d = distToRect(r, o.x, o.y);
                                if (pass.margin > 0) return d < own + pass.margin;
                                return d < own - 0.5 || (Math.abs(d - own) <= 0.5 && Math.hypot(cx - o.x, cy - o.y) <= ownC);
                            })) continue;
                        }
                    }
                    placed.push(r);
                    // far from its dot? a thin leader line makes the attribution explicit
                    let lead = null;
                    if (own > LEADER_MIN) {
                        const len = Math.hypot(nx - g.x, ny - g.y) || 1;
                        const gapStart = g.radius + 1.5;
                        lead = { x1: g.x + (nx - g.x) / len * gapStart, y1: g.y + (ny - g.y) / len * gapStart, x2: nx - (nx - g.x) / len * 1.5, y2: ny - (ny - g.y) / len * 1.5 };
                    }
                    labels.push({ key: g.i, x: c.x, y: c.y, anchor: c.anchor, text, lead });
                    done = true;
                    break;
                }
                if (done) break;
            }
        }
        return labels;
    }

    function buildFrame(f, projection, bounds, showLabels, isMain, reserved = [], order = f.labels) {
        const glyphs = f.points.map(p => {
            const [px0, y] = projection([p.x, p.y]);
            const x = px0 + (f.id === 'corridor' ? (CORRIDOR_NUDGE[cities[p.i].city] ?? 0) + (beside ? (BESIDE_CORRIDOR_NUDGE[cities[p.i].city] ?? 0) : 0)
                : !overlay && !isMain ? (SMALL_NUDGE[f.id]?.[cities[p.i].city] ?? 0) : 0);
            // a city an inset covers is drawn faint on the national map (when wide, the corridor inset's cities)
            const c = cities[p.i];
            const views = { nom: arrowSize(c.pct_change, classBreaksNominal), real: arrowSize(c.real_pct, classBreaksReal) };
            return { ...makeGlyph(x, y, valueOf(c), views), i: p.i, faint: isMain && (wide ? corridor.ids.has(p.i) : p.in_inset) };
        });
        // Longest first, so shorter glyphs draw on top where they overlap; faint (inset-covered) ones sit underneath
        glyphs.sort((a, b) => (b.faint - a.faint) || (b.v - a.v));
        const pathGen = geoPath(projection);

        // Corridor inset: some labels are pinned, centred just under their arrow's lowest point (its dot, or the tip of a
        // decline), on one or more lines; the other labels keep clear of them. Toronto's is also in its arrow's colour, so the
        // one city where rents fell after inflation is easy to find.
        const pinned = [];
        const pins = f.id === 'corridor' ? CORRIDOR_PINS : !overlay ? (SMALL_PINS[f.id] ?? {}) : {};
        const hide = f.id === 'corridor' ? CORRIDOR_HIDE : new Set();
        const nudgeY = f.id === 'corridor' ? CORRIDOR_LABEL_NUDGE_Y : {};
        order = order.filter((l) => !hide.has(cities[l.i].city));
        if (showLabels) {
            for (const [name, pin] of Object.entries(pins)) {
                const t = glyphs.find((g) => cities[g.i].city === name);
                if (!t) continue;
                const low = t.tipY > t.y ? { x: t.tipX, y: t.tipY } : { x: t.x, y: t.y + t.radius };
                const w = Math.max(...pin.lines.map((s) => s.length)) * fontSize * 0.52 + 2;
                const y = low.y + fontSize + 3 + (pin.dy ?? 0);
                const lineH = fontSize + 2;
                low.x += pin.dx ?? 0;
                pinned.push({ key: t.i, x: low.x, y, anchor: 'middle', text: pin.lines.join(' '), lines: pin.lines, lineH, lead: null, color: pin.colour ? t.color : undefined });
                reserved = [...reserved, [low.x - w / 2, y - fontSize + 2, low.x + w / 2, y + 2 + lineH * (pin.lines.length - 1)]];
                order = order.filter((l) => cities[l.i].city !== name);
            }
        }
        const placed = showLabels ? placeLabels(glyphs, order, bounds, reserved) : [];
        // Hand nudges to placed labels, px down (a leader line, if any, still ends at its label); and Toronto's label in its
        // arrow's colour, so the one city where rents fell after inflation is easy to find
        for (const l of placed) {
            const dy = nudgeY[cities[l.key].city] ?? 0;
            if (dy) {
                l.y += dy;
                if (l.lead) l.lead = { ...l.lead, y2: l.lead.y2 + dy };
            }
            if (COLOUR_LABELS.has(cities[l.key].city)) l.color = glyphs.find((g) => g.i === l.key)?.color;
        }
        return {
            id: f.id, glyphs,
            labels: [...placed, ...pinned],
            paths: f.provinces.features.map(ft => pathGen(ft)),
        };
    }

    // Everything the SVG draws, derived from the layout above
    let drawn = $derived.by(() => {
        const L = layout;
        const mainProj = L.mainProj;
        // On desktop the BC box (or, when wide, the corridor box) sits over part of the national map's blank margin: keep national
        // labels out from under it (and its caption)
        const over = wide ? L.boxes[0]?.box : L.bcBox;
        const mainReserved = over ? [[over.x - 2, over.y - 2, over.x + over.w + 2, over.y + over.h + CAPTION_H + 4]] : [];
        // Wide: there is no BC inset, so the national map labels Vancouver too (after its own, majors first). Not Victoria,
        // whose label crowded Vancouver's; hover or tap still names it.
        const mainOrder = wide
            ? [...main.labels, ...(insets.find(f => f.id === 'bc')?.labels ?? [])]
                .filter((l, j, all) => all.findIndex(m => m.i === l.i) === j)
                .filter(l => cities[l.i].city !== 'Victoria')
                .sort((a, b) => (b.major === true) - (a.major === true))
            : main.labels;
        const mainFrame = buildFrame(main, mainProj,
            { x0: 0, x1: width, y0: L.keyH, y1: L.mainBottom }, width >= MIN_LABEL_MAIN, true, mainReserved, mainOrder);
        // Wide: hand nudges to the national map's labels, px down; a label's leader line keeps its start at the dot and ends
        // at the label again.
        if (wide) {
            for (const l of mainFrame.labels) {
                const dy = WIDE_LABEL_NUDGE_Y[cities[l.key].city] ?? 0;
                if (!dy) continue;
                l.y += dy;
                if (l.lead) l.lead = { ...l.lead, y2: l.lead.y2 + dy };
            }
        }

        const insetFrames = L.boxes.map(b => {
            const proj = makeProjection(b.f.fit[0], b.f.fit[3], b.k, b.box.x + INSET_PAD, b.box.y + b.hr);
            const bounds = { x0: b.box.x + 2, x1: b.box.x + b.box.w - 2, y0: b.box.y + 2, y1: b.box.y + b.box.h - 2 };
            // keep labels clear of the north arrow (drawn only where the inset is rotated, and only at 360)
            const rot = (b.f.rotation * Math.PI) / 180;
            const north = b.f.rotation && !wide && !beside
                ? { x: b.box.x + b.box.w - 22, y: b.box.y + b.box.h - 18, dx: -Math.sin(rot), dy: -Math.cos(rot) }
                : null;
            const reserved = north
                ? [[north.x - 10, north.y - 26, north.x + 10, north.y + 8]]
                : [];
            const fr = buildFrame(b.f, proj, bounds, true, false, reserved);

            // outline of this inset's region on the national map + leader lines to the box (desktop only)
            const ring = b.f.region.map(([x, y]) => mainProj([x, y]));
            const low = [...ring].sort((a, c) => c[1] - a[1]).slice(0, 2).sort((a, c) => a[0] - c[0]);   // two lowest corners, left → right
            // Lines land on the box's top edge just outside the region's own width (clamped to the box), so they stay short and don't sweep across the map
            const land = (x) => Math.max(b.box.x, Math.min(b.box.x + b.box.w, x));
            let lines = overlay ? [
                { x1: low[0][0], y1: low[0][1], x2: land(low[0][0] - LEADER_SPREAD), y2: b.box.y },
                { x1: low[1][0], y1: low[1][1], x2: land(low[1][0] + LEADER_SPREAD), y2: b.box.y },
            ] : [];
            // The corridor inset (wide; at 720 it is under the map, so it takes the two lines above): one line, from the middle of its right side to the middle of the dashed outline's left
            // side on the national map (the outline's corners run bottom left, bottom right, top right, top left, so its left
            // side is between the first and the last)
            // 720: one line, from the middle of the outline's lowest side to the middle of the box's top
            if (beside) {
                const mids = ring.map((pt, i) => { const q = ring[(i + 1) % ring.length]; return [(pt[0] + q[0]) / 2, (pt[1] + q[1]) / 2]; });
                const m = mids.reduce((a, c) => (c[1] > a[1] ? c : a));
                lines = [{ x1: m[0], y1: m[1], x2: b.box.x + b.box.w / 2, y2: b.box.y }];
            }
            if (b.f.id === 'corridor' && wide) {
                const [l0, l1] = [ring[0], ring[3]];
                lines = [{ x1: b.box.x + b.box.w, y1: b.box.y + b.box.h / 2, x2: (l0[0] + l1[0]) / 2, y2: (l0[1] + l1[1]) / 2 }];
            }
            return {
                ...fr, title: beside ? '' : b.f.title, box: b.box, lines, north, ringMaxX: Math.max(...ring.map(p => p[0])), ringPts: ring,
                ring: 'M' + ring.map(p => p.join(',')).join('L') + 'Z',
            };
        });

        // Legend: desktop → blank US-side space between the BC box and Ontario's outline, bottom-aligned with the BC box;
        // phone → strip above the national map
        let origin, spacing = KEY_SPACING;
        // The legend: a decline arrow first (in both views, so the legend never changes shape), then the size classes
        const keyItems = [
            { v: -classKeyValues[declineKeyClass], label: 'Decline' },
            ...classKeyValues.map((v, j) => ({ v, label: classLabels[j] })),
        ];
        const n = keyItems.length - 1;
        const keyW = (j) => j * spacing;    // x offset of legend slot j: every slot the same distance apart, the decline's included
        if (wide) {
            // Wide: bottom right, over the Atlantic, like the desktop legend, with more room between its arrows for 12px labels
            spacing = WIDE_KEY_SPACING;
            const rightEdge = width - PAD_X - 14;
            origin = { x: rightEdge - keyW(n), y: L.mainBottom - 20 };
        } else {
            // The strip above the map, at its left, with room for "Decline" to the left of its dot, and its arrows far enough
            // apart that "10–25" and "25–50" don't touch
            spacing = beside ? BESIDE_KEY_SPACING : STRIP_KEY_SPACING;
            origin = { x: PAD_X + 14 + DECLINE_LABEL_ROOM, y: L.keyOriginY };
        }
        // Every arrow's dot sits on its slot, evenly spaced, on the same line; the decline's arrow points down from it. An
        // increase's label sits centred under its dot; "Decline" sits to the left of its dot, on the same line, clear of its arrow.
        const key = keyItems.map((it, j) => {
            const slotX = origin.x + keyW(j);
            const g = makeGlyph(slotX, origin.y, it.v);
            return it.v < 0
                ? { ...g, label: it.label, lx: slotX - g.radius - 5, ly: origin.y + 4, anchor: 'end' }
                : { ...g, label: it.label, lx: slotX, ly: origin.y + (wide ? 16 : 14), anchor: 'middle' };
        });
        // The caption: above the arrows, left-aligned with the start of "Decline" (an estimate here; measured once drawn, below).
        // In the strip, at its top; wide, just above the tallest arrow under it.
        let keyTitleX = key[0].lx - key[0].label.length * fontSize * 0.56;
        let keyTitleY = (beside ? STRIP_TOP_BESIDE + BESIDE_CAPTION_DROP : 0) + 12;
        let keyTitleAnchor = 'start';
        let keyTitleLines = keyTitle;
        if (wide) {
            // On its two lines (split at the comma), just above the tallest arrow under it, then a hand nudge down
            const charW = fontSize * 0.62;   // bold
            keyTitleLines = keyTitle;
            const x1 = keyTitleX + Math.max(...keyTitleLines.map((l) => l.length)) * charW;
            const under = key.filter((g) => Math.max(g.x, g.tipX) + 4 >= keyTitleX && Math.min(g.x, g.tipX) - 4 <= x1);
            const top = Math.min(...under.map((g) => Math.min(g.tipY, g.y)));
            keyTitleY = top - 8 - keyLine * (keyTitleLines.length - 1) + KEY_TITLE_NUDGE_Y;
        }
        // Wide: a faint name for each province, at the middle of the part that shows (the national map is cropped at the north),
        // nudged by hand where that lands on arrows. The three small Maritime provinces get their abbreviations.
        const path = geoPath(mainProj);
        const provinceLabels = wide ? main.provinces.features.filter((ft) => !NO_PROVINCE_LABEL.has(ft.properties.name)).map((ft) => {
            const name = ft.properties.name;
            const [dx, dy] = PROVINCE_LABEL_NUDGE[name] ?? [0, 0];
            // Newfoundland and Labrador: at the centre of the island of Newfoundland (the part of the province holding St. John's)
            if (name === 'Newfoundland and Labrador' && ft.geometry.type === 'MultiPolygon') {
                const sj = mainFrame.glyphs.find((g) => cities[g.i].city === "St. John's");
                const parts = ft.geometry.coordinates.map((c) => ({ type: 'Polygon', coordinates: c }));
                const island = sj
                    ? parts.reduce((best, p) => {
                        const [x0, y0] = path.centroid(p), [bx, by] = path.centroid(best);
                        return Math.hypot(x0 - sj.x, y0 - sj.y) < Math.hypot(bx - sj.x, by - sj.y) && path.area(p) > 50 ? p : best;
                    }, parts.reduce((a, b) => (path.area(b) > path.area(a) ? b : a)))
                    : null;
                if (island) {
                    const [ix, iy] = path.centroid(island);
                    return { text: ft.properties.abbr, x: ix + dx, y: iy + dy };
                }
            }
            const [cx, cy] = path.centroid(ft);
            return {
                lines: PROVINCE_LINES[name],
                text: SHORT_PROVINCES.has(name) ? ft.properties.abbr : name,
                x: cx + dx,
                y: Math.max(L.mainTop + L.mainH * 0.3, Math.min(L.mainBottom - 24, cy)) + dy,
            };
        }) : [];
        return { mainFrame, insetFrames, key, origin, keyTitleX, keyTitleY, keyTitleAnchor, keyTitleLines, provinceLabels };
    });

    // Tell the page where its toggle goes, under the legend (it stays outside this hidden graphic, so it is still usable): wide,
    // at the right; in the strip above the map, at its left, in line with the caption
    $effect(() => {
        // beside: just right of the legend's widest reach (its last arrow's tip or label), with the hint under the toggle
        const legendRight = Math.max(...drawn.key.map((g) => Math.max(g.x, g.tipX, g.lx + 16)));
        controlsAt = wide ? { right: PAD_X, top: layout.controlsTop }
            : beside ? { left: Math.round(legendRight - keyShift + BESIDE_GAP), top: layout.controlsTop, hint: true }
            : { left: 0, top: layout.controlsTop, hint: true };   // 360: under the legend, at the left edge, the hint under it
    });

    // Wide: the legend caption starts exactly where "Decline" does. "Decline" is right-aligned at its anchor, so its start is
    // the anchor less its width, measured once it is drawn (the width doesn't change with the layout, so the result is never
    // stale); an estimate from character widths until then, and without scripting.
    let declineEl = $state();
    let declineW = $state(null);
    $effect(() => {
        drawn;   // measured again whenever the legend is drawn again, and once the site's fonts have loaded
        const measure = () => { declineW = declineEl ? declineEl.getComputedTextLength() : null; };
        measure();
        document.fonts?.ready.then(measure);
    });
    let captionX = $derived(declineW !== null ? drawn.key[0].lx - declineW : drawn.keyTitleX);
    // 720 and 360: how far the whole legend moves left so its left edge (the caption and "Decline") meets the chart's left edge
    let keyShift = $derived(!wide ? captionX : 0);

    // Unique ids so several maps on one page don't collide
    const uid = Math.random().toString(36).slice(2, 8);

    // ── Tooltip ───────────────────────────────────────────────────────────────

    let tooltip = $state(null); // { clientX, clientY, city } or null

    function showTooltip(e, g) {
        tooltip = { clientX: e.clientX, clientY: e.clientY, city: cities[g.i], i: g.i };
    }

    const fmtPct = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';
</script>

{#snippet shape(g0)}
    {@const g = tweenGlyph(g0, mix)}
    <line class="shape" x1={g.shaft.x1} y1={g.shaft.y1} x2={g.shaft.x2} y2={g.shaft.y2} style:stroke={g.color} stroke-width={g.sw} stroke-linecap="round" />
    <circle class="shape" cx={g.x} cy={g.y} r={g.radius} style:fill={g.color} style:stroke="var(--brandWhite)" stroke-width="0.6" />
    <polygon class="shape" points={g.points} style:fill={g.color} style:stroke="var(--brandWhite)" stroke-width="0.6" stroke-linejoin="round" />
{/snippet}

{#snippet glyphLayer(frame)}
    {#each frame.glyphs as g (g.i)}
        {#if g.faint}
            <!-- Covered by an inset: drawn lightly for the national picture, no hover (the inset carries the detail) -->
            <g class="faint">{@render shape(g)}</g>
        {:else}
            <g class="glyph">
                {@render shape(g)}
                <!-- Invisible hit area: wider + minimum height for easy hover/tap -->
                <rect
                    x={g.hitMinX}
                    y={g.hitMinY}
                    width={g.hitW}
                    height={g.hitH}
                    fill="transparent"
                    style="cursor: pointer"
                    role="presentation"
                    onmouseenter={(e) => showTooltip(e, g)}
                    onmouseleave={() => (tooltip = null)}
                    onclick={(e) => { e.stopPropagation(); showTooltip(e, g); }}
                />
            </g>
        {/if}
    {/each}

    <!-- The arrow whose pop-up is open, drawn again on top of the others: black, with a white outline so it stands clear of any
         arrows it crosses. It takes no pointer events, so the hit area underneath keeps working. -->
    {#if tooltip}
        {@const h = frame.glyphs.find((g) => g.i === tooltip.i && !g.faint)}
        {#if h}
            <g class="highlight" pointer-events="none">
                <line x1={h.shaft.x1} y1={h.shaft.y1} x2={h.shaft.x2} y2={h.shaft.y2} style:stroke="var(--brandWhite)" stroke-width={h.sw + 3} stroke-linecap="round" />
                <circle cx={h.x} cy={h.y} r={h.radius + 1.5} style:fill="var(--brandWhite)" />
                <polygon points={h.points} style:fill="var(--brandWhite)" style:stroke="var(--brandWhite)" stroke-width="3" stroke-linejoin="round" />
                <line x1={h.shaft.x1} y1={h.shaft.y1} x2={h.shaft.x2} y2={h.shaft.y2} style:stroke="var(--brandBlack)" stroke-width={h.sw} stroke-linecap="round" />
                <circle cx={h.x} cy={h.y} r={h.radius} style:fill="var(--brandBlack)" />
                <polygon points={h.points} style:fill="var(--brandBlack)" />
            </g>
        {/if}
    {/if}

    {#each frame.labels as l (l.key)}
        {#if l.lead}<line class="label-leader" x1={l.lead.x1} y1={l.lead.y1} x2={l.lead.x2} y2={l.lead.y2} />{/if}
        <text class="svg-label city-label" x={l.x} y={l.y} text-anchor={l.anchor} style:fill={l.color}>
            {#if l.lines}{#each l.lines as line, j}<tspan x={l.x} dy={j === 0 ? 0 : l.lineH}>{line}</tspan>{/each}{:else}{l.text}{/if}
        </text>
    {/each}
{/snippet}

<div class="glyph-map" bind:offsetWidth={containerWidth} onclick={() => (tooltip = null)} role="presentation">
    <svg {width} height={layout.height} class:wide class:beside>
        <defs>
            <!-- Soft fade where the national map's northern crop cuts through land -->
            <linearGradient id="fade-{uid}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={layout.mainTop} y2={layout.mainTop + layout.mainH * FADE_FRACTION}>
                <stop offset="0" style:stop-color="var(--brandWhite)" stop-opacity="0" />
                <stop offset="1" style:stop-color="var(--brandWhite)" stop-opacity="1" />
            </linearGradient>
            <mask id="mask-{uid}">
                <rect x="0" y={layout.mainTop} {width} height={layout.mainH} fill="url(#fade-{uid})" />
            </mask>
            {#each drawn.insetFrames as f}
                <clipPath id="clip-{f.id}-{uid}">
                    <rect x={f.box.x} y={f.box.y} width={f.box.w} height={f.box.h} />
                </clipPath>
            {/each}
        </defs>

        <!-- National map -->
        <g mask="url(#mask-{uid})">
            {#each drawn.mainFrame.paths as d}
                <path {d} fill="#e2e2e2" style:stroke="var(--brandWhite)" stroke-width="0.5" />
            {/each}
        </g>

        <!-- Wide: faint province names, under everything else -->
        {#each drawn.provinceLabels as p (p.text)}
            <text class="svg-label province-label" x={p.x} y={p.y} text-anchor="middle">{#if p.lines}{#each p.lines as line, j}<tspan x={p.x} dy={j === 0 ? 0 : 15}>{line}</tspan>{/each}{:else}{p.text}{/if}</text>
        {/each}

        <!-- Legend: the size / colour classes (plus a decline arrow when a city is below zero) -->
        <!-- 720 and 360: shifted left so the caption and "Decline" start at the chart's left edge, in line with the insets -->
        <g class="key" transform={keyShift ? `translate(${-keyShift} 0)` : null}>
            {#each drawn.key as g}
                {@render shape(g)}
                {#if g.v < 0}
                    <text class="svg-label key-label" x={g.lx} y={g.ly} text-anchor={g.anchor} bind:this={declineEl}>{g.label}</text>
                {:else}
                    <text class="svg-label key-label" x={g.lx} y={g.ly} text-anchor={g.anchor}>{g.label}</text>
                {/if}
            {/each}
            <text class="svg-label key-label key-title" x={captionX} y={drawn.keyTitleY} text-anchor={drawn.keyTitleAnchor}>
                {#each drawn.keyTitleLines as line, i}<tspan x={captionX} dy={i === 0 ? 0 : keyLine}>{line}</tspan>{/each}
            </text>
        </g>

        <!-- Where each inset comes from -->
        {#each drawn.insetFrames as f}
            <!-- Its outline and the lines to the inset, in the inset border's style: dark grey dashes over a light grey line -->
            {#each f.lines as ln}
                <line class="two-tone" x1={ln.x1} y1={ln.y1} x2={ln.x2} y2={ln.y2} />
                <line class="two-tone-dashes" x1={ln.x1} y1={ln.y1} x2={ln.x2} y2={ln.y2} />
            {/each}
            <path class="two-tone" d={f.ring} />
            <path class="two-tone-dashes" d={f.ring} />
        {/each}

        {@render glyphLayer(drawn.mainFrame)}

        <!-- Insets -->
        {#each drawn.insetFrames as f}
            <!-- White behind the inset; its border is drawn last, over the map inside it (see below) -->
            <rect class="inset-fill" x={f.box.x} y={f.box.y} width={f.box.w} height={f.box.h} />
            <g clip-path="url(#clip-{f.id}-{uid})">
                {#each f.paths as d}
                    <path {d} fill="#e2e2e2" style:stroke="var(--brandWhite)" stroke-width="0.5" />
                {/each}
                {@render glyphLayer(f)}
                {#if f.north}
                    <g class="north" transform="translate({f.north.x} {f.north.y})">
                        <line x1="0" y1="0" x2={f.north.dx * 12} y2={f.north.dy * 12} />
                        <polygon points="0,-4 3,2 -3,2" transform="translate({f.north.dx * 12} {f.north.dy * 12}) rotate({Math.atan2(f.north.dx, -f.north.dy) * 180 / Math.PI})" />
                        <text class="svg-label" x={f.north.dx * 21} y={f.north.dy * 21 + 4} text-anchor="middle">N</text>
                    </g>
                {/if}
            </g>
            <!-- The border, over the inset's land and arrows so nothing covers part of it (land drawn over it made it look thinner
                 where the land met the edge), on half pixels so its 1px line covers exactly one pixel on every side -->
            <!-- Each inset matches its dashed outline on the map: dark grey dashes over a light grey line -->
            <rect class="inset-box two-tone" x={Math.round(f.box.x) + 0.5} y={Math.round(f.box.y) + 0.5}
                width={Math.round(f.box.x + f.box.w) - Math.round(f.box.x)} height={Math.round(f.box.y + f.box.h) - Math.round(f.box.y)} />
            <rect class="inset-box dashes" x={Math.round(f.box.x) + 0.5} y={Math.round(f.box.y) + 0.5}
                width={Math.round(f.box.x + f.box.w) - Math.round(f.box.x)} height={Math.round(f.box.y + f.box.h) - Math.round(f.box.y)} />
            {#if f.title}<text class="svg-label inset-title" x={f.box.x} y={f.box.y + f.box.h + 14}>{f.title}</text>{/if}
        {/each}
    </svg>

    {#if tooltip}
        {@const c = tooltip.city}
        <MapTooltip
            x={tooltip.clientX}
            y={tooltip.clientY}
            title={`${c.city}, ${c.prov}`}
            width={276}
            ondismiss={() => (tooltip = null)}
        >
            <RentTooltipBody
                nominalPct={c.pct_change}
                realPct={c.real_pct}
                baseRent={c.base_rent}
                latestRent={c.latest_rent}
                realBaseRent={c.real_base_rent}
                {realYear}
                {baseQuarter}
                {latestQuarter}
                {measure}
                {scaleUp}
                {scaleDown}
                large={wide}
                {classBreaksReal}
                {classBreaksNominal}
            />
        </MapTooltip>
    {/if}
</div>

<style>
    /* Axis, tick and key labels, the base for the label classes below. Kept first so the rules below win, as the global one did. */
    .svg-label { font-family: OpenSans, sans-serif; font-size: 12px; fill: var(--brandGray70); }
    @media (max-width: 600px) { .svg-label { font-size: 11px; } }

    .glyph-map { width: 100%; min-width: 250px; position: relative; }
    svg { display: block; overflow: visible; }

    .shape { opacity: 0.9; transition: opacity 0.15s ease, fill 500ms ease-in-out, stroke 500ms ease-in-out; }
    @media (prefers-reduced-motion: reduce) { .shape { transition: opacity 0.15s ease; } }
    .glyph:hover .shape { opacity: 1; }
    .faint { opacity: 0.32; pointer-events: none; }

    .inset-fill { fill: var(--brandWhite); }
    .inset-box {
        fill: none;
        stroke: var(--brandGray60);
        stroke-width: 1;
        shape-rendering: crispEdges;
        pointer-events: none;
    }
    /* Every inset: its border, its outline on the map, and the lines between them all alike, a light grey line with dark grey
       dashes over it */
    .inset-box.two-tone { stroke: var(--brandGray20); }
    .inset-box.dashes { stroke: var(--brandGray60); stroke-dasharray: 3 3; }
    .two-tone, .two-tone-dashes { fill: none; stroke-width: 1; pointer-events: none; }
    .two-tone { stroke: var(--brandGray20); }
    .two-tone-dashes { stroke: var(--brandGray60); stroke-dasharray: 3 3; }
    .inset-title { fill: var(--brandGray90); font-family: OpenSansBold; }
    /* Faint, spaced, italic capitals, so they read as background, not as cities */
    .province-label { fill: var(--brandGray35); font-family: OpenSansItalic, sans-serif; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; pointer-events: none; }
    .key-label { fill: var(--brandGray70); font-size: 10.5px; }
    .beside .key-label { font-size: 11.5px; }   /* 720: a little larger */
    .wide .key-label { font-size: 12px; }   /* the 1080 version: no text under 12px */
    .key-title { font-family: OpenSansBold; fill: var(--brandBlack); }

    .north line { stroke: var(--brandGray60); stroke-width: 1.2; }
    .north polygon { fill: var(--brandGray60); }
    .north text { fill: var(--brandGray70); }

    .label-leader { stroke: var(--brandGray60); stroke-width: 0.75; pointer-events: none; }

    /* Halo keeps labels legible over spikes and borders */
    .city-label {
        pointer-events: none;
        paint-order: stroke;
        stroke: white;
        stroke-width: 3px;
        stroke-linejoin: round;
    }
</style>
