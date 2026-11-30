<script>
    import ChartGraphic from '$lib/posts/ChartGraphic.svelte';
    import SegmentedToggle from './components/SegmentedToggle.svelte';
    import CanadaGlyphMap from './components/CanadaGlyphMap.svelte';
    import { CLASS_BREAKS } from './colors.js';
    import data from '../data/net-change-map.json';

    // net-change-map.json: { meta, cities, frames }, built by the plotting-data notebook in the analysis repo
    const { meta, cities, frames } = data;

    // After inflation (starting rents restated in latest-CPI dollars) is the default view; before inflation = rents as advertised
    const MEASURES = [
        { label: 'After inflation', value: 'real' },
        { label: 'Before inflation', value: 'nominal' },
    ];
    let measure = $state('real');

    let real = $derived(measure === 'real');

    // Dollar scale shared by every pop-up bar: how much an increase / a decrease needs to fill its side of the line (rounded up to $50), so bar lengths compare across cities
    let deltas    = $derived(cities.flatMap(r => [r.latest_rent - r.base_rent, r.latest_rent - r.real_base_rent]));
    let scaleUp   = $derived(Math.ceil(Math.max(...deltas, 0) / 50) * 50);
    let scaleDown = $derived(Math.ceil(Math.max(...deltas.map(d => -d), 0) / 50) * 50);
    // legend caption: two lines in both views, so the legend never changes shape
    // Where the map puts the toggle at the 1080 width (null otherwise: it goes above the map)
    let controlsAt = $state(null);
    let keyTitle = $derived(['Net change in asking rent,', real ? 'after inflation, %' : 'before inflation, %']);
</script>

<div class="net-change-map">
    <!-- The chart's subtitle is in charts.js, under its title; here, how to use it, then the toggle. -->
    {#snippet hint()}<p class="hint">Hover or tap an arrow for details.</p>{/snippet}
    <!-- At 720 the map puts the hint under the toggle, beside its legend (controlsAt.hint); otherwise it's here, above -->
    {#if !controlsAt?.hint}{@render hint()}{/if}
    {#snippet toggle()}
        <SegmentedToggle options={MEASURES} bind:value={measure} label="Show net change as" />
    {/snippet}
    <!-- The toggle: under the map's legend, where the map says (controlsAt); above the map until the map has measured itself -->
    {#if !controlsAt}
        <div class="top">{@render toggle()}</div>
    {/if}

    <div class="map-wrap">
    <!-- The map, its legend, and its pop-ups are drawn parts, hidden from screen readers (which
         get the chart's alt text); the toggle stays outside, usable. -->
    <ChartGraphic>
    <CanadaGlyphMap
        bind:controlsAt
        controlsH={30}
        {frames}
        {cities}
        {measure}
        tiltDeg={meta.arrow_tilt_deg}
        classBreaksNominal={CLASS_BREAKS}
        classBreaksReal={CLASS_BREAKS}
        {keyTitle}
        baseQuarter={meta.baseline_quarter}
        latestQuarter={meta.latest_quarter}
        realYear={meta.real_dollar_year}
        {scaleUp}
        {scaleDown}
    />
    </ChartGraphic>
    {#if controlsAt}
        <div class="over" style:left={controlsAt.left != null ? `${controlsAt.left}px` : null}
            style:right={controlsAt.right != null ? `${controlsAt.right}px` : null} style:top="{controlsAt.top}px">{@render toggle()}{#if controlsAt.hint}{@render hint()}{/if}</div>
    {/if}
    </div>
</div>

<style>
    .net-change-map {
        width: 100%;
    }

    /* Above the graphic: how to use it, then the toggle. Paragraph rules set here, not the page's serif ones. */
    p.hint {
        margin: 14px 0 0;
        padding: 0;
        font-family: OpenSansItalic, sans-serif;
        font-size: 13px;
        line-height: 20px;
        color: var(--brandGray60);
    }
    .top {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 16px;
        margin: 12px 0 14px;
    }
    /* The toggle sits on the map, under the legend, where the map places it */
    .map-wrap { position: relative; }
    .over { position: absolute; }
    .over p.hint { margin-top: 8px; white-space: nowrap; }
</style>
