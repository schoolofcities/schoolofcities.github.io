<script>
	import { base } from '$app/paths';
	import PageHead from '$lib/PageHead.svelte';
	import Password from '$lib/Password.svelte';
	import { HOME_PROTECTED, HOME_PASSWORD } from '$lib/home/homeGate.js';
	import AtlasChart from '$lib/home/AtlasChart.svelte';
	import BannerMap from '$lib/home/BannerMap.svelte';
	import { catalogue, places, topics, capitalize, KINDS, KIND_COLOUR } from '$lib/home/catalogue.js';
	import { BASE_PATH, SITE_ORIGIN } from '$lib/site.js';
	import { formatAuthorList } from '$lib/meta.js';
	import Combobox from '$lib/home/Combobox.svelte';

	// The newest work below the banner, as a grid of tiles two across. Twelve to begin with, and a
	// button for twelve more; the buttons above filter by kind (Read, Explore, Projects; see KINDS
	// in catalogue.js).
	const PAGE = 12;
	// The Topic box's suggestions: every tag in use, as shown ("Public Transit").
	const topicOptions = topics.map(([tag]) => capitalize(tag));
	// The grid lists the pieces (Read and Explore); projects, collections of pieces, have their
	// own section below it.
	const all = catalogue.filter((item) => item.card && item.kind !== 'project');
	const projects = catalogue.filter((item) => item.card && item.kind === 'project');
	const FILTER_KINDS = KINDS.filter(([kind]) => kind !== 'project');

	// A link to a place further down this page ("Get in touch" to Contact) slides there rather
	// than jumping, unless the visitor has asked their device for less motion.
	function slideTo(event) {
		const target = document.getElementById(event.currentTarget.getAttribute('href').slice(1));
		if (!target) return;
		event.preventDefault();
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
	}

	let query = $state('');
	let topic = $state('');
	let place = $state('');
	let filter = $state('');
	let shown = $state(PAGE);

	// What the search box looks through, lower-cased once rather than on every keystroke.
	const searchable = new Map(
		all.map((item) => [
			item.id,
			[item.title, item.summary, item.type, item.partOf ?? '', ...item.authors, ...item.tags, ...item.geography]
				.join(' ')
				.toLowerCase()
		])
	);

	const matching = $derived.by(() => {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		const topicText = topic.trim().toLowerCase();
		const placeText = place.trim().toLowerCase();

		return all
			.filter((item) => !filter || item.kind === filter)
			.filter((item) => !topicText || item.tags.some((tag) => tag.toLowerCase().includes(topicText)))
			.filter((item) => !placeText || item.geography.some((name) => name.toLowerCase().includes(placeText)))
			.filter((item) => words.every((word) => searchable.get(item.id).includes(word)));
	});
	const filtering = $derived(Boolean(query.trim() || topic.trim() || place.trim() || filter));

	// Any change to what is asked for starts the list again at the first twelve.
	const restart = () => (shown = PAGE);

	// Choosing a kind shows only that kind; choosing it again turns it off, which shows everything.
	function choose(value) {
		filter = filter === value ? '' : value;
		restart();
	}

	function clearFilters() {
		query = '';
		topic = '';
		place = '';
		filter = '';
		restart();
	}

	// UTC, so a date never shifts a day with the reader's time zone (as on the cards).
	const formatDate = (iso) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-CA', {
			timeZone: 'UTC',
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});

	// The about band at the bottom of the page: the same words as the About page.
	const services = [
		{
			name: 'Within the School of Cities',
			text: "We make the maps and data visualizations for much of the School of Cities' and affiliates' research and knowledge mobilization products. These range from one-off graphics for reports and online publications to longer form visual essays, data tools, and dashboards aimed at communicating urban research to varied audiences."
		},
		{
			name: 'Working with us',
			contact: true,
			text: 'Beyond our core work, we occasionally collaborate with researchers, centres, and units across the University of Toronto, as well as with outside organizations. We are happy to answer questions, offer advice, and point to or adapt resources for free. For collaboration on larger projects, we typically need funding to help pay for a research assistant\'s salary.'
		}
	];

	// How we work: how the work is made. The AI card is Jeff's wording; the Reproducible card is
	// still a placeholder from his notes, to be rewritten.
	const practices = [
		{
			name: 'Open source',
			text: 'Almost everything we make is built with open-source software and publicly available data, is hosted on GitHub, and is designed to be reproducible. See each project\'s page or repository for its code, data, and methods.',
			href: 'https://github.com/schoolofcities',
			linkText: 'School of Cities on GitHub'
		},
		{
			name: 'AI',
			text: 'We sometimes use AI to assist for specific tasks (writing code for data analysis, web development, prototyping charts and maps), never to produce a whole piece. A human checks everything at each stage. Authors and contributors are noted on each project.'
		}
	];

	const learning = [
		{
			name: 'Micro-credentials',
			text: 'The School of Cities offers two fully online microcredentials in urban data analytics and visualization and in urban data storytelling. They are self-directed, six weeks each, and built for early- to mid-career professionals.',
			href: 'https://schoolofcities.utoronto.ca/learning-sofc/urban-data-professional-advancement/',
			external: true
		},
		{
			name: 'Workshops',
			text: "We occasionally run bespoke workshops and training, from short sessions of about two hours to intensive multi-day workshops. We start from your group's current level of expertise and build practical skills in mapping, data visualization, and storytelling.",
			href: '#contact',
			external: false
		},
		{
			name: 'Open online textbook',
			text: 'We created a free, online textbook with hands-on tutorials in data analysis (Python, spreadsheets, and QGIS), visualization (designing effective maps and charts), and narrative techniques for communicating urban data.',
			href: 'https://schoolofcities.github.io/urban-data-storytelling/',
			external: true
		}
	];

	const hrefOf = (item) => (item.external ? item.href : `${base}${item.href}`);

	// "Read", "Explore", "Projects", by kind, for what a screen reader hears in place of a card's dot.
	const kindLabel = Object.fromEntries(KINDS.map(([kind, label]) => [kind, label]));

	// The tiles are a masonry grid: cards differ in height (their titles and summaries run to
	// different lengths), and each sits the same gap below the one above it in its column, rather
	// than in rows that line up. The grid's rows are ROW px tall with no gap between them, and each
	// tile spans as many as its card (plus the gap) needs, so the first row starts level and the
	// columns drift apart only as the cards' heights differ. Measured, so it's
	// redone whenever a card's size changes: a new column width, fonts loading, or a hidden tile
	// being shown. The list stays in reading order, newest first, for keyboards and screen readers.
	// Without scripting the grid is never switched on (see `masonry` below) and the tiles sit in
	// plain rows.
	const ROW = 2;
	const GAP = 32;
	let masonry = $state(false);

	function fit(node) {
		const card = node.firstElementChild;
		const set = () => {
			const height = card.getBoundingClientRect().height;
			node.style.gridRowEnd = `span ${Math.ceil((height + GAP) / ROW)}`;
		};
		const observer = new ResizeObserver(set);
		observer.observe(card);
		masonry = true;
		return { destroy: () => observer.disconnect() };
	}

	// What a crawler or AI tool reads: the team, and every item in the catalogue with its address,
	// so the whole list is there however few tiles the page shows. Built from the same catalogue as
	// the tiles, so a new post or link is added to it with no edit here. A post gets this site's
	// address; work hosted elsewhere carries its own.
	const jsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'CollectionPage',
		name: 'Maps & Data Visualization',
		url: `${SITE_ORIGIN}${BASE_PATH}/`,
		description:
			'Maps, charts, data stories, and interactive tools from the Maps and Data Visualization team at the School of Cities, University of Toronto.',
		publisher: { '@type': 'Organization', name: 'School of Cities, University of Toronto', url: 'https://schoolofcities.utoronto.ca/' },
		mainEntity: {
			'@type': 'ItemList',
			numberOfItems: catalogue.length,
			itemListElement: catalogue.map((item, index) => ({
				'@type': 'ListItem',
				position: index + 1,
				name: item.title,
				url: item.external ? item.href : `${SITE_ORIGIN}${BASE_PATH}${item.href}`,
				description: item.summary
			}))
		}
	}).replace(/</g, '\\u003c');
</script>

<!-- Before "Clear all filters": a multiplication sign, in the button's own font, a little larger than
     the text. -->
{#snippet cross()}
	<span class="cross" aria-hidden="true">×</span>
{/snippet}

<!-- One card, as listed in the grid and in Projects. `footer` is false for a project card, which
     has no authors-and-date line: a project is a collection, credited on its pieces. -->
{#snippet card(item, footer = true)}
	<a
		href={hrefOf(item)}
		target="_blank"
		rel="noopener noreferrer"
	>
		<img src={item.card} alt="" width="1200" height="630" loading="lazy" decoding="async" />
		<div class="card-text">
			<h3 class="title">{item.title}<span class="hidden-text"> ({kindLabel[item.kind]})</span><span class="hidden-text"> (opens {item.external ? 'another site ' : ''}in a new tab)</span></h3>
			<span class="summary">{item.summary}</span>
			{#if footer}
				<span class="footer">
					<span class="authors">{formatAuthorList(item.authors)}</span>
					<span class="date">{formatDate(item.updated)}</span>
				</span>
			{/if}
		</div>
	</a>
{/snippet}

<PageHead
	title="Maps & Data Visualization | School of Cities"
	description="At the School of Cities we create maps, charts, data stories, and interactive tools that help people understand cities, from the Maps and Data Visualization team at the School of Cities, University of Toronto."
	route="/"
	jsonLd={HOME_PROTECTED ? undefined : jsonLd}
	noindex={HOME_PROTECTED}
/>

<svelte:head>
	<!-- Without scripting there is no "Load more", so every tile is shown. -->
	<noscript>
		<style>
			.tile[hidden] {
				display: block;
			}
		</style>
	</noscript>
</svelte:head>

<!-- Behind a password while the page is under development (see homeGate.js). -->
<Password
	slug="home"
	password={HOME_PASSWORD}
	locked={HOME_PROTECTED}
>
<section class="banner">
	<!-- Hidden for now, to see the banner without the map. -->
	<!-- <BannerMap /> -->
	<div class="banner-inner">
		<div class="intro">
			<h1>Maps & Data Visualization</h1>
			<p class="lede">
				At the School of Cities, we create maps, charts, data stories, and interactive tools to share and explore urban research.
			</p>
		</div>

		<AtlasChart />
	</div>
</section>

<div class="work">
	<div class="inner">
		<!-- Not shown: it names this section for the page's outline, with each tile's title a heading under it. -->
		<h2 class="hidden-text">Latest work</h2>

		<form class="toolbar" role="search" aria-label="Filter our work" onsubmit={(event) => event.preventDefault()}>
			<div class="row">
				<div class="filters" role="group" aria-label="Type">
					{#each FILTER_KINDS as [value, label, description]}
						<!-- Drawn as on when it's the chosen kind, or when no kind is chosen and so every
						     kind is showing; aria-pressed is true only for a chosen kind, since that is
						     the only one actually filtering. -->
						<button
							type="button"
							class={value}
							style:--dot={KIND_COLOUR[value]}
							class:on={!filter || filter === value}
							aria-pressed={filter === value}
							onclick={() => choose(value)}
						>
							<span class="name">{label}</span>
							<span class="desc">{description}</span>
						</button>
					{/each}
				</div>
			</div>

			<div class="fields">
				<label class="hidden-text" for="query">Search</label>
				<!-- The search box, with under its right end how many pieces match, of all of them: small and
				     quiet, and announced politely to screen readers as it changes. -->
				<div class="search-cell">
					<input id="query" class="search" type="search" bind:value={query} oninput={restart} placeholder="Search" autocomplete="off" />
					<!-- Under the box, from the left: the count, then (when something is filtered) the way to
					     clear it all. Out of the flow, in the empty space below, so nothing moves. -->
					<div class="under">
						<p class="count" aria-live="polite">{matching.length} of {all.length}</p>
						{#if filtering}
							<button type="button" class="clear" onclick={clearFilters}>{@render cross()}Clear all filters</button>
						{/if}
					</div>
				</div>

				<!-- Topic and geography share the middle column, side by side. -->
				<div class="pair">
					<Combobox label="Topic" options={topicOptions} bind:value={topic} oninput={restart} />
					<Combobox label="Geography" options={places} bind:value={place} oninput={restart} />
				</div>

				<!-- Down to the About band at the bottom of the page. -->
				<a
					class="about-link"
					href="#about"
					onclick={(event) => {
						event.preventDefault();
						document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' });
					}}
				>
					About
					<span class="down" aria-hidden="true"></span>
				</a>
			</div>
		</form>

		<ul class="tiles" class:masonry>
			<!-- Every item is in the page, so a crawler reading the HTML finds every link; those past
			     the first twelve stay hidden (and their images unloaded) until "Load more". -->
			{#each matching as item, index (item.id)}
				<!-- --i is the card's place in its batch of twelve, which staggers its fade-in. -->
				<li
					class="tile {item.kind}"
					hidden={index >= shown}
					style:--i={index % PAGE}
					style:--kind={KIND_COLOUR[item.kind]}
					use:fit
				>
					{@render card(item)}
				</li>
			{/each}
		</ul>

		{#if !matching.length}
			<div class="empty">
				<p>Nothing matches those filters.</p>
			</div>
		{/if}

		<div class="more-row">
			{#if shown < matching.length}
				<button type="button" class="more" onclick={() => (shown += PAGE)}>Load more</button>
			{/if}
			<button type="button" class="top on-white" onclick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
				Back to top
			</button>
		</div>
	</div>
</div>

<!-- Collections of pieces, some led by the team and some supported by it, on their own rather than
     mixed in with the pieces above (their parts are listed there); on a band of their own, a pale
     tint, so the section reads apart from the archive. -->
<section class="projects" aria-labelledby="projects-heading">
	<div class="inner">
		<h2 id="projects-heading">Projects</h2>
		<p class="projects-intro">Collections of work led or supported by our team.</p>
		<ul class="tiles" class:masonry>
			{#each projects as item (item.id)}
				<li class="tile {item.kind}" style:--kind={KIND_COLOUR[item.kind]} use:fit>
					{@render card(item, false)}
				</li>
			{/each}
		</ul>

		<div class="more-row">
			<button type="button" class="top on-white" onclick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
				Back to top
			</button>
		</div>
	</div>
</section>

<!-- At the bottom, before the footer: who we are and what we do, in the About page's words, on a
     medium blue band. -->
<section class="about-band" id="about" aria-labelledby="about-heading">
	<div class="band-inner">
		<h2 id="about-heading">About</h2>

		<div class="band-block">
			<h3 class="band-title">What we do</h3>
			<div class="band-grid">
				{#each services as item (item.name)}
					<div class="band-item">
						<h4>{item.name}</h4>
						<p>{item.text}</p>
						{#if item.contact}
							<a class="arrow" href="#contact" onclick={slideTo}>Get in touch</a>
						{/if}
					</div>
				{/each}
			</div>
		</div>

		<div class="band-block">
			<h3 class="band-title">How we work</h3>
			<div class="band-grid">
				{#each practices as item (item.name)}
					<div class="band-item">
						<h4>{item.name}</h4>
						<p>{item.text}</p>
						{#if item.href}
							<a class="arrow" href={item.href} target="_blank" rel="noopener noreferrer">
								{item.linkText}
							</a>
						{/if}
					</div>
				{/each}
			</div>
		</div>

		<div class="band-block">
			<h3 class="band-title">Learning</h3>
			<div class="band-grid">
				{#each learning as item (item.name)}
					<div class="band-item">
						<h4>{item.name}</h4>
						<p>{item.text}</p>
						<a
							class="arrow"
							href={item.href}
							target={item.external ? '_blank' : undefined}
							rel={item.external ? 'noopener noreferrer' : undefined}
							onclick={item.external ? undefined : slideTo}
						>
							{item.external ? 'Visit' : 'Get in touch'}
						</a>
					</div>
				{/each}
			</div>
		</div>

		<div class="band-block" id="contact">
			<h3 class="band-title">Contact</h3>
			<p>The Maps and Data Visualization team is led by <a href="https://schoolofcities.utoronto.ca/people/jeff-allen/" target="_blank" rel="noopener">Jeff Allen</a>, Senior Research Associate at the School of Cities.</p>
			<p>
				Questions about a project, a dataset, or training? Send an email to:
				<a href="mailto:jeff.allen@utoronto.ca">jeff.allen@utoronto.ca</a>
			</p>
		</div>

		<!-- A second way back up, at the very end of the band, for whoever has read to the bottom. -->
		<div class="band-foot">
			<button type="button" class="top" onclick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
				Back to top
			</button>
		</div>
	</div>
</section>
</Password>

<style>
	.banner {
		position: relative;
		overflow: hidden;
		/* A little over half of the window's height on a desktop, with the content centred in
		   it; never less than the content needs. */
		display: flex;
		align-items: center;
		min-height: min(54vh, 520px);
		z-index: 1;
		box-sizing: border-box;
		/* On top, the same line as the About band's edges and inner dividers; medium blue below. */
		border-top: 1px solid var(--ruleOnBlue);
		border-bottom: 1px solid var(--brandMedBlue);
		/* Dark blue at the top left, shading only a little way towards medium blue at the bottom right. */
		background: linear-gradient(
			to bottom right,
			var(--brandDarkBlue),
			color-mix(in srgb, var(--brandDarkBlue) 65%, var(--brandMedBlue))
		);
		color: var(--brandWhite);
	}

	.banner-inner {
		width: 100%;
		position: relative; /* above the map */
		pointer-events: none; /* so the map behind can be dragged from the gaps between things */
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 40px;
		align-items: center;
		max-width: 1560px;
		margin: 0 auto;
		/* The sides line up with the header's logo (left) and links (right). */
		padding: 36px 36px 44px 44px;
	}

	/* One line on a wide screen, sized to fit the text column; it wraps where the
	   banner stacks (below). */
	h1,
	.lede,
	.banner-inner > :global(.atlas-wrap) {
		pointer-events: auto;
	}

	h1 {
		margin: 0;
		/* The School of Cities main site's colour strip, as the line under the title: light blue
		   through yellow to red, from the brand colours. */
		padding-bottom: 20px;
		border-bottom: 3px solid;
		border-image: linear-gradient(to right, var(--brandLightBlue), var(--brandYellow), var(--brandRed)) 1;
		width: fit-content; /* so the line is as long as the title */
		white-space: nowrap;
		font-size: clamp(31px, calc(4.8vw - 9px), 63px);
		line-height: 0.98;
		letter-spacing: -0.01em;
		color: var(--brandWhite);
	}

	/* As wide as the title, so the subtitle below it wraps to the title's width. */
	.intro {
		width: fit-content;
		max-width: 100%;
	}

	/* No width of its own (so it doesn't widen the block past the title), then the whole of it. */
	.lede {
		width: 0;
		min-width: 100%;
		margin: 22px 0 0;
		padding: 0;
		font-family: SourceSerifItalic;
		font-size: 21.5px;
		line-height: 33.9px;
		color: var(--brandWhite);
	}

	/* ---- The tiles. ---- */
	/* The gap before the About band is the bottom padding. */
	.work {
		padding: 72px 0 104px;
		/* The same off-white as the background of a post (--brandPageBackground in styles.css). */
		background-color: var(--brandPageBackground);
	}

	.inner {
		max-width: 1560px;
		margin: 0 auto;
		/* The sides line up with the header's logo (left) and links (right). */
		padding: 0 36px 0 44px;
	}

	/* The kinds across the top, then search, theme, and geography on one line below them. */
	.toolbar {
		display: flex;
		flex-direction: column;
		gap: 36px;
		margin: 0 0 72px;
	}

	/* The same columns as the cards below, so the fields line up with them: the search as wide as
	   the first card, theme and geography together as wide as the second, and About at the right
	   end of the third. */
	.fields {
		position: relative;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		align-items: center;
		gap: 10px 32px;
	}

	.fields input {
		width: 100%;
		min-width: 0;
	}

	.pair {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		/* The same as between the columns, so all three boxes are evenly spaced. */
		gap: 32px;
	}

	/* The Topic and Geography boxes are set the same way, in Combobox.svelte. */
	input[type='search'] {
		box-sizing: border-box;
		font-family: OpenSans;
		font-size: 13px;
		line-height: 20px;
		/* Black, for what is typed and the placeholder alike. */
		color: var(--brandBlack);
		background-color: var(--brandWhite);
		border: solid 1px var(--brandDarkBlue);
		border-radius: 0;
		padding: 8px 13px;
		box-shadow: 0 0 15px rgba(0, 0, 0, 0.055);
	}

	input::placeholder {
		color: var(--brandBlack);
		opacity: 1;
	}

	input:focus-visible {
		outline: 2px solid var(--brandMedBlue);
		outline-offset: 3px;
	}

	/* At the right end of the fields: the arrow bobs down, and the page slides down to the About band. */
	.about-link {
		/* The last column at every width, at its right end. */
		grid-column: -2 / -1;
		justify-self: end;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 8px 17px;
		font-family: OpenSansBold;
		font-size: 15px;
		line-height: 20px;
		color: var(--brandDarkBlue);
		background-color: var(--brandWhite);
		text-decoration: none;
		border: solid 1px var(--brandDarkBlue);
		box-shadow: 0 0 15px rgba(0, 0, 0, 0.055);
		transition: background-color 0.15s, color 0.15s;
	}

	/* Like Load more and Back to top: a 2px outline on hover, no fill, and the padding gives up the
	   extra pixel so the button doesn't grow. */
	.about-link:hover {
		border-width: 2px;
		padding: 7px 16px;
	}

	/* A small solid triangle pointing down, drawn with borders (the arrow glyphs were taken out). */
	.down {
		width: 0;
		height: 0;
		border-left: 5px solid transparent;
		border-right: 5px solid transparent;
		border-top: 7px solid currentColor;
	}

	.about-link:focus-visible {
		outline: 2px solid var(--brandMedBlue);
		outline-offset: 3px;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 10px 32px;
	}

	.row .filters {
		flex: 1 1 100%;
	}

	.clear {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-family: OpenSans;
		font-size: 14px;
		line-height: 20px;
		color: var(--brandDarkBlue);
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
	}

	.cross {
		flex-shrink: 0;
		font-size: 18px;
		line-height: 1;
	}

	/* Bold on hover rather than underlined, since an underline breaks unevenly around the ×. */
	.clear:hover {
		font-family: OpenSansBold;
	}

	.empty {
		padding: 40px 0;
	}

	.empty p {
		margin: 0;
		font-family: OpenSans;
		font-size: 16px;
		line-height: 24px;
		color: var(--brandGray90);
	}

	.search-cell {
		position: relative;
		min-width: 0;
	}

	/* The row under the search box: the count, then "Clear all filters". */
	.under {
		position: absolute;
		top: 100%;
		left: 0;
		display: flex;
		align-items: center;
		gap: 20px;
		margin-top: 10px;
		white-space: nowrap;
	}

	/* The count, in small grey. */
	.count {
		margin: 0;
		font-family: OpenSans;
		font-size: 13px;
		line-height: 20px;
		color: var(--brandGray55);
		font-variant-numeric: tabular-nums;
	}


	/* The kinds at the left, each as wide as the Topic and Geography boxes: those split a third of
	   the line in two, 32px apart, so six columns 32px apart are each exactly that wide. */
	.filters {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		align-items: stretch;
		gap: 20px 32px;
		width: 100%;
	}

	/* Each kind is marked with a dot in its own colour, hollow until chosen,
	   with a line about it in small text underneath its name. */
	.filters button {
		display: grid;
		grid-template-columns: 10px minmax(0, 1fr);
		column-gap: 8px;
		align-content: start;
		align-items: center;
		box-sizing: border-box;
		/* Boxed like the search fields below. */
		padding: 10px 13px 12px;
		text-align: left;
		font-family: OpenSans;
		color: var(--brandGray65);
		background: var(--brandWhite);
		border: solid 1px var(--brandDarkBlue);
		border-radius: 0;
		cursor: pointer;
		box-shadow: 0 0 15px rgba(0, 0, 0, 0.055);
		transition: opacity 0.15s;
	}

	/* With another kind chosen: faded right back. It comes back on hover, since it can still be
	   clicked to switch to it. */
	.filters button:not(.on) {
		opacity: 0.4;
	}

	.filters button:not(.on):hover {
		opacity: 1;
	}

	@media (prefers-reduced-motion: reduce) {
		.filters button {
			transition: none;
		}
	}

	.filters .name {
		grid-area: 1 / 2;
		font-family: TradeGothicBold;
		font-size: 19px;
		line-height: 23px;
	}

	.filters .desc {
		grid-area: 2 / 2;
		margin-top: 2px;
		font-family: OpenSans;
		font-size: 13px;
		line-height: 18px;
		color: var(--brandGray55);
	}

	.filters button::before {
		content: '';
		grid-area: 1 / 1;
		width: 10px;
		height: 10px;
		box-sizing: border-box;
		border-radius: 50%;
		border: solid 2px var(--dot, var(--brandDarkBlue));
		transition: background-color 0.15s;
	}

	.filters button:hover {
		color: var(--brandDarkBlue);
		/* A heavier border on hover, with the padding a pixel less so the box doesn't change size. */
		border-width: 2px;
		padding: 9px 12px 11px;
	}

	/* A kind that is showing: all three when nothing is chosen, otherwise only the chosen one. Its
	   dot is filled and its name dark; the names are already bold, so colour alone marks it. */
	.filters button:hover::before,
	.filters button.on::before {
		background-color: var(--dot, var(--brandDarkBlue));
	}

	.filters button.on .name {
		color: var(--brandDarkBlue);
	}

	.filters button.on .desc,
	.filters button:hover .desc {
		color: var(--brandGray90);
	}

	.filters button:focus-visible,
	.clear:focus-visible,
	.tile a:focus-visible,
	.more:focus-visible {
		outline: 2px solid var(--brandMedBlue);
		outline-offset: 3px;
	}

	/* Three across. Before the masonry script runs (or without it), plain rows 32px apart. */
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 32px;
		align-items: start;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Masonry: thin rows with no gap between them, each tile spanning as many as it needs (set in
	   fit()), which leaves the same 32px gap below every card. ROW and GAP in the script match. */
	.tiles.masonry {
		grid-auto-rows: 2px;
		row-gap: 0;
	}

	.tile[hidden] {
		display: none;
	}

	/* Each card fades in and rises a little as it appears: on loading the page, on "Load more", and
	   when a filter changes. A CSS animation runs whenever a hidden card is shown, so no script is
	   needed. Staggered by its place in the batch, so a batch arrives in reading order rather than
	   all at once. */
	.tiles .tile {
		animation: rise 0.45s ease-out both;
		animation-delay: calc(var(--i, 0) * 35ms);
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.tiles .tile {
			animation: none;
		}
	}

	/* Each tile is a card in the style of the project hub pages (e.g. the Transportation Tomorrow
	   Survey one): a white box with a dark border, the image above a rule, then the title, summary,
	   and date. Pointing at it lifts it slightly onto a hard dark shadow. */
	.tile a {
		display: block;
		color: var(--brandGray90);
		text-decoration: none;
		background-color: var(--brandWhite);
		border: solid 1px var(--brandDarkBlue);
		/* The soft shadow of a chart frame in a post (0 0 15px, 11%), at half the strength. */
		box-shadow: 0 0 15px rgba(0, 0, 0, 0.055);
		transition: box-shadow 0.15s, transform 0.15s;
	}

	.tile a:hover,
	.tile a:focus-visible {
		box-shadow: 6px 6px 0 var(--brandDarkBlue);
		transform: translate(-3px, -3px);
	}

	@media (prefers-reduced-motion: reduce) {
		.tile a:hover,
		.tile a:focus-visible {
			transform: none;
		}
	}

	.tile img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 1200 / 630;
		object-fit: cover;
		border-bottom: solid 1px var(--brandDarkBlue);
	}

	/* Not `.text`, which styles.css uses for the post text column. */
	.card-text {
		position: relative;
		display: block;
		padding: 13px 16px 14px;
	}

	/* A heading, reset from the site's heading styles. */
	.title {
		display: block;
		margin: 0;
		padding: 0;
		font-family: TradeGothicBold;
		font-weight: normal;
		font-size: 21px;
		line-height: 25px;
		letter-spacing: normal;
		text-transform: none;
		color: var(--brandDarkBlue);
		border: none;
	}

	.tile a:hover .title,
	.tile a:focus-visible .title {
		text-decoration: underline;
	}

	.summary {
		display: block;
		margin-top: 6px;
		font-family: OpenSans;
		font-size: 13px;
		line-height: 19px;
		color: var(--brandGray90);
	}

	/* A footer under a very faint rule: the authors at the left, the date at the right. A long list
	   of authors wraps within its side, and the date stays on the first line. */
	.footer {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 4px 16px;
		margin-top: 10px;
		padding-top: 8px;
		border-top: solid 1px var(--brandGray05);
		font-family: OpenSans;
		font-size: 11px;
		line-height: 15px;
		color: var(--brandGray55);
	}

	.date {
		flex-shrink: 0;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	/* Load more, and beside it a way back up. */
	.more-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 20px 36px;
		margin-top: 80px;
	}

	/* Projects: a band of its own across the page, below the grid, in a pale tint of the medium
	   blue (8%), so the white cards stand out and the section reads apart from the archive. */
	.projects {
		padding: 80px 0 104px;
		background-color: color-mix(in srgb, var(--brandMedBlue) 8%, var(--brandWhite));
		/* A light blue line where the archive ends and the band begins. */
		border-top: solid 1px var(--brandLightBlue);
	}

	.projects h2 {
		margin: 0;
		padding: 0;
		font-family: TradeGothicBold;
		font-weight: normal;
		font-size: 34px;
		line-height: 38px;
		color: var(--brandDarkBlue);
		border: none;
	}

	.projects-intro {
		margin: 10px 0 36px;
		font-family: OpenSans;
		font-size: 15px;
		line-height: 24px;
		color: var(--brandBlack);
	}

	.more {
		display: block;
		padding: 8px 17px;
		font-family: OpenSansBold;
		font-size: 15px;
		line-height: 20px;
		color: var(--brandDarkBlue);
		background-color: var(--brandWhite);
		border: solid 1px var(--brandDarkBlue);
		border-radius: 0;
		box-shadow: 0 0 15px rgba(0, 0, 0, 0.055);
		cursor: pointer;
		transition: background-color 0.15s, color 0.15s;
	}

	/* Beside the About title: the way back up, the opposite of the About button: white, with dark
	   blue text. */
	.top {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 8px 17px;
		font-family: OpenSansBold;
		font-size: 15px;
		line-height: 20px;
		color: var(--brandDarkBlue);
		background-color: var(--brandWhite);
		border: solid 2px var(--brandWhite);
		border-radius: 0;
		cursor: pointer;
		transition: background-color 0.15s, color 0.15s, border-color 0.15s;
	}

	.top:hover {
		color: var(--brandWhite);
		background-color: var(--brandDarkBlue);
		border-color: var(--brandDarkBlue);
	}

	/* The same button on the white page, below the grid: a dark blue border to show its edge, and
	   the size of Load more beside it. */
	.top.on-white {
		border-width: 1px;
		padding: 8px 17px;
		border-color: var(--brandDarkBlue);
		box-shadow: 0 0 15px rgba(0, 0, 0, 0.055);
	}

	/* Load more and Back to top below the cards: a 1px outline, 2px on hover, no fill. The padding
	   gives up the extra pixel so the button doesn't grow. */
	.more:hover,
	.top.on-white:hover {
		color: var(--brandDarkBlue);
		background-color: var(--brandWhite);
		border-width: 2px;
		padding: 7px 16px;
	}

	.hidden-text {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}

	@media screen and (max-width: 1100px) {
		.banner {
			min-height: 0;
		}

		h1 {
			max-width: 12ch;
			white-space: normal;
			font-size: clamp(27px, calc(8vw - 9px), 63px);
		}

		.banner-inner {
			grid-template-columns: 1fr;
			padding-top: 40px;
		}

	}

	/* Tablets and narrow windows: the title and the dot chart side by side, not stacked. */
	@media screen and (min-width: 700px) and (max-width: 1100px) {
		.banner-inner {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 24px;
		}
	}

	/* Side by side, the title and chart are a little big for their columns: both 12% smaller. */
	@media screen and (min-width: 731px) and (max-width: 1100px) {
		/* 15px more above and below than the 40px and 44px otherwise used here. */
		.banner-inner {
			padding-top: 55px;
			padding-bottom: 59px;
		}

		h1 {
			font-size: clamp(24px, calc(7.04vw - 8px), 55px);
			/* The space above the yellow line, 12% less too (from 20px). */
			padding-bottom: 18px;
		}

		/* And the space below the line (from 22px) and between the subtitle's lines (from 33.9px). */
		.lede {
			margin-top: 19px;
			line-height: 30px;
		}

		.banner-inner > :global(.atlas-wrap) {
			width: 88%;
			justify-self: end;
		}
	}

	/* Two across: every other tile dropped. */
	/* ---- The about band. ---- */
	.about-band {
		/* Runs into the footer (the negative margin cancels the footer's own top margin). */
		margin-bottom: -96px;
		padding: 96px 0 160px;
		background-color: var(--brandDarkBlue);
		color: var(--brandWhite);
		/* Top and bottom (where it meets the Projects band and the footer), the same line as between
		   its own sections. */
		border-top: solid 1px var(--ruleOnBlue);
		border-bottom: solid 1px var(--ruleOnBlue);
	}

	.band-inner {
		max-width: 1560px;
		margin: 0 auto;
		padding: 0 36px 0 44px;
	}

	/* The band's main heading, white, with a faint 1px rule the full width of the band under it. */
	.about-band h2 {
		margin: 0;
		padding: 10px 0 70px;
		font-size: 39px;
		line-height: 1.02;
		letter-spacing: -0.01em;
		font-family: TradeGothicBold;
		font-weight: normal;
		color: var(--brandWhite);
		border: none;
		border-bottom: 1px solid var(--ruleOnBlue);
	}

	.band-title {
		margin: 0 0 36px;
		font-family: TradeGothicBold;
		font-weight: normal;
		font-size: clamp(24px, calc(2.4vw - 2px), 34px);
		line-height: 1.1;
		color: var(--brandYellow);
	}

	.band-block {
		margin-top: 80px;
		padding-top: 36px;
		border-top: solid 1px var(--ruleOnBlue);
	}

	/* The first block opens the band, so no rule or gap above it. */
	.band-inner > .band-block:first-of-type {
		margin-top: 0;
		padding-top: 36px;
		border-top: none;
	}

	/* The last Back to top, at the right like the one beside the About heading. */
	.band-foot {
		display: flex;
		justify-content: flex-end;
		margin-top: 64px;
	}

	.band-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 48px;
	}

	.band-item {
		display: flex;
		flex-direction: column;
	}

	.band-item h4 {
		margin: 0 0 12px;
		font-family: SourceSerifBoldItalic;
		font-weight: normal;
		font-size: 23px;
		line-height: 29px;
		color: var(--brandWhite);
	}

	.about-band p {
		max-width: 52ch;
		margin: 0 0 18px;
		padding: 0;
		font-family: SourceSerif;
		font-size: 17px;
		line-height: 27px;
		color: var(--brandWhite);
	}

	.band-item p {
		flex: 1;
	}

	.about-band a {
		color: var(--brandWhite);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.about-band a:hover {
		text-decoration-thickness: 2px;
	}

	.about-band .arrow {
		align-self: flex-start;
		font-family: OpenSansBold;
		font-size: 15px;
		line-height: 22px;
	}

	/* Back to top in the dark band: the flip of the white button elsewhere. Dark blue with a white
	   outline, and white on hover. */
	.about-band .top {
		color: var(--brandWhite);
		background-color: var(--brandDarkBlue);
		border-color: var(--brandWhite);
	}

	.about-band .top:hover {
		color: var(--brandDarkBlue);
		background-color: var(--brandWhite);
		border-color: var(--brandWhite);
	}

	.about-band a:focus-visible,
	.top:focus-visible {
		outline: 3px solid var(--brandWhite);
		outline-offset: 3px;
	}

	/* Landing here from a "Get in touch" link leaves some room above. */
	#contact {
		scroll-margin-top: 24px;
	}

	@media screen and (max-width: 1000px) {
		.band-grid {
			grid-template-columns: 1fr;
		}
	}

	@media screen and (max-width: 1100px) {
		.tiles {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		/* Two columns like the cards; About drops to a row of its own, at the right. */
		.fields {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		/* The fields are two columns here, so four columns match the Topic and Geography boxes. */
		.filters {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	/* Two-column widths: About moves up out of its own row, to the right of the kind boxes,
	   above Geography and level with the tops of those boxes. */
	@media screen and (min-width: 641px) and (max-width: 1100px) {
		.toolbar {
			position: relative;
		}

		.fields {
			position: static;
		}

		.about-link {
			position: absolute;
			top: 0;
			right: 0;
		}
	}

	/* A little more room at the sides on laptops. */
	@media screen and (min-width: 1101px) and (max-width: 1450px) {
		.banner-inner,
		.inner,
		.band-inner {
			padding-right: 56px;
			padding-left: 64px;
		}
	}

	/* The header's sides are closer in here, so these are too. */
	@media screen and (max-width: 730px) {
		.banner-inner {
			padding-right: 15px;
			padding-left: 20px;
		}

		.inner,
		.band-inner {
			padding-right: 15px;
			padding-left: 20px;
		}
	}

	@media screen and (max-width: 640px) {
		/* Larger on phones: about 39px on a typical 375px-wide phone, up to 49px, with the lines
		   2px further apart than the desktop's tight 0.98. */
		h1 {
			font-size: clamp(37px, calc(10vw + 1px), 49px);
			line-height: calc(0.98em + 2px);
		}

		.lede {
			font-size: 17.5px;
			line-height: 27px;
		}

		/* The About band's type about 15% smaller on phones, line heights scaled with it. */
		.band-title {
			font-size: 28px;
		}

		.band-item h4 {
			font-size: 20px;
			line-height: 25px;
		}

		.about-band p {
			font-size: 16px;
			line-height: 26px;
		}

		.about-band .arrow,
		.top {
			font-size: 13px;
			line-height: 19px;
		}

		.banner-inner {
			padding: 44px 15px 56px 20px;
		}

		.work {
			padding-top: 48px;
		}

		/* 20px between all the boxes and buttons, across and down. */
		.toolbar {
			gap: 20px;
		}

		/* Search and the Topic and Geography boxes take the full width; under them, the count at the left
		   and About at the right, on one row. */
		.fields {
			grid-template-columns: minmax(0, 1fr) auto;
			gap: 20px;
		}

		.pair {
			gap: 20px;
		}

		/* The search cell steps out of the way so its parts line up with the other rows. */
		.search-cell {
			display: contents;
		}

		.search-cell input,
		.pair {
			grid-column: 1 / -1;
		}

		.search-cell input {
			order: 1;
		}

		.pair {
			order: 2;
		}

		.under {
			order: 3;
			grid-column: 1;
			position: static;
			margin-top: 0;
		}

		.about-link {
			order: 4;
			grid-column: 2;
			justify-self: end;
			/* About 30% smaller than on larger screens. */
			padding: 6px 12px;
			gap: 6px;
			font-size: 11px;
			line-height: 15px;
		}

		.about-link:hover {
			padding: 5px 11px;
		}

		.down {
			border-left-width: 3.5px;
			border-right-width: 3.5px;
			border-top-width: 5px;
		}

		.filters {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 20px;
		}

		/* One across. */
		.tiles {
			grid-template-columns: 1fr;
		}
	}
</style>
