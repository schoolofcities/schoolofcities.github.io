<script>
	// A text box with a list of suggestions under it, for the home page's Topic and Geography
	// filters. It replaces a <datalist>, whose dropdown is drawn by the browser and can't be styled:
	// this one is square, with a dark blue border and text, like the boxes and cards around it.
	//
	// Typing narrows the list to the options containing what's typed (anywhere, any case); the box
	// still filters on whatever is typed, chosen from the list or not. Keyboard: Down and Up move
	// through the list (Down opens it), Enter chooses, Escape closes. It follows the ARIA combobox
	// pattern, so a screen reader announces the list, how many options, and the one highlighted.
	let { value = $bindable(''), options = [], label, placeholder = label, oninput } = $props();

	const id = $props.id();
	let open = $state(false);
	let active = $state(-1);
	let list = $state();

	const shown = $derived.by(() => {
		const text = value.trim().toLowerCase();
		return text ? options.filter((option) => option.toLowerCase().includes(text)) : options;
	});

	function show() {
		open = true;
		active = -1;
	}

	let input = $state();

	// The × in the box: empties just this box, and puts the cursor back in it.
	function clear() {
		value = '';
		open = false;
		active = -1;
		oninput?.();
		input?.focus();
	}

	function choose(option) {
		value = option;
		open = false;
		active = -1;
		oninput?.();
	}

	// Keeps the highlighted option in view as the arrow keys move through a long list.
	function reveal() {
		list?.children[active]?.scrollIntoView({ block: 'nearest' });
	}

	function keydown(event) {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			if (!open) return show();
			active = Math.min(active + 1, shown.length - 1);
			reveal();
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			active = Math.max(active - 1, 0);
			reveal();
		} else if (event.key === 'Enter' && open && active >= 0) {
			event.preventDefault();
			choose(shown[active]);
		} else if (event.key === 'Escape' && open) {
			event.preventDefault();
			open = false;
		}
	}
</script>

<div class="combobox">
	<input
		type="text"
		role="combobox"
		aria-label={label}
		aria-autocomplete="list"
		aria-expanded={open && shown.length > 0}
		aria-controls="{id}-list"
		aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
		{placeholder}
		autocomplete="off"
		bind:this={input}
		bind:value
		oninput={() => {
			show();
			oninput?.();
		}}
		onfocus={show}
		onclick={show}
		onblur={() => (open = false)}
		onkeydown={keydown}
	/>

	{#if value}
		<!-- mousedown prevented, so the box keeps its focus (and its list stays shut) while clearing. -->
		<button
			type="button"
			class="clear-value"
			aria-label="Clear {label}"
			onmousedown={(event) => event.preventDefault()}
			onclick={clear}
		>
			<span aria-hidden="true">×</span>
		</button>
	{/if}

	{#if open && shown.length}
		<!-- mousedown, not click, and prevented: otherwise the box loses focus and the list closes
		     before the click lands. -->
		<ul class="options" id="{id}-list" role="listbox" aria-label={label} bind:this={list}>
			{#each shown as option, index (option)}
				<li
					id="{id}-{index}"
					role="option"
					aria-selected={index === active}
					class:active={index === active}
					onmousedown={(event) => {
						event.preventDefault();
						choose(option);
					}}
					onmouseenter={() => (active = index)}
				>
					{option}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.combobox {
		position: relative;
		min-width: 0;
	}

	/* Set as the page's other boxes (the search box in +page.svelte); kept here because a
	   component's input isn't reached by the page's own styles. */
	input {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		font-family: OpenSans;
		font-size: 15px;
		line-height: 20px;
		color: color-mix(in srgb, var(--brandDarkBlue) 80%, transparent);
		background-color: var(--brandWhite);
		border: solid 1px var(--brandDarkBlue);
		border-radius: 0;
		padding: 8px 13px;
		box-shadow: 0 0 15px rgba(0, 0, 0, 0.055);
	}

	/* Room at the right for the ×, so text never runs under it. */
	input {
		padding-right: 36px;
	}

	/* The × at the right end of the box, in the box's text colour, bolder on hover. */
	.clear-value {
		position: absolute;
		top: 50%;
		right: 6px;
		transform: translateY(-50%);
		display: flex;
		align-items: center;
		justify-content: center;
		width: 26px;
		height: 26px;
		padding: 0;
		font-family: OpenSans;
		font-size: 20px;
		line-height: 1;
		color: var(--brandDarkBlue);
		background: none;
		border: none;
		cursor: pointer;
	}

	.clear-value:hover {
		font-family: OpenSansBold;
	}

	.clear-value:focus-visible {
		outline: 2px solid var(--brandMedBlue);
		outline-offset: 1px;
	}

	input::placeholder {
		color: color-mix(in srgb, var(--brandDarkBlue) 80%, transparent);
		opacity: 1;
	}

	input:focus-visible {
		outline: 2px solid var(--brandMedBlue);
		outline-offset: 3px;
	}

	/* Directly under the box, the same width, sharing its bottom border; above the cards. */
	.options {
		position: absolute;
		top: calc(100% - 1px);
		left: 0;
		right: 0;
		z-index: 10;
		max-height: 280px;
		overflow-y: auto;
		margin: 0;
		padding: 4px 0;
		list-style: none;
		background-color: var(--brandWhite);
		border: solid 1px var(--brandDarkBlue);
		border-radius: 0;
		box-shadow: 0 0 15px rgba(0, 0, 0, 0.055);
	}

	li {
		padding: 6px 13px;
		font-family: OpenSans;
		font-size: 14px;
		line-height: 20px;
		color: var(--brandDarkBlue);
		cursor: pointer;
	}

	/* The highlighted option, by arrow key or pointer: reversed out, white on dark blue. */
	li.active {
		color: var(--brandWhite);
		background-color: var(--brandDarkBlue);
	}
</style>
