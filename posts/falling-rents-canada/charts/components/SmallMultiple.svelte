<script>
    import { scaleLinear, line as d3line } from 'd3';

    /**
     * One small-multiple panel: a city's net % change in asking rent since the baseline quarter,
     * optionally over a faint grey reference line (Canada).
     *
     * variant 'featured' — bigger; always shows its title, a zero line + faint gridlines and the latest value
     * variant 'tiny'     — just the city's line and Canada's (the caller prints the city's name above it); no gridlines or axis
     */
    let {
        width,
        height,
        values,                 // net % change per quarter, null where a quarter is missing
        reference = null,       // same shape; drawn behind in faint grey
        yDomain = [-20, 110],
        yTicks = [0, 50, 100],
        variant = 'featured',
        title = '',             // accessible name
        label = '',             // tiny: the city's name, printed small at the top-left, just above the graph
        labelSize = 10.5,       // tiny: font size of that name (px) — smaller when the panels are narrow
        peakAbove = false,      // always put the peak label above its dot (shifted left, if need be, to clear the end label)
        endStacked = false,     // tiny: the latest value on its own line just under the city's name (smaller), not beside the end of
                                // the line, so the line can use the card's full width (the 360 version)
        labelSuffix = '',       // tiny: set after the name, lighter and upright (e.g. the province code)
        large = false,          // featured: the big panel (Canada) — slightly larger title, line and end label
        compact = false,        // featured, phone: a small panel — smaller title and end label, tighter margins, no year labels
        yLabels = false,        // featured: print tick numbers inside the plot, top-left (the page does this for the first panel in each row only)
        active = false,         // tiny: reveal the y-axis numbers
        xTicks = [],            // featured: [{ label, i }] printed under the panel
        yearTicks = [],         // [{ i, label }] one small tick per year along the bottom edge, on every panel
        lastYear = '',          // tiny: the label at the bottom right (the latest quarter's year)
        color = 'var(--brandPink)',      // the city's line, coloured like its arrow on the map
        peakLabel = null,       // (i, pct) => [text, quarter?] — marks the line's highest point with a dot and this label above it
                                // (tiny panels: just the value, small)
                                // (left off when the peak is the latest point, which the end label already gives)
        gradient = null,        // [{ v, color }] by value (%, ascending): the line is coloured by its height, these colours at these values,
                                // blending between them (the end dot and labels keep `color`)
        titleNearData = false,  // featured: set the title just above the top gridline (or the line, if higher) instead of at the panel's top,
                                // so it isn't stranded above the empty band a shared y scale leaves over a low series
    } = $props();

    // The line takes its colour from the caller (the size class of the city's net change); the Canada reference line is a neutral grey
    let C_LINE = $derived(color);
    const C_REF  = 'var(--brandGray50)';   // Canada's line, in the small panels and the pop-up alike (and the legend)

    let featured = $derived(variant === 'featured');
    const gid = 'sm-grad-' + Math.random().toString(36).slice(2, 8);   // unique per panel
    // the colour at a value, read off the gradient (for the start dot, which sits at 0%)
    function colourAt(v) {
        if (!gradient) return C_LINE;
        let c = gradient[0].color;
        for (const g of gradient) if (v >= g.v) c = g.color;
        return c;
    }
    const END_LINE_H = 11;      // px — 360: the line under the name that holds the latest value
    const TINY_END_ROOM = 34;   // px — tiny: room at the right for the latest value ("+105%" at 10px)
    // tiny panels reserve a strip above the graph for the city's name, sized to the name's font
    let margin   = $derived(featured
        ? (compact ? { top: 14, right: 29, bottom: 4, left: 3 } : { top: 16, right: 38, bottom: 6, left: 4 })
        : { top: Math.round(labelSize * 1.3) + 5 + (endStacked ? END_LINE_H : 0), right: endStacked ? 6 : TINY_END_ROOM, bottom: 17, left: 6 });   // inset from the panel's grey card
    let innerW = $derived(Math.max(0, width - margin.left - margin.right));
    let innerH = $derived(Math.max(0, height - margin.top - margin.bottom));

    let n      = $derived(values.length);
    let xScale = $derived(scaleLinear().domain([0, n - 1]).range([0, innerW]));
    let yScale = $derived(scaleLinear().domain(yDomain).range([innerH, 0]));

    // Missing quarters are skipped, so the line runs straight across the gap instead of breaking
    function pathFor(vals) {
        const pts = vals.map((v, i) => [i, v]).filter(([, v]) => v !== null && v !== undefined);
        return d3line().x(d => xScale(d[0])).y(d => yScale(d[1]))(pts);
    }

    let linePath = $derived(pathFor(values));
    let refPath  = $derived(reference ? pathFor(reference) : null);

    let first = $derived.by(() => {
        const i = values.findIndex((v) => v !== null && v !== undefined);
        return i < 0 ? null : { i, v: values[i] };
    });

    // last defined point → end dot and label
    let last = $derived.by(() => {
        for (let i = n - 1; i >= 0; i--) if (values[i] !== null && values[i] !== undefined) return { i, v: values[i] };
        return null;
    });

    // A tiny panel's name is squeezed (a little, never below 78%) to fit its panel when it would otherwise run into the next one.
    let labelEl = $state(null);
    let nameW = $state(null);   // its drawn width, once measured (the peak label keeps clear of it)
    $effect(() => {
        label; labelSuffix; labelSize; width; active;         // re-fit when any of these change
        const el = labelEl;
        if (!el) return;
        let cancelled = false;
        const fit = () => {
            if (cancelled) return;
            el.removeAttribute('textLength');
            el.removeAttribute('lengthAdjust');
            const w = el.getComputedTextLength();
            const avail = width - margin.left - 5;   // inside the card, with the same inset on the right as on the left
            if (w > avail && w > 0) {
                el.setAttribute('textLength', String(Math.max(avail, w * 0.78)));
                el.setAttribute('lengthAdjust', 'spacingAndGlyphs');
            }
            nameW = w > avail ? Math.max(avail, w * 0.78) : w;
        };
        (document.fonts?.ready ?? Promise.resolve()).then(fit);
        return () => { cancelled = true; };
    });

    // The highest thing drawn: the top gridline, the line, or the reference line
    let dataTop = $derived(Math.max(
        ...yTicks.filter((t) => t <= yDomain[1]),
        ...values.filter((v) => v != null),
        ...(reference ?? []).filter((v) => v != null),
    ));
    // the line's highest point (the first, if it is reached more than once)
    let peak = $derived.by(() => {
        let best = null;
        values.forEach((v, i) => { if (v != null && (best === null || v > best.v)) best = { i, v }; });
        return best;
    });
    // (not when the end is within 2 points of it: the end label already says as much)
    let peakCandidate = $derived(!!peakLabel && peak && last && peak.i !== last.i && peak.v > 0 && peak.v - last.v >= 2);
    // its label: "Peak +26%, Q4 2023" on one line, or on two where the panel is narrow; centred over the dot, but kept inside the panel
    // sizes: the pop-up's 12px label, or a tiny panel's 10px one
    let PEAK_CHAR_W = $derived(featured ? 6.6 : 5.8);   // px, roughly, per character
    let PEAK_GAP    = $derived(featured ? 8 : 5);       // px from the dot up to the label's baseline
    let PEAK_CAP    = $derived(featured ? 11 : 8);      // px from the baseline up to the top of its figures
    let peakLines = $derived(!peakCandidate ? [] : !featured ? [fmtPct(peak.v)]
        : (() => { const [a, q] = peakLabel(peak.i, fmtPct(peak.v)); return !q ? [a] : innerW < 240 ? [a, q] : [`${a}, ${q}`]; })());
    const PEAK_LINE_H = 14;
    // Where the label goes: centred above the dot (kept inside the panel); failing that — it would run into the end label or, on a
    // tiny panel, the city's name — beside the dot, to the left or the right, level with it (nothing of the line is higher than
    // its peak, so the line can't be in the way there). Left off if none fits.
    let peakPlace = $derived.by(() => {
        if (!peakCandidate) return null;
        const w = Math.max(...peakLines.map((l) => l.length)) * PEAK_CHAR_W;
        const inset = featured ? 0 : 4;   // tiny: inside the card
        const minX = -margin.left + inset, maxX = innerW + margin.right - inset;
        const px = xScale(peak.i), py = yScale(peak.v);
        const extraH = PEAK_LINE_H * (peakLines.length - 1);
        const ex = xScale(last.i) + (featured ? (compact ? 5 : 7) : 5), ey = yScale(last.v);
        const endBox = featured ? [ex - 6, ey - 9, ex + fmtPct(last.v).length * 8.5, ey + 9] : [ex - 5, ey - 7, ex + fmtPct(last.v).length * 6.5, ey + 7];
        const hits = (r, q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1];
        // tiny: the label may rise into the strip above the plot, beside the city's name but not over it
        const nameBox = [-2, -3 - labelSize * 0.78, (nameW ?? label.length * labelSize * 0.52) + 3, 0];
        const ok = (r) => r[0] >= minX - 0.5 && r[2] <= maxX + 0.5 && !hits(r, endBox)
            && (featured || (r[1] >= -margin.top + 2 && !hits(r, nameBox)));
        const ax = Math.max(minX + w / 2, Math.min(maxX - w / 2, px)), ay = py - PEAK_GAP - extraH;
        if (peakAbove) {
            const x = Math.max(minX + w / 2, Math.min(ax, endBox[0] - 1 - w / 2));
            return { x, y: ay, anchor: 'middle' };
        }
        const tries = [{ x: ax, y: ay, anchor: 'middle', r: [ax - w / 2, ay - PEAK_CAP, ax + w / 2, ay + 3 + extraH] }];
        if (peakLines.length === 1) {
            const sy = py + PEAK_CAP / 2 - 1;   // figures centred on the dot
            tries.push({ x: px - 5, y: sy, anchor: 'end', r: [px - 5 - w, sy - PEAK_CAP, px - 5, sy + 2] });
            tries.push({ x: px + 5, y: sy, anchor: 'start', r: [px + 5, sy - PEAK_CAP, px + 5 + w, sy + 2] });
        }
        return tries.find((t) => ok(t.r)) ?? null;
    });
    let showPeak = $derived(!!peakPlace);
    let peakTopY = $derived(peakPlace ? peakPlace.y : 0);   // first line's baseline
    let peakColour = $derived(peak ? colourAt(peak.v) : C_LINE);   // the line's colour at that height
    let titleY = $derived(titleNearData ? Math.max(-4, Math.min(yScale(dataTop) - 10, showPeak ? peakTopY - 16 : Infinity)) : -4);

    const fmtPct = (v) => (v >= 0 ? '+' : '−') + Math.abs(Math.round(v)) + '%';
    const fmtTick = (v) => `${v}%`;
</script>

<svg {width} {height} role="img" aria-label="{title}: net change in asking rent since the baseline quarter, {last ? fmtPct(last.v) : 'no data'} now">
    {#if !featured}
        <!-- tiny: each panel on its own light grey card, a shade darker while active -->
        <rect x="0" y="0" {width} {height} class="tiny-bg" class:on={active} />
    {/if}

    {#if gradient}
        <defs>
            <!-- vertical, in the plot's own px: a stop at each value's height (the top of the plot is y = 0) -->
            <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={yScale(gradient[0].v)} y2={yScale(gradient[gradient.length - 1].v)}>
                {#each gradient as g}
                    <stop offset={(g.v - gradient[0].v) / (gradient[gradient.length - 1].v - gradient[0].v)} style:stop-color={g.color} />
                {/each}
            </linearGradient>
        </defs>
    {/if}

    <g transform="translate({margin.left},{margin.top})">
        {#if featured}
            <!-- faint gridlines; the zero line (the 2019 level) is the one that matters -->
            {#each yTicks.filter((t) => t >= yDomain[0] && t <= yDomain[1]) as t}
                <line x1="0" x2={innerW} y1={yScale(t)} y2={yScale(t)} class={t === 0 ? 'zero-line' : 'grid-line'} />
            {/each}
            <text x="0" y={titleY} class="panel-title" class:large class:compact>{title}</text>
        {:else}
            <text x="0" y={endStacked ? -3 - END_LINE_H : -3} class="tiny-label" class:on={active} style="font-size: {labelSize}px" bind:this={labelEl}>{label}{#if labelSuffix}<tspan class="label-suffix" dx="4">{labelSuffix}</tspan>{/if}</text>
            <!-- tiny: just the two lines, no gridlines or bottom edge (the pop-up's larger chart has the scale) -->
        {/if}

        <!-- the pop-up has no bottom edge, year ticks or year labels: the subtitle gives the period -->
        {#if !featured && yearTicks.length}
            <!-- tiny: no axis line or ticks, just the first and last years, at the card's inner corners (the plot alone is too narrow for both) -->
            <!-- shortened to ’19 and ’26 on narrow cards, where the full years would touch -->
            <text x="0" y={innerH + 11} class="tiny-year">{width < 70 ? '’' + yearTicks[0].label.slice(2) : yearTicks[0].label}</text>
            <text x={innerW + margin.right - margin.left} y={innerH + 11} class="tiny-year" text-anchor="end">{width < 70 ? '’' + lastYear.slice(2) : lastYear}</text>
        {/if}

        {#if refPath}
            <path d={refPath} fill="none" style:stroke={C_REF} stroke-width={featured ? 1.9 : 1.3} stroke-linecap="round" stroke-linejoin="round" />
        {/if}
        <path d={linePath} fill="none" style:stroke={gradient ? `url(#${gid})` : C_LINE} stroke-width={featured ? (large ? 2.8 : compact ? 1.9 : 2.2) : active ? 2.8 : 2.4} stroke-linecap="round" stroke-linejoin="round" />

        {#if last}
            <circle cx={xScale(last.i)} cy={yScale(last.v)} r={featured ? (large ? 3.6 : compact ? 2.4 : 3) : 2.4} style:fill={C_LINE} />
        {/if}
        {#if !featured && first}
            <!-- tiny: a dot where the line starts (the 2019 level) and, by the dot at its end, the latest value -->
            <circle cx={xScale(first.i)} cy={yScale(first.v)} r="2.4" style:fill={colourAt(first.v)} />
        {/if}
        {#if !featured && last && !endStacked}
            <text x={xScale(last.i) + 5} y={yScale(last.v)} class="tiny-end" style:fill={C_LINE} dominant-baseline="middle">{fmtPct(last.v)}</text>
        {:else if !featured && last}
            <text x="0" y="-4" class="tiny-end stacked" style:fill={C_LINE}>{fmtPct(last.v)}</text>
        {/if}
        {#if featured && yLabels}
            <!-- each gridline's value, just under its line at the left, drawn over the lines (with a halo in the card's grey) so a
                 line that dips there, like Toronto's, doesn't cover it -->
            {#each yTicks.filter((t) => t >= yDomain[0] && t <= yDomain[1]) as t}
                <text x="2" y={yScale(t) + 11} class="svg-label tick inside">{fmtTick(t)}</text>
            {/each}
        {/if}
        {#if showPeak}
            <circle cx={xScale(peak.i)} cy={yScale(peak.v)} r={featured ? (large ? 3 : 2.4) : 2} style:fill={active && !featured ? 'var(--brandGray10)' : 'var(--brandGray05)'} style:stroke={peakColour} stroke-width={featured ? 1.6 : 1.3} />
            <text class="peak-label" class:tiny={!featured} y={peakTopY} text-anchor={peakPlace.anchor} style:fill={peakColour}>{#each peakLines as l, j}<tspan x={peakPlace.x} dy={j === 0 ? 0 : PEAK_LINE_H}>{l}</tspan>{/each}</text>
        {/if}
        {#if featured && last}
            <text x={xScale(last.i) + (compact ? 5 : 7)} y={yScale(last.v)} class="end-label" class:large class:compact style:fill={C_LINE} dominant-baseline="middle">{fmtPct(last.v)}</text>
        {/if}

    </g>
</svg>

<style>
    /* Axis, tick and key labels, the base for the label classes below. Kept first so the rules below win, as the global one did. */
    .svg-label { font-family: OpenSans, sans-serif; font-size: 12px; fill: var(--brandGray70); }
    @media (max-width: 600px) { .svg-label { font-size: 11px; } }

    svg { display: block; overflow: visible; }

    /* the pop-up's gridlines (the only panel that draws them): light grey on its grey card, the zero line a shade darker */
    .grid-line { stroke: var(--brandGray20); stroke-width: 1; }
    .zero-line { stroke: var(--brandGray30); stroke-width: 1.5; }

    .tiny-bg { fill: var(--brandGray05); }
    .tiny-bg.on { fill: var(--brandGray10); }

    .tick { font-size: 11px; fill: var(--brandGray60); }
    .tick.inside {
        paint-order: stroke;
        stroke: var(--brandGray05);   /* the pop-up's grey */
        stroke-width: 3px;
        stroke-linejoin: round;
    }

    /* city names in the same face as the candidate names over the Place & Politics small multiples: OpenSans Italic */
    .panel-title {
        font-family: OpenSansItalic, sans-serif;
        font-size: 13px;
        fill: var(--brandGray90);
    }
    .tiny-label {
        font-family: OpenSansItalic, sans-serif;
        fill: var(--brandGray90);
    }
    .tiny-label.on { font-family: OpenSansBoldItalic, sans-serif; }
    .label-suffix { font-family: OpenSans, sans-serif; fill: var(--brandGray60); }

    .panel-title.large { font-size: 15px; }
    .panel-title.compact { font-size: 11px; }
    .end-label {
        font-family: OpenSansBold;
        font-size: 12px;
    }
    .end-label.large { font-size: 14px; }
    .tiny-end { font-family: OpenSansBold; font-size: 10px; }
    .tiny-end.stacked { font-size: 9px; paint-order: stroke; stroke: var(--brandGray05); stroke-width: 2.5px; stroke-linejoin: round; }
    .tiny-year { font-family: OpenSans, sans-serif; font-size: 10px; fill: var(--brandGray60); }
    .peak-label { font-family: OpenSans, sans-serif; font-size: 12px; paint-order: stroke; stroke: var(--brandGray05); stroke-width: 3px; stroke-linejoin: round; }   /* halo in the cards' grey */
    .peak-label.tiny { font-size: 10px; stroke-width: 2.5px; }
    .end-label.compact { font-size: 10px; }

    @media (max-width: 600px) {
        .panel-title { font-size: 12.5px; }
        .end-label { font-size: 11px; }
    }
</style>
