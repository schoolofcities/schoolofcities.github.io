<script>
    import ChartGraphic from '$lib/posts/ChartGraphic.svelte';
    import data from '../data/headline-context.json';

    /**
     * Two bars, one per direction (rents falling / rising). Every news headline is one square, and the squares of each bar are split into those that give
     * the reader some context and those that do not. Hovering (or tapping, or arrowing to) a tick opens a card with the headline, outlet, date,
     * direction and context tags and a link to the article. All classification is done in the notebooks; this only draws.
     *
     * Data is headline-context.json: { meta, groups: [{ id, label, n, n_context, share, headlines: [{ t, o, d, u, c, f }] }] }.
     */
    const { meta, groups } = data;

    // Context is the thing the page is about, so it takes the colour (brand medium green); a headline without any is a neutral grey.
    // Checked with the dataviz validator: the pair separates for colour-blind readers (ΔE 16 deutan) and the grey clears 2.3:1; since the grey is under 3:1, the counts
    // are printed beside each bar and every headline is also in the list underneath.
    const COLOR_CONTEXT = 'var(--brandMedGreen)';
    const COLOR_NONE    = 'var(--brandGray40)';               // #999999, about 2.8:1 on white (just under 3:1 for non-text; every count is printed)
    const DIM = 0.32;

    // ─── layout ────────────────────────────────────────────────────────────────
    // A waffle: every headline is one square, in ROWS rows, filled a column at a time from the left, so each group still reads as a
    // bar whose length is its number of headlines. The context squares come first, as a solid block, then a gap (SEP), then the rest.
    // Both groups share the same square size and rows, so their lengths compare directly; the longest fills the width.
    // Squares and gaps are whole CSS pixels, which are whole device pixels on any screen, so every square is drawn crisp and every
    // gap is the same (thin lines a pixel or two wide could not be: they blurred unevenly between the pixels).
    // Drawn at the chart's full width (720 less the frame's padding and border) until the browser measures the space, so the
    // bars are there on the page as sent, with or without JavaScript; once measured, they redraw to fit.
    const FALLBACK_WIDTH = 678;
    let measured = $state(null);
    let width = $derived(measured ?? FALLBACK_WIDTH);
    let compact = $derived(width < 520);
    // phones: twice the rows, so half the columns and squares about twice as large
    let ROWS = $derived(compact ? 12 : 6);
    const SEP = 6;                                           // extra air between the context and no-context parts of a bar
    const padY = 3;                                          // room above and below the squares for the selected one to grow
    const colsOf = (n) => Math.ceil(n / ROWS);
    const ctxColsOf = (g) => colsOf(g.n_context);
    const sepOf = (g) => (g.n_context > 0 && g.n_context < g.n ? SEP : 0);
    let maxCols = $derived(Math.max(...groups.map((g) => ctxColsOf(g) + colsOf(g.n - g.n_context))));
    let pitch = $derived(Math.max(2, Math.floor((width - SEP) / maxCols)));   // px from one square to the next, whole
    let gap = $derived(pitch >= 8 ? 2 : 1);                                    // px between squares
    let cell = $derived(pitch - gap);                                          // px per square
    let barH = $derived(ROWS * pitch - gap);
    let svgH = $derived(barH + padY * 2);

    // Where headline i of a group sits: its part (context first), then its column and row within that part, column by column.
    function cellOf(g, i) {
        const rest = i >= g.n_context;
        const j = rest ? i - g.n_context : i;
        const x0 = rest ? ctxColsOf(g) * pitch + sepOf(g) : 0;
        return { x: x0 + Math.floor(j / ROWS) * pitch, y: padY + (j % ROWS) * pitch };
    }

    // A point in the bar (px from its top left) -> the headline whose square it is on, or the nearest one, so the pointer never
    // falls between two squares.
    function indexAt(g, x, y) {
        const ctxW = ctxColsOf(g) * pitch;
        const rest = sepOf(g) === 0 ? g.n_context === 0 : x >= ctxW + sepOf(g) / 2;
        const count = rest ? g.n - g.n_context : g.n_context;
        const x0 = rest ? ctxW + sepOf(g) : 0;
        const col = Math.max(0, Math.min(colsOf(count) - 1, Math.floor((x - x0) / pitch)));
        const row = Math.max(0, Math.min(ROWS - 1, Math.floor((y - padY) / pitch)));
        const j = Math.min(count - 1, col * ROWS + row);
        return rest ? g.n_context + j : j;
    }

    // ─── formatting ────────────────────────────────────────────────────────────
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const fmtDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
    const directionTag = (g) => g.label;                     // "Rents falling" / "Rents rising"
    const pct = (v) => `${Math.round(v)}%`;
    const listOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join(''));

    // ─── hover / tap / keyboard ────────────────────────────────────────────────
    // sel = { row, idx, pinned }: the tick whose card is open. A pinned card stays open when the pointer leaves (click, tap, or keyboard).
    let sel = $state(null);
    let hideTimer = null;
    let root = $state(null);
    let cardEl = $state(null);
    let wraps = $state([]);       // each row's .bar-wrap element, which the card is placed against
    let layoutTick = $state(0);   // bumped on resize so the card is placed again

    // ChartFrame puts the graphic inside a scroll container, which clips anything that sticks out of it, so the
    // card moves itself to <body> and is placed in page coordinates against its bar instead.
    function portal(node) {
        document.body.appendChild(node);
        return { destroy: () => node.remove() };
    }

    function cancelHide() { if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; } }
    function scheduleHide() {
        cancelHide();
        hideTimer = setTimeout(() => { if (sel && !sel.pinned) sel = null; }, 160);   // long enough to travel from the tick to the card
    }

    // The headline under the pointer, from where it is in the bar.
    function pointIndex(ri, e) {
        const r = e.currentTarget.getBoundingClientRect();
        return indexAt(groups[ri], e.clientX - r.left, e.clientY - r.top);
    }

    function preview(ri, e) {
        cancelHide();
        const idx = pointIndex(ri, e);
        if (sel && sel.pinned && sel.row === ri && sel.idx === idx) return;
        sel = { row: ri, idx, pinned: false };
    }
    function onDown(ri, e) { if (e.pointerType === 'touch') preview(ri, e); }
    function onMove(ri, e) {
        if (e.pointerType === 'touch' && e.buttons === 0) return;     // a finger only scrubs while it is down
        preview(ri, e);
    }
    function onLeave(e) { if (e.pointerType !== 'touch') scheduleHide(); }
    function onUp(ri, e) { if (e.pointerType === 'touch') { sel = { row: ri, idx: pointIndex(ri, e), pinned: true }; } }
    function onCancel() { if (sel && !sel.pinned) sel = null; }
    function onClick(ri, e) {
        if (e.pointerType === 'touch' || e.detail === 0) return;      // touch pins on release; detail 0 = synthetic/keyboard click
        const idx = pointIndex(ri, e);
        sel = sel && sel.pinned && sel.row === ri && sel.idx === idx ? null : { row: ri, idx, pinned: true };
    }

    function onKey(ri, e) {
        const n = groups[ri].n;
        let idx = sel && sel.row === ri ? sel.idx : -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') idx = Math.min(n - 1, idx + 1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') idx = Math.max(0, idx < 0 ? 0 : idx - 1);
        else if (e.key === 'Home') idx = 0;
        else if (e.key === 'End') idx = n - 1;
        else if (e.key === 'Escape') { sel = null; return; }
        else if (e.key === 'Enter') {
            // the card's link is no longer next to the bar in the tab order, so Enter opens the article instead
            if (sel && sel.row === ri) { e.preventDefault(); window.open(groups[ri].headlines[sel.idx].u, '_blank', 'noopener,noreferrer'); }
            return;
        }
        else return;
        e.preventDefault();
        sel = { row: ri, idx, pinned: true, kb: true };
    }
    function onBlur() { if (sel && sel.kb) sel = null; }

    // a pinned card closes when the reader clicks anywhere else
    function onWindowDown(e) { if (sel && sel.pinned && root && !root.contains(e.target) && !(cardEl && cardEl.contains(e.target))) sel = null; }
    function onWindowKey(e) { if (e.key === 'Escape' && sel) sel = null; }

    // ─── the card ──────────────────────────────────────────────────────────────
    const CARD_W = $derived(Math.min(312, Math.max(0, width)));
    function cardLeft(g, idx) {
        const centre = cellOf(g, idx).x + cell / 2;
        return Math.max(0, Math.min(width - CARD_W, centre - CARD_W / 2));
    }

    // Sits against the bar: above the first one, below the second. Page coordinates, so it scrolls with the page.
    let cardPos = $derived.by(() => {
        layoutTick;
        if (!sel || !wraps[sel.row]) return null;
        const r = wraps[sel.row].getBoundingClientRect();
        const above = sel.row === 0;
        return {
            above,
            left: r.left + window.scrollX + cardLeft(groups[sel.row], sel.idx),
            top: (above ? r.top : r.bottom) + window.scrollY,
        };
    });

    let announce = $derived.by(() => {
        if (!sel) return '';
        const g = groups[sel.row], h = g.headlines[sel.idx];
        return `Headline ${sel.idx + 1} of ${g.n}, ${g.label.toLowerCase()}: ${h.t}. ${h.o}, ${fmtDate(h.d)}. ${h.c ? 'Some context.' : 'Little context.'}`;
    });
</script>

<svelte:window onpointerdown={onWindowDown} onkeydown={onWindowKey} onresize={() => layoutTick++} />

<div class="hc" bind:this={root}>
    <!-- The chart's subtitle is in charts.js, under its title; here, how to use it. -->
    <p class="hint">Hover or tap a square to read the headline.</p>

    <div class="rows" bind:clientWidth={measured}>
        {#each groups as g, ri (g.id)}
            <section class="row" aria-label="{g.label}: {g.n_context} of {g.n} headlines have some context">
                <p class="row-title"><span class="dir">{g.n} headlines about {g.label.toLowerCase()}</span></p>

                <div class="bar-wrap" bind:this={wraps[ri]}>
                        <!-- a custom keyboard widget (arrow keys step through the headlines), so it takes focus and key events deliberately -->
                        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
                        <div
                            class="bar-focus"
                            role="application"
                            tabindex="0"
                            aria-label="{g.label}: {g.n} headlines, one square each; {g.n_context} have some context. Use the left and right arrow keys to read them one by one, and Enter to open the article."
                            onkeydown={(e) => onKey(ri, e)}
                            onblur={onBlur}
                        >
                        <!-- The squares are drawn, so hidden; the bar around them stays focusable, and the
                             arrow keys read its headlines aloud (below) and open their cards. -->
                        <ChartGraphic>
                        <svg {width} height={svgH}>
                            {#each g.headlines as h, i (i)}
                                {@const isSel = sel && sel.row === ri && sel.idx === i}
                                {@const dim = sel && sel.row === ri && !isSel}
                                {@const c = cellOf(g, i)}
                                <!-- the selected square grows a little on every side, into the gaps and padding around it -->
                                <rect
                                    x={isSel ? c.x - 2 : c.x} y={isSel ? c.y - 2 : c.y}
                                    width={isSel ? cell + 4 : cell} height={isSel ? cell + 4 : cell}
                                    style:fill={h.c ? COLOR_CONTEXT : COLOR_NONE}
                                    opacity={dim ? DIM : 1}
                                    shape-rendering="crispEdges"
                                />
                            {/each}
                            <!-- one transparent target over the whole bar, so the pointer never falls between ticks -->
                            <rect
                                x="0" y="0" {width} height={svgH} fill="transparent" class="hit"
                                role="presentation"
                                onpointerdown={(e) => onDown(ri, e)}
                                onpointermove={(e) => onMove(ri, e)}
                                onpointerleave={onLeave}
                                onpointerup={(e) => onUp(ri, e)}
                                onpointercancel={onCancel}
                                onclick={(e) => onClick(ri, e)}
                            />
                        </svg>
                        </ChartGraphic>
                        </div>

                        {#if sel && sel.row === ri && cardPos}
                            {@const h = g.headlines[sel.idx]}
                            <div
                                class="card"
                                class:above={cardPos.above}
                                use:portal
                                bind:this={cardEl}
                                style="left: {cardPos.left}px; top: {cardPos.top}px; width: {CARD_W}px;"
                                onpointerenter={cancelHide}
                                onpointerleave={scheduleHide}
                                role="presentation"
                            >
                                <div class="tags">
                                    <span class="tag">{directionTag(g)}</span>
                                    <span class="tag"><span class="chip" style="background: {h.c ? COLOR_CONTEXT : COLOR_NONE}"></span>{h.c ? 'Some context' : 'Little context'}</span>
                                </div>
                                <p class="c-title">{h.t}</p>
                                <p class="c-sub">{h.o} · {fmtDate(h.d)}</p>
                                {#if h.f.length}
                                    <p class="c-why">{h.f.map((f) => meta.flag_labels[f]).join(' · ')}</p>
                                {/if}
                                <a class="c-link" href={h.u} target="_blank" rel="noopener noreferrer">Read the article ↗</a>
                            </div>
                        {/if}
                </div>
                <!-- the share with some context, under its bar -->
                <p class="row-stat"><span class="pct">{pct(g.share)}</span> have some context<span class="muted">(<span class="n-ctx">{g.n_context}</span> of {g.n})</span></p>
            </section>
        {/each}
    </div>

    <p class="sr-only" aria-live="polite">{announce}</p>
</div>

<style>
    .hc {
        width: 100%;
    }

    /* One 18px step between the blocks of this chart: under the frame's rule (14px here plus the 4px
       below the rule), from the hint to the first row, and from one row's bar to the next row (3px of
       padding inside the bar's SVG, for a selected square to grow, plus 15px). Inside a row, its title,
       figure, and bar sit close together, as one block. Paragraph rules set here, not the page's serif ones. */
    p.hint {
        margin: 14px 0 18px;
        padding: 0;
        font-family: OpenSansItalic, sans-serif;
        font-size: 13px;
        line-height: 20px;
        color: var(--brandGray60);
    }

    .rows { width: 100%; position: relative; }
    .row { margin-top: 15px; }
    .row:first-of-type { margin-top: 0; }

    .row p { margin: 0; padding: 0; font-family: OpenSans, sans-serif; line-height: 20px; font-size: 14px; color: var(--brandGray80); text-align: left; }
    .row-stat { display: flex; align-items: center; gap: 6px; margin-top: 2px; }
    .dir { font-family: OpenSansBold, sans-serif; font-weight: normal; font-size: 15px; margin-right: 8px; color: var(--brandGray90); }
    .pct { font-family: OpenSansBold, sans-serif; font-weight: normal; font-size: 17px; color: var(--brandMedGreen); margin-right: -2px; }
    .muted { font-size: 12.5px; color: var(--brandGray60); }
    .row-stat .muted { margin-left: 2px; }
    .n-ctx { color: var(--brandMedGreen); font-family: OpenSansBold, sans-serif; font-weight: normal; }

    .bar-wrap { position: relative; }
    svg { display: block; overflow: visible; touch-action: pan-y; cursor: pointer; }
    .bar-focus:focus { outline: none; }
    .bar-focus:focus-visible { outline: 2px solid var(--brandGray80); outline-offset: 2px; }
    .hit { touch-action: pan-y; }

    .chip { display: inline-block; width: 10px; height: 10px; flex: none; }

    /* the card: sits against the bar (above the first bar, below the second) so the pointer can move from the tick into it and click the link */
    .card {
        position: absolute;
        z-index: 20;
        box-sizing: border-box;
        background: var(--brandWhite);
        color: var(--brandGray90);
        border: 1px solid var(--brandGray80);
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
        padding: 9px 11px 10px;
        font-family: OpenSans, sans-serif;
        font-size: 12px;
        line-height: 1.45;
        text-align: left;
        cursor: default;
    }
    .card.above { transform: translateY(-100%); }
    .tags { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 6px; }
    .tag {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 1px 7px 1px 6px;
        border: 1px solid var(--brandGray50);
        font-size: 11px;
        line-height: 17px;
        color: var(--brandGray80);
    }
    .tag .chip { width: 8px; height: 8px; }
    .card p { margin: 0; padding: 0; font-family: OpenSans, sans-serif; line-height: 1.45; }
    .card .c-title { font-family: OpenSansBold, sans-serif; font-weight: normal; font-size: 13px; line-height: 1.4; color: var(--brandGray90); }
    .card .c-sub { margin-top: 3px; font-size: 12px; color: var(--brandGray70); }
    .card .c-why { margin-top: 5px; font-size: 11.5px; color: var(--brandGray70); font-family: OpenSansItalic, sans-serif; }
    .card .c-link { display: inline-block; margin-top: 7px; font-family: OpenSans, sans-serif; font-size: 12px; }

    .sr-only {
        position: absolute;
        width: 1px; height: 1px;
        margin: -1px; padding: 0;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
        border: 0;
    }
</style>
