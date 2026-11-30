<script>
    /**
     * Small two-button toggle: white buttons with a thin grey border, the chosen one bold and dark, the other faded.
     * Same look as the toggle on the Place & Politics maps. Each label reserves its bold width, so the buttons
     * don't change size when chosen.
     */
    let {
        options = [],            // [{ label, value }]
        value = $bindable(),     // currently chosen value
        onSelect = () => {},
        label = 'Choose a view', // accessible name for the group
        columns = null,          // set: the buttons in a grid this many across, all the same width (as wide as the widest)
        narrowColumns = null,    // …and this many across on phones (max-width 600px), if different
        buttonWidth = null,      // set (px): every button exactly this wide, `gap` apart, in one row (overrides columns)
        gap = 6,
        fontSize = null,         // px, if not the usual 11
    } = $props();
</script>

<div class="toggle" class:grid={columns && !buttonWidth} class:fixed={buttonWidth} style:--cols={columns} style:--cols-narrow={narrowColumns ?? columns}
    style:--bw={buttonWidth ? `${buttonWidth}px` : null} style:--gap={`${gap}px`} style:--fs={fontSize ? `${fontSize}px` : null} role="group" aria-label={label}>
    {#each options as o (o.value)}
        <button type="button" aria-pressed={value === o.value} onclick={() => { value = o.value; onSelect(o.value); }}>
            <span class="lbl" data-text={o.label}>{o.label}</span>
        </button>
    {/each}
</div>

<style>
    .toggle {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 8px 10px;
    }
    .toggle.fixed { display: inline-flex; flex-wrap: nowrap; gap: var(--gap); }
    .toggle.fixed button { width: var(--bw); padding-left: 2px; padding-right: 2px; }
    .toggle.grid { display: inline-grid; grid-template-columns: repeat(var(--cols), 1fr); gap: 6px; }
    @media (max-width: 600px) { .toggle.grid { grid-template-columns: repeat(var(--cols-narrow), 1fr); } }
    .toggle button {
        font-family: OpenSans, sans-serif;
        font-size: var(--fs, 11px);
        color: var(--brandGray90);
        background: white;
        border: 1px solid #c8c8c8;
        border-radius: 0;
        margin: 0;
        padding: 4px 8px;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
    }
    .toggle button:hover {
        border-color: #9ba1a8;
        position: relative;
    }
    .toggle button[aria-pressed='false'] { opacity: 0.75; }
    .toggle button[aria-pressed='false']:hover { opacity: 0.99; }
    .toggle button[aria-pressed='true'] {
        font-family: OpenSansBold, sans-serif;
        color: var(--brandBlack);
        position: relative;
    }
    .toggle button:focus-visible {
        outline: 2px solid var(--brandLightBlue);
        outline-offset: 1px;
        position: relative;
    }
    .lbl {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
    }
    .lbl::after {
        content: attr(data-text);
        height: 0;
        overflow: hidden;
        visibility: hidden;
        font-family: OpenSansBold, sans-serif;
    }
</style>
