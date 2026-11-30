<script>
    import ChartGraphic from '$lib/posts/ChartGraphic.svelte';
    import SegmentedToggle from './components/SegmentedToggle.svelte';
    import { scaleLinear } from 'd3';
    import { untrack } from 'svelte';
    import { ASKING_RENT_COLOR, PAID_RENT_COLOR } from './colors.js';
    import data from '../data/asking-vs-paid.json';

    /**
     * A dumbbell per place: one yellow dot for how much asking rents have changed, one blue dot for how much the rents people pay have changed, joined by a
     * thin dashed line. All Canadian metros sits on top, set off by a line; twelve cities follow, sorted by that gap. A toggle picks after or
     * before inflation. The change is measured since late 2023, when asking rents peaked nationally. All the numbers are prepared in the notebook; this only draws.
     *
     * Data is asking-vs-paid.json: { meta, places }.
     */
    const { meta, places } = data;

    // ─── what to show ──────────────────────────────────────────────────────────
    const period = 'since2023';       // the notebook also prepares 'since2019', which this chart no longer offers
    let measure = $state('real');
    let real = $derived(measure === 'real');
    // Switching the measure slides the dots (and the scale) from one set of figures to the other: 0 = before inflation, 1 = after.
    // No animation for readers who ask for reduced motion.
    const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let MIX_TARGET = $derived(real ? 1 : 0);
    const MIX_MS = 450;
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
    const lerp = (a, b, t) => a + (b - a) * t;
    const MEASURES = [
        { label: 'After inflation', value: 'real' },
        { label: 'Before inflation', value: 'nom' },
    ];

    // Canada first, then the cities, largest first by the chosen measure: the change in asking rents, the change in rents paid,
    // or the difference between the two (as printed, from the whole-number figures, so the order matches the labels)
    const SORTS = [
        { label: 'Asking rents', value: 'ask' },
        { label: 'Rents paid', value: 'paid' },
        { label: 'Difference', value: 'gap' },   // the default
    ];
    let sortBy = $state('gap');
    const r0 = (v) => Math.sign(v) * Math.round(Math.abs(v));   // whole numbers; halves away from zero (−15.5 → −16)
    const gapOf = (r) => r0(r.paid) - r0(r.ask);
    let rows = $derived.by(() => {
        const all = places.map((p) => {
            const c = p.changes[period];
            return { name: p.name, prov: p.prov, ask: c[measure].ask, paid: c[measure].paid, both: c };
        });
        const key = sortBy === 'ask' ? (r) => r.ask : sortBy === 'paid' ? (r) => r.paid : gapOf;
        // ties (the same printed gap) by the exact one, then by name
        return [all[0], ...all.slice(1).sort((a, b) => key(b) - key(a) || (b.paid - b.ask) - (a.paid - a.ask) || a.name.localeCompare(b.name))];
    });
    let cities = $derived(rows.slice(1));
    // the same rows in the data's fixed order, and each one's place in the sorted order
    let stable = $derived(places.map((p) => rows.find((r) => r.name === p.name)));
    let rankOf = $derived(new Map(rows.map((r, i) => [r.name, i])));
    let canada = $derived(rows[0]);

    // ─── layout ────────────────────────────────────────────────────────────────
    // Drawn at the chart's full width (720 less the frame's padding and border) until the browser measures the space, so the
    // chart is there on the page as sent, with or without JavaScript; once measured, it redraws to fit.
    const FALLBACK_WIDTH = 678;
    let measured = $state(null);
    let width = $derived(measured ?? FALLBACK_WIDTH);
    let compact = $derived(width < 520);
    const LABEL_W = $derived(compact ? 94 : 140);   // wide enough for "All Canadian metros" on one line
    let margin = $derived({ top: 8, right: 12, bottom: 30, left: LABEL_W });
    let innerW = $derived(Math.max(0, width - margin.left - margin.right));
    const ROW_H = $derived(compact ? 26 : 30);       // every row, Canada's included
    // room kept at each end of the scale for the numbers printed outside the dots
    let VAL_ROOM = $derived(compact ? 30 : 36);   // "−16%" 

    // The horizontal range fits the chosen period and view, in whole tens, and always includes zero.
    const domainOf = (m) => {
        const vals = places.flatMap((p) => [p.changes[period][m].ask, p.changes[period][m].paid, 0]);
        return [Math.floor((Math.min(...vals) - 2) / 10) * 10, Math.ceil((Math.max(...vals) + 2) / 10) * 10];
    };
    const DOMAINS = { nom: domainOf('nom'), real: domainOf('real') };
    let xDomain = $derived(DOMAINS[measure]);
    // the scale the dots are drawn on, sliding between the two views' ranges while the measure changes
    let xScale = $derived(scaleLinear()
        .domain([lerp(DOMAINS.nom[0], DOMAINS.real[0], mix), lerp(DOMAINS.nom[1], DOMAINS.real[1], mix)])
        .range([VAL_ROOM, innerW - VAL_ROOM]));
    // a row's two figures as drawn: between the two views' while the measure changes, otherwise the chosen view's
    const shown = (r, t) => ({ ask: lerp(r.both.nom.ask, r.both.real.ask, t), paid: lerp(r.both.nom.paid, r.both.real.paid, t) });
    let xTicks = $derived.by(() => { const step = xDomain[1] - xDomain[0] > 60 ? 20 : 10, t = []; for (let v = Math.ceil(xDomain[0] / step) * step; v <= xDomain[1]; v += step) t.push(v); return t; });

    // each row's top and height; the cities start a little below the All Canadian metros row, past a separating line
    const SEP_GAP = 12;
    // Names too wide for the name column are set on more than one line (more on phones); a row whose name needs more height
    // than a row has grows to fit it
    const NAME_LINE_H = 13;
    const NAME_LINES = {
        Canada: { wide: ['All Canadian metros'], compact: ['All Canadian', 'metros'] },
        Kitchener: { wide: ['Kitchener–', 'Cambridge–Waterloo'], compact: ['Kitchener–', 'Cambridge–', 'Waterloo'] },
    };
    const nameLines = (r) => NAME_LINES[r.name]?.[compact ? 'compact' : 'wide'] ?? [r.name];
    const rowH = (r) => Math.max(ROW_H, nameLines(r).length * NAME_LINE_H + 2);
    let layout = $derived.by(() => {
        let top = 0;
        return rows.map((r, i) => {
            if (i === 1) top += SEP_GAP;
            const h = rowH(r), L = { top, h, mid: top + h / 2 };
            top += h;
            return L;
        });
    });
    let sepY = $derived(layout[0].h + SEP_GAP / 2);
    let innerH = $derived(layout[layout.length - 1].top + layout[layout.length - 1].h);
    let height = $derived(innerH + margin.top + margin.bottom);

    // whole numbers throughout
    const signed = (v) => { const r = r0(v); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + '%'; };

    // the two periods (they differ: the CMHC survey is taken each October), for the legend and the pop-up
    let askWindow = $derived(meta.windows[period].asking.replace('October', 'Oct'));
    let paidWindow = $derived(meta.windows[period].paid.replace(/October/g, 'Oct'));

</script>

<div class="dumb">
    <!-- The chart's subtitle is in charts.js, under its title. Here, as on the other charts: the legend (with each measure's period),
         the after / before inflation toggle, then how the rows are sorted and how to use them. -->
    <div class="top">
        <div class="left">
        <div class="legend">
            <ChartGraphic>
            <div class="key">
                <span class="key-item"><span class="chip" style="background: {ASKING_RENT_COLOR}; box-shadow: inset 0 0 0 1px var(--brandBlack);"></span><span><b>Asking rents</b>, {askWindow}</span></span>
                <span class="key-item"><span class="chip" style="background: {PAID_RENT_COLOR}; box-shadow: inset 0 0 0 1px var(--brandBlack);"></span><span><b>Rents paid</b>, {paidWindow}</span></span>
            </div>
            </ChartGraphic>
        </div>
        <SegmentedToggle options={MEASURES} bind:value={measure} label="Show rents as" />
        </div>
        <div class="sort">
            <span class="sort-label">Sort by, largest first</span>
            <SegmentedToggle options={SORTS} bind:value={sortBy} label="Sort the cities by" />
        </div>
    </div>

    <!-- The plot is drawn, hidden from screen readers (which get the chart's alt text); the toggle above stays outside. -->
    <ChartGraphic>
    <div class="plot" bind:clientWidth={measured}>
            <svg {width} {height}>
                <g transform="translate({margin.left},{margin.top})">

                    {#each xTicks as t}
                        <line x1={xScale(t)} x2={xScale(t)} y1="0" y2={innerH + 4} class={t === 0 ? 'zero-line' : 'grid-line'} />
                        <text x={xScale(t)} y={innerH + 20} class="svg-label tick" text-anchor="middle">{t > 0 ? '+' : t < 0 ? '−' : ''}{Math.abs(t)}%</text>
                    {/each}

                    <!-- All Canadian metros set apart from the cities: a gap, and a line across it (over the gridlines) -->
                    <line x1={-LABEL_W + 2} x2={width - LABEL_W - 2} y1={sepY} y2={sepY} class="separator" />

                    <!-- drawn in a fixed order (the data's) and placed by a transform at its sorted position, so no element moves in the
                         page and every row slides to its new place when the sort changes -->
                    {#each stable as r (r.name)}
                        {@const i = rankOf.get(r.name)}
                        {@const L = layout[i]}
                        {@const m = L.h / 2}
                        {@const lines = nameLines(r)}
                        {@const d = shown(r, mix)}
                        <g class="row" style:transform="translate(0px, {L.top}px)">
                            <text x={-10} y={m + 4 - (lines.length - 1) * NAME_LINE_H / 2} text-anchor="end" class="name">{#each lines as line, j}<tspan x={-10} dy={j === 0 ? 0 : NAME_LINE_H}>{line}</tspan>{/each}</text>
                            <line x1={xScale(d.ask)} x2={xScale(d.paid)} y1={Math.round(m) + 0.5} y2={Math.round(m) + 0.5} class="link" />
                            <circle cx={xScale(d.ask)} cy={m} r="5" style:fill={ASKING_RENT_COLOR} class="dot ask" />
                            <circle cx={xScale(d.paid)} cy={m} r="5" style:fill={PAID_RENT_COLOR} class="dot paid" />
                            <!-- every row's two numbers, outside its dots, in black -->
                            <text x={xScale(d.ask) + (r.ask < r.paid ? -9 : 9)} y={m + 4} class="val" text-anchor={r.ask < r.paid ? 'end' : 'start'}>{signed(r.ask)}</text>
                            <text x={xScale(d.paid) + (r.ask < r.paid ? 9 : -9)} y={m + 4} class="val" text-anchor={r.ask < r.paid ? 'start' : 'end'}>{signed(r.paid)}</text>
                        </g>
                    {/each}
                </g>
            </svg>
    </div>

    </ChartGraphic>
</div>

<style>
    /* Axis, tick and key labels, the base for the label classes below. Kept first so the rules below win, as the global one did. */
    .svg-label { font-family: OpenSans, sans-serif; font-size: 12px; fill: var(--brandGray70); }
    @media (max-width: 600px) { .svg-label { font-size: 11px; } }

    .dumb { width: 100%; }

    /* the legend (stacked) over the inflation toggle at the left; the sort at the right, both ending on the same line */
    .top {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: flex-end;
        gap: 12px 24px;
        margin: 14px 0 14px;
    }
    .left { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
    .plot { width: 100%; }
    svg { display: block; overflow: visible; }


    .sort { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; margin-left: auto; }
    /* phones: the sort wraps under the legend and toggle, so it starts at the left like them */
    @media (max-width: 600px) { .sort { align-items: flex-start; margin-left: 0; } }
    .sort-label { font-family: OpenSans, sans-serif; font-size: 12px; color: var(--brandGray70); }
    .row { transition: transform 450ms ease-in-out; }
    @media (prefers-reduced-motion: reduce) { .row { transition: none; } }
    .separator { stroke: var(--brandGray60); stroke-width: 1; }
    .grid-line { stroke: var(--brandGray20); stroke-width: 0.5; }
    .zero-line { stroke: var(--brandGray40); stroke-width: 1; }
    .tick { font-size: 12px; fill: var(--brandGray60); }
    @media (max-width: 600px) { .tick { font-size: 11px; } }
    .link { stroke: var(--brandBlack); stroke-width: 1; stroke-dasharray: 3 1; shape-rendering: crispEdges; }   /* a 1px black dashed line (3px dash, 1px gap) between the two dots, on a half pixel so it covers exactly one */
    .dot.ask { stroke: var(--brandBlack); stroke-width: 1; }    /* yellow, edged in black so it holds up on white */
    .dot.paid { stroke: var(--brandBlack); stroke-width: 1; }   /* medium blue, edged in black like the yellow */

    .name { font-family: OpenSans, sans-serif; font-size: 12.5px; fill: var(--brandBlack); }
    .val { font-family: OpenSansBold, sans-serif; font-size: 12px; fill: var(--brandBlack); }
    @media (max-width: 600px) { .val { font-size: 10px; } }

    .key { display: flex; flex-direction: column; gap: 4px; }
    .key-item { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--brandGray70); }
    .key-item b { font-family: OpenSansBold, sans-serif; font-weight: normal; color: var(--brandGray90); }
    .chip { display: inline-block; width: 10px; height: 10px; flex: none; margin-right: 6px; border-radius: 50%; }
    .key-item .chip { margin-right: 0; }


</style>
