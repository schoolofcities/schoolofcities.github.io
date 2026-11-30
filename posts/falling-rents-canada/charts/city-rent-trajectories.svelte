<script>
    import ChartGraphic from '$lib/posts/ChartGraphic.svelte';
    import SmallMultiple from './components/SmallMultiple.svelte';
    import SegmentedToggle from './components/SegmentedToggle.svelte';
    import MapTooltip from './components/MapTooltip.svelte';
    import { flip } from 'svelte/animate';
    import { FALLING_RENT_CLASS_COLORS, FALLING_RENT_DECLINE_COLOR, CLASS_BREAKS } from './colors.js';
    import data from '../data/city-rent-trajectories.json';

    // city-rent-trajectories.json: { meta, canada, featured, others }
    const { meta, canada, featured, others } = data;

    // The map's size-class thresholds (% change), so a line takes the colour of its city's arrow
    // One scale for both views, shared with the map (see colors.js)
    const classBreaksNominal = CLASS_BREAKS;
    const classBreaksReal = CLASS_BREAKS;

    // ─── nominal / after inflation ─────────────────────────────────────────────
    const MEASURES = [
        { label: 'After inflation', value: 'real' },
        { label: 'Before inflation', value: 'nominal' },
    ];
    let measure = $state('real');
    let real = $derived(measure === 'real');

    const valuesOf = (rec) => (real ? rec.values_real : rec.values);
    let yDomain = $derived(real ? meta.y_domain_real : meta.y_domain);
    let yTicks  = $derived(real ? meta.y_ticks_real : meta.y_ticks);
    let referenceValues = $derived(valuesOf(canada));

    // All 40 cities in one grid, region by region (BC, Prairies, Ontario, Quebec, Atlantic) and west to east within each, as the
    // notebook orders the others; the four the data file features are slotted in where they fall (after the city named).
    // Canada is the grey line behind each.
    const SLOT_AFTER = { 'Vancouver': 'Victoria', 'Calgary': 'Kelowna', 'Toronto': 'Barrie', 'Montreal': 'Gatineau' };
    const cities = others.flatMap((rec) => [rec, ...featured.filter((f) => SLOT_AFTER[f.city] === rec.city)]);

    // ─── sorting ───────────────────────────────────────────────────────────────
    // Geographic (as above) by default; the change and the peak follow the after / before inflation toggle, largest first
    const SORTS = [
        { label: 'Geography', value: 'geo' },
        { label: 'Alphabetical', value: 'abc' },
        { label: 'Change, 2019 to 2026', value: 'change' },
        { label: 'Highest peak', value: 'peak' },
    ];
    let sortBy = $state('geo');
    const peakOf = (rec) => (real ? rec.peak_real : rec.peak);
    let sorted = $derived.by(() => {
        if (sortBy === 'abc') return [...cities].sort((a, b) => a.short.localeCompare(b.short, 'en', { sensitivity: 'base' }));
        if (sortBy === 'change') return [...cities].sort((a, b) => latestOf(b) - latestOf(a));
        if (sortBy === 'peak') return [...cities].sort((a, b) => peakOf(b) - peakOf(a));
        return cities;
    });
    // the cards slide to their new places when the order changes (not for readers who ask for reduced motion)
    const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const FLIP_MS = reduceMotion ? 0 : 450;

    // ─── layout ────────────────────────────────────────────────────────────────
    // 8 panels per row (5 rows) at 1080, 5 per row (8 rows) at 720 and 360
    const TINY_GAP         = 6;

    // Laid out at the chart's full width (720 less the frame's padding and border) until the browser measures the space, so the
    // panels are there on the page as sent, with or without JavaScript; once measured, they lay out again to fit.
    const FALLBACK_WIDTH = 678;
    let measured = $state(null);
    let gridW = $derived(measured ?? FALLBACK_WIDTH);

    // The pop-up chart's size: twice a small panel's, each way

    // hand picks: peak labels set above the dot, where they'd otherwise go beside it
    const PEAK_ABOVE = new Set(['Fredericton', 'St. Catharines–Niagara']);
    let tinyCols = $derived(gridW >= 900 ? 8 : 5);
    // 720: every button exactly a card wide and a card's gap apart, so the buttons line up with the grid's columns (10px text, to fit)
    let matchCards = $derived(gridW >= 600 && gridW < 900 ? { buttonWidth: tinyW, gap: TINY_GAP, fontSize: 10 } : {});
    let tinyW    = $derived(Math.floor((gridW - TINY_GAP * (tinyCols - 1)) / tinyCols));
    // the names shrink as the panels narrow (and are squeezed a little further if one still doesn't fit), so none runs into its neighbour
    let tinyLabelSize = $derived(11);   // the small panels' city names, at every width (squeezed a little if one still doesn't fit)
    let compactTiny   = $derived(tinyW < 62);
    // height includes the strip above the graph for the city's name; phone-sized panels are a little less tall, so six rows stay short
    let popW  = $derived(tinyW * 2);
    let popH0 = $derived(tinyH * 2);   // before the pop-up is cropped to its city's line (popH below)
    let tinyH = $derived(compactTiny ? Math.round(Math.round(tinyLabelSize * 1.3) + 22 + 11 - 5 + tinyW * 0.7) : Math.round(tinyW * 0.84) + 11);   // + the year labels

    // ─── hover / tap ───────────────────────────────────────────────────────────
    // A city's pop-up is its own chart, drawn large, with Canada's line behind it.
    let active  = $state(null);   // city name
    let tooltip = $state(null);   // { x, y, rec }

    // The pop-up hangs off the whole panel (above it, or below if there is no room above) rather than off the pointer, so it never covers the graph it describes.
    function activate(rec, el) {
        const r = el.getBoundingClientRect();
        active = rec.city;
        tooltip = { x: r.left + r.width / 2, y: r.top, yBelow: r.bottom, rec };
    }
    function deactivate() {
        active = null;
        tooltip = null;
    }
    function onEnter(rec, e) {
        if (e.pointerType === 'mouse') activate(rec, e.currentTarget);
    }
    function onLeave(e) {
        if (e.pointerType === 'mouse') deactivate();
    }
    function onTap(rec, e) {
        e.stopPropagation();
        activate(rec, e.currentTarget);
    }
    function onFocus(rec, e) {
        activate(rec, e.currentTarget);
    }

    // Each pop-up chart marks the line's peak: "Peak +26%"
    const peakLabel = (i, v) => [`Peak ${v}`];

    // The pop-up chart: cropped just above the highest point of the city's line or Canada's, and just below the lowest point (or
    // the 0% line and its label), at the same % per pixel, so the two compare directly with no empty bands (SmallMultiple's featured
    // margins: 16 above, 6 below; with room above the highest point for the peak label)
    const POP_TOP = 16, POP_BOTTOM = 6;
    let pxPerPct = $derived((popH0 - 36) / (yDomain[1] - yDomain[0]));   // the scale the uncropped pop-up had
    const popDomain = (rec) => {
        const vals = [...valuesOf(rec), ...referenceValues].filter((v) => v != null);
        const top = Math.max(...vals) + 4 / pxPerPct;                      // 4px beyond the top margin
        const bottom = Math.min(...vals, 0) - 16 / pxPerPct;              // room under the lowest point for the 0% label
        return [Math.max(yDomain[0], bottom), Math.min(yDomain[1], top)];
    };
    const popH = (rec) => {
        const [d0, d1] = popDomain(rec);
        return Math.round(POP_TOP + POP_BOTTOM + pxPerPct * (d1 - d0));
    };

    const pct = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';
    // year labels printed under each featured panel: the first and last quarters
    let endTicks = $derived([meta.year_ticks[0], { label: meta.quarters[meta.quarters.length - 1].split(' ')[1], i: meta.quarters.length - 1 }]);

    const latestOf = (rec) => (real ? rec.real_pct : rec.latest);

    // A city's line is coloured like its arrow on the map: by the size class of its latest net change (blue for a decline).
    let classBreaks = $derived(real ? classBreaksReal : classBreaksNominal);
    const colorOf = (rec) => {
        const v = latestOf(rec);
        return v < 0 ? FALLING_RENT_DECLINE_COLOR : FALLING_RENT_CLASS_COLORS[classBreaks.filter((b) => v >= b).length];
    };
    // Each line is coloured along its length by its height: the class colours at 0, 10, 25 and 50% (blending between, purple
    // above 50); below 0, yellow just under 0, light blue at −5% and medium blue from −15% down
    let lineGradient = $derived([
        { v: -100, color: FALLING_RENT_DECLINE_COLOR },
        { v: -15, color: FALLING_RENT_DECLINE_COLOR },
        { v: -5, color: 'var(--brandLightBlue)' },
        { v: -0.01, color: 'var(--brandYellow)' },
        { v: 0, color: FALLING_RENT_CLASS_COLORS[0] },
        ...classBreaks.map((b, i) => ({ v: b, color: FALLING_RENT_CLASS_COLORS[i + 1] })),
        { v: 200, color: FALLING_RENT_CLASS_COLORS[classBreaks.length] },
    ]);

    // compact key under the controls: the decline first, then one chip per class (its range, in %); Canada sits apart at the end
    let keyItems = $derived([
        { color: FALLING_RENT_DECLINE_COLOR, label: '−15–0%' },   // below the 2019 level; the lines go as low as about −19%
        ...classBreaks.map((b, i) => ({ color: FALLING_RENT_CLASS_COLORS[i], label: `${i === 0 ? 0 : classBreaks[i - 1]}–${b}%` })),
        { color: FALLING_RENT_CLASS_COLORS[classBreaks.length], label: `${classBreaks[classBreaks.length - 1]}%+` },
        { color: 'var(--brandGray50)', label: 'Canada-wide trend', thin: true, apart: true, spark: true },
    ]);

    // The legend's Canada entry is Canada's own line, small, with its latest value at the end
    const SPARK_W = 40, SPARK_H = 16, SPARK_END = 30;   // px: the line, its height, room after it for the value
    let canadaSpark = $derived.by(() => {
        const vals = referenceValues;
        const pts = vals.map((v, i) => [i, v]).filter(([, v]) => v != null);
        const lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1]));
        const x = (i) => 2 + (i / (vals.length - 1)) * (SPARK_W - 4);
        const y = (v) => SPARK_H - 2 - ((v - lo) / (hi - lo || 1)) * (SPARK_H - 4);
        const [li, lv] = pts[pts.length - 1];
        return { d: 'M' + pts.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('L'), ex: x(li), ey: y(lv), label: (lv >= 0 ? '+' : '−') + Math.abs(Math.round(lv)) + '%' };
    });

</script>

<div class="trajectories">
    <!-- The chart's subtitle is in charts.js, under its title. Here: at the left the legend, the after / before inflation toggle
         and how to use the chart; at the right, how to sort the cities. -->
    <!-- At the 1080 width, two columns: the legend, the toggle and the hint at the left; at the right "Sort by" and its buttons,
         on the same row as the toggle. Narrower, one under the other. -->
    <div class="top" class:wide={gridW >= 900}>
        <div class="legend">
            <ChartGraphic>
            <div class="key">
                {#each keyItems as k (k.label)}
                    <span class="key-item" class:apart={k.apart}>
                        {#if k.spark}
                            <svg width={SPARK_W + SPARK_END} height={SPARK_H} aria-hidden="true" class="spark">
                                <path d={canadaSpark.d} fill="none" style:stroke={k.color} stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                                <circle cx={canadaSpark.ex} cy={canadaSpark.ey} r="2" style:fill={k.color} />
                                <text x={canadaSpark.ex + 5} y={Math.max(6, Math.min(SPARK_H - 6, canadaSpark.ey))} dominant-baseline="middle" class="spark-end" style:fill={k.color}>{canadaSpark.label}</text>
                            </svg>
                        {:else}
                            <svg width="26" height="6" aria-hidden="true"><line x1="1.5" x2="24.5" y1="3" y2="3" style:stroke={k.color} stroke-width={k.thin ? 2.2 : 3} stroke-linecap="round" /></svg>
                        {/if}
                        <span class="key-label">{k.label}</span>
                    </span>
                {/each}
            </div>
            </ChartGraphic>
        </div>
        <div class="measure-toggle"><SegmentedToggle options={MEASURES} bind:value={measure} label="Show net change as" {...matchCards} /></div>
        <p class="hint">Hover or tap a city for a larger chart.</p>
        <span class="sort-label">Sort by</span>
        <div class="sort"><SegmentedToggle options={SORTS} bind:value={sortBy} label="Sort the cities by" columns={4} narrowColumns={2} {...matchCards} /></div>
    </div>

    <div class="grid-measure" bind:clientWidth={measured} onclick={deactivate} role="presentation">
            <!-- The panels are drawn parts, hidden from screen readers (which get the chart's alt
                 text), so they open their pop-ups by pointer or tap only, not by keyboard focus. -->
            <ChartGraphic>
            <!-- all 40 cities, in the chosen order (by default region by region, west to east within each) -->
            <div class="tiny-grid" class:compact={compactTiny} style="grid-template-columns: repeat({tinyCols}, {tinyW}px); gap: {TINY_GAP}px;">
                {#each sorted as rec (rec.city)}
                    <div
                        animate:flip={{ duration: FLIP_MS }}
                        class="cell tiny-cell"
                        class:active={active === rec.city}
                    role="presentation"
                        onpointerenter={(e) => onEnter(rec, e)}
                        onpointerleave={onLeave}
                        onclick={(e) => onTap(rec, e)}
                    >
                        <SmallMultiple
                            width={tinyW}
                            height={tinyH}
                            values={valuesOf(rec)}
                            reference={referenceValues}
                            {yDomain}
                            {yTicks}
                            variant="tiny"
                            title={rec.city}
                            color={colorOf(rec)}
                            gradient={lineGradient}
                            peakLabel={gridW >= 600 ? peakLabel : null}
                            endStacked={gridW < 600}
                            peakAbove={PEAK_ABOVE.has(rec.city)}
                            label={rec.short}
                            labelSuffix={gridW >= 900 ? rec.prov : ''}
                            labelSize={tinyLabelSize}
                            lastYear={endTicks[1].label}
                            active={active === rec.city}
                            yearTicks={meta.year_ticks}
                        />
                    </div>
                {/each}
            </div>
            </ChartGraphic>
    </div>

    {#if tooltip}
        {@const rec = tooltip.rec}
        <!-- The city's chart at Canada's size (the card's 10px padding and 1px border either side make up the width) -->
        <MapTooltip x={tooltip.x} y={tooltip.y} yBelow={tooltip.yBelow} title={rec.prov ? `${rec.city}, ${rec.prov}` : rec.city} width={popW + 22} background="var(--brandGray05)" ondismiss={deactivate}>
            <p class="pop-sub">Net change in 2&#8209;bedroom apartment asking rent in Canadian metro areas, Q1&nbsp;2019 to Q1&nbsp;2026</p>
            <div class="pop-chart">
                <SmallMultiple
                    width={popW}
                    height={popH(rec)}
                    values={valuesOf(rec)}
                    reference={referenceValues}
                    yDomain={popDomain(rec)}
                    {peakLabel}
                    {yTicks}
                    variant="featured"
                    large
                    title=""
                    color={colorOf(rec)}
                    gradient={lineGradient}
                    yLabels
                    xTicks={endTicks}
                    yearTicks={meta.year_ticks}
                />
            </div>
        </MapTooltip>
    {/if}
</div>

<style>
    .trajectories {
        width: 100%;
    }

    /* Above the graphic: how to use it, then the toggle and, at the right, the legend. Paragraph rules set here, not the page's serif ones. */
    p.hint {
        margin: 0;
        padding: 0;
        font-family: OpenSansItalic, sans-serif;
        font-size: 13px;
        line-height: 20px;
        color: var(--brandGray60);
    }
    .top {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 14px 24px;
        margin: 14px 0 14px;
    }
    .top { flex-direction: column; align-items: flex-start; gap: 10px; }
    /* the pop-up's subtitle, under the city's name (the chart's own subtitle, so the pop-up stands alone) */
    .pop-sub { margin: 2px 0 0; padding: 0; font-family: OpenSans, sans-serif; font-size: 12px; line-height: 16px; color: var(--brandGray70); white-space: normal; }
    .sort-label { font-family: OpenSans, sans-serif; font-size: 12px; color: var(--brandGray70); margin: 4px 0 -6px; }
    .top.wide {
        display: grid;
        grid-template-columns: auto auto;
        grid-template-areas: 'legend sortlabel' 'toggle sort' 'hint .';
        justify-content: space-between;
        align-items: end;
        gap: 10px 24px;
    }
    .top.wide .legend { grid-area: legend; }
    .top.wide .measure-toggle { grid-area: toggle; }
    .top.wide .hint { grid-area: hint; }
    .top.wide .sort-label { grid-area: sortlabel; margin: 0; }
    .top.wide .sort { grid-area: sort; }

    /* compact key: a short line in each class colour with its range underneath, then the decline and Canada */
    .key { display: inline-flex; align-items: flex-end; gap: 8px; }
    .spark-end { font-family: OpenSansBold, sans-serif; font-size: 10px; }
    .spark { overflow: visible; }   /* the end value is kept inside; this is only a safety net */
    .key-item { display: inline-flex; flex-direction: column; align-items: center; gap: 3px; }
    .key-item.apart { margin-left: 10px; }
    /* phones: "Canada-wide trend" on two lines, so the legend stays inside the chart */
    @media (max-width: 600px) {
        .key-item.apart .key-label { white-space: normal; width: 70px; text-align: center; }
    }
    .key-label { font-size: 11px; line-height: 13px; color: var(--brandGray70); white-space: nowrap; }

    .grid-measure { width: 100%; }

    .tiny-grid { display: grid; }

    .cell {
        cursor: default;
        outline: none;
        -webkit-tap-highlight-color: transparent;
    }
    .cell:focus-visible { outline: 2px solid var(--brandLightBlue); outline-offset: 1px; border-radius: 2px; }
    .tiny-cell.active { position: relative; z-index: 2; }
    .pop-chart { margin-top: 2px; }
</style>
