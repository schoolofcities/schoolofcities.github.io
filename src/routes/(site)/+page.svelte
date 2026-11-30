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
			text: "We make the maps, charts, and data stories behind the School of Cities' and affiliates' research and knowledge mobilization."
		},
		{
			name: 'For partners',
			text: 'Beyond our core work, we occasionally collaborate with researchers, centres, and units across the University of Toronto, as well as with outside organizations, helping create maps, charts, data stories, and interactive tools.'
		}
	];

	// The current team, lead first. A link goes to a person's School of Cities profile, if they have one.
	const people = [
		{ name: 'Jeff Allen, PhD', role: 'Lead and Senior Research Associate', href: 'https://schoolofcities.utoronto.ca/people/jeff-allen/' },
		{ name: 'Scott McCallum', role: 'Research Assistant' },
		{ name: 'Polina Gorn', role: 'Research Assistant' },
		{ name: 'Mieko Yao', role: 'Research Assistant' },
		{ name: 'Kaiwen Yang', role: 'Research Assistant' }
	];

	// Past staff and research assistants, as one line under the current team. From Jeff's list, by
	// surname, with the people still on the team left out.
	const pastPeople = [
		'Muhammad Khalis Bin Samion',
		'Irene Chang',
		'Remus Herteg',
		'Aniket Kali',
		'Cameron Kerr',
		'Mirola Kirollos',
		'Teresa Lau',
		'Chun Fu (Michael) Liu',
		'Emily Sakaguchi',
		'Qi-Sheng Shen',
		'Yunhong (Doris) Tian',
		'Xinyue (Mia) Wang',
		'Ana-Maria Zamrii'
	];

	// How we work: how the work is made. The AI card is Jeff's wording; the Reproducible card is
	// still a placeholder from his notes, to be rewritten.
	const practices = [
		{
			name: 'Open source',
			text: 'Almost everything we make uses open-source tools, is hosted on GitHub, and is reproducible. See each project\'s page or repository for its code, data, and methods.',
			href: 'https://github.com/schoolofcities',
			linkText: 'School of Cities on GitHub'
		},
		{
			name: 'AI',
			text: 'We sometimes use AI to assist for specific tasks (code, web development, prototyping charts and maps), never to produce a whole piece. A person checks everything at each stage. Authors and contributors are noted on each project.'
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
			text: "We offer bespoke workshops and training, from short sessions of about two hours to intensive multi-day workshops. We start from your group's current level expertise and build practical skills in mapping, data visualization, and storytelling.",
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
	const GAP = 28;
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
			<!-- The kind's dot, sitting on the rule under the image. Only drawn; the kind is read out in
			     the title instead. -->
			<span class="kind-dot" aria-hidden="true"></span>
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
	<BannerMap />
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
					About <span class="bounce-down" aria-hidden="true"></span>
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
				<span class="bounce" aria-hidden="true"></span> Back to top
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
	</div>
</section>

<!-- At the bottom, before the footer: who we are and what we do, in the About page's words, on a
     medium blue band. -->
<section class="about-band" id="about" aria-labelledby="about-heading">
	<div class="band-inner">
		<div class="band-intro">
			<div class="band-head">
				<h2 id="about-heading">About</h2>

				<button type="button" class="top" onclick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
					<span class="bounce" aria-hidden="true"></span> Back to top
				</button>
			</div>
			<p>
				The Maps and Data Visualization team is part of the
				<a href="https://schoolofcities.utoronto.ca/" target="_blank" rel="noopener noreferrer">School of Cities</a>
				at the University of Toronto.
			</p>
		</div>

		<div class="band-block">
			<h3 class="band-title">People</h3>
			<!-- The lead on a line of their own, then the research assistants four across. -->
			{#each [people.slice(0, 1), people.slice(1)] as group, g}
				<div class="band-grid" class:four={g === 1} class:team={g === 1}>
					{#each group as person (person.name)}
						<div class="band-item">
							<h4>{person.name}</h4>
							<p>{person.role}</p>
							{#if person.href}
								<a class="arrow" href={person.href} target="_blank" rel="noopener noreferrer">
									Profile <span aria-hidden="true">↗</span>
								</a>
							{/if}
						</div>
					{/each}
				</div>
			{/each}
			<!-- Set like a card, a heading then the names, in the first of the band's three columns. -->
			<div class="band-grid past-people">
				<div class="band-item">
					<h4>Alumni</h4>
					<!-- Each name kept whole, so a line never breaks inside one (at "Qi-Sheng", say), only
					     between them; joined "A, B, and C" as formatAuthorList does. -->
					<p>
						<!-- The separators are expressions, not text, so Svelte keeps their spaces (it trims
						     spaces at the edges of a block), and the line can break after each comma. -->
						{#each pastPeople as name, i (name)}<span class="name">{name}</span>{#if i < pastPeople.length - 2}{', '}{:else if i === pastPeople.length - 2}{', and '}{/if}{/each}
					</p>
				</div>
			</div>
		</div>

		<div class="band-block">
			<h3 class="band-title">What we do</h3>
			<div class="band-grid">
				{#each services as item (item.name)}
					<div class="band-item">
						<h4>{item.name}</h4>
						<p>{item.text}</p>
					</div>
				{/each}
				<div class="band-item">
					<h4>How we work</h4>
					<p>
						Quick questions, short conversations, and pointers to resources we already have are free, so just ask, even if
						you have no budget. For larger projects, we typically need funding to help pay for a research assistant's salary.
					</p>
					<a class="arrow" href="#contact">Get in touch <span aria-hidden="true">↓</span></a>
				</div>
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
								{item.linkText} <span aria-hidden="true">↗</span>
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
						>
							{item.external ? 'Visit' : 'Get in touch'} <span aria-hidden="true">{item.external ? '↗' : '↓'}</span>
						</a>
					</div>
				{/each}
			</div>
		</div>

		<div class="band-block" id="contact">
			<h3 class="band-title">Contact</h3>
			<p>
				Questions about a project, a dataset, or training? Send an email to:
				<a href="mailto:jeff.allen@utoronto.ca">jeff.allen@utoronto.ca</a>
			</p>
		</div>

		<!-- A second way back up, at the very end of the band, for whoever has read to the bottom. -->
		<div class="band-foot">
			<button type="button" class="top" onclick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
				<span class="bounce" aria-hidden="true"></span> Back to top
			</button>
		</div>
	</div>
</section>
</Password>

<style>
	.banner {
		position: relative;
		overflow: hidden;
		/* Two thirds of the window's height on a desktop, with the content centred in
		   it; never less than the content needs. */
		display: flex;
		align-items: center;
		min-height: 67vh;
		z-index: 1;
		box-sizing: border-box;
		/* The same line as the About band's edges and inner dividers, top and bottom. */
		border-top: 1px solid var(--ruleOnBlue);
		border-bottom: 1px solid var(--ruleOnBlue);
		/* TRIAL: medium blue in place of --brandDarkBlue. */
		background-color: var(--brandMedBlue);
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
		padding: 69px 36px 85px 44px;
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
		/* The yellow line a post's title band has, between the title and the line under it. */
		padding-bottom: 20px;
		border-bottom: 2px solid var(--brandYellow);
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
		background-color: var(--brandWhite);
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
		gap: 10px 28px;
	}

	.fields input {
		width: 100%;
		min-width: 0;
	}

	.pair {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		/* The same as between the columns, so all three boxes are evenly spaced. */
		gap: 28px;
	}

	/* The Topic and Geography boxes are set the same way, in Combobox.svelte. */
	input[type='search'] {
		box-sizing: border-box;
		font-family: OpenSans;
		font-size: 15px;
		line-height: 20px;
		/* Dark blue at 80% opacity, for what is typed and the placeholder alike. */
		color: color-mix(in srgb, var(--brandDarkBlue) 80%, transparent);
		background-color: var(--brandWhite);
		border: solid 2px var(--brandDarkBlue);
		border-radius: 0;
		padding: 8px 13px;
	}

	input::placeholder {
		color: color-mix(in srgb, var(--brandDarkBlue) 80%, transparent);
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
		color: var(--brandWhite);
		background-color: var(--brandDarkBlue);
		text-decoration: none;
		border: solid 2px var(--brandDarkBlue);
		transition: background-color 0.15s, color 0.15s;
	}

	/* The reverse on hover, the opposite of Load more: white, with dark blue text and arrow. */
	.about-link:hover {
		color: var(--brandDarkBlue);
		background-color: var(--brandWhite);
	}

	.about-link:focus-visible {
		outline: 2px solid var(--brandMedBlue);
		outline-offset: 3px;
	}

	/* A solid triangle pointing down. */
	.bounce-down {
		display: inline-block;
		width: 0;
		height: 0;
		border-top: 8px solid currentColor;
		border-right: 6px solid transparent;
		border-left: 6px solid transparent;
		animation: bounce-down 1.6s ease-in-out infinite;
	}

	@keyframes bounce-down {
		0%,
		100% {
			transform: translateY(-2px);
		}
		50% {
			transform: translateY(3px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.bounce-down {
			animation: none;
		}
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
	   the line in two, 28px apart, so six columns 28px apart are each exactly that wide. */
	.filters {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		align-items: stretch;
		gap: 20px 28px;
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
		border: solid 2px var(--brandDarkBlue);
		border-radius: 0;
		cursor: pointer;
		/* A flat, hard shadow, so each sits raised like a key; it presses down into it on hover and
		   stays down when chosen. */
		box-shadow: 3px 3px 0 var(--brandDarkBlue);
		transition: box-shadow 0.1s, transform 0.1s, opacity 0.15s;
	}

	.filters button:hover,
	.filters button[aria-pressed='true'] {
		box-shadow: 1px 1px 0 var(--brandDarkBlue);
		transform: translate(2px, 2px);
	}

	/* With another kind chosen: faded right back and flat, no shadow. It comes back on hover, since
	   it can still be clicked to switch to it. */
	.filters button:not(.on) {
		opacity: 0.4;
		box-shadow: none;
		transform: none;
	}

	.filters button:not(.on):hover {
		opacity: 1;
		box-shadow: 3px 3px 0 var(--brandDarkBlue);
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
		font-size: 14px;
		line-height: 19px;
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

	/* Three across. Before the masonry script runs (or without it), plain rows 28px apart. */
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 28px;
		align-items: start;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* Masonry: thin rows with no gap between them, each tile spanning as many as it needs (set in
	   fit()), which leaves the same 28px gap below every card. ROW and GAP in the script match. */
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
		border: solid 2px var(--brandDarkBlue);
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
		border-bottom: solid 2px var(--brandDarkBlue);
	}

	/* Not `.text`, which styles.css uses for the post text column. */
	.card-text {
		position: relative;
		display: block;
		padding: 13px 16px 14px;
	}

	/* A filled dot in the kind's colour inside a 1px white ring and a 2px dark blue one, centred on
	   the 2px rule under the image (the top edge of this block is the rule's bottom edge, hence the
	   1px), lined up with the text at the left. The white ring is an inset shadow, drawn inside the
	   border over the fill. */
	.kind-dot {
		position: absolute;
		top: -1px;
		left: 16px;
		width: 18px;
		height: 18px;
		box-sizing: border-box;
		border-radius: 50%;
		background-color: var(--kind);
		border: solid 2px var(--brandDarkBlue);
		box-shadow: inset 0 0 0 1px var(--brandWhite);
		transform: translateY(-50%);
	}

	/* A heading, reset from the site's heading styles. */
	.title {
		display: block;
		margin: 0;
		padding: 0;
		font-family: TradeGothicBold;
		font-weight: normal;
		font-size: 22px;
		line-height: 26px;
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
		font-size: 14px;
		line-height: 20px;
		color: var(--brandGray90);
	}

	/* A footer under a faint rule: the authors at the left, the date at the right. A long list of
	   authors wraps within its side, and the date stays on the first line. */
	.footer {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 4px 16px;
		margin-top: 10px;
		padding-top: 8px;
		/* #ececec, halfway between the brand's two lightest greys. */
		border-top: solid 1px color-mix(in srgb, var(--brandGray05) 50%, var(--brandGray10));
		font-family: OpenSans;
		font-size: 12px;
		line-height: 16px;
		color: var(--brandGray55);
	}

	.date {
		flex-shrink: 0;
		text-align: right;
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
		font-size: 16px;
		line-height: 24px;
		color: var(--brandGray70);
	}

	.more {
		display: block;
		padding: 13px 39px;
		font-family: OpenSansBold;
		font-size: 15px;
		line-height: 22px;
		color: var(--brandDarkBlue);
		background-color: var(--brandWhite);
		border: solid 2px var(--brandDarkBlue);
		border-radius: 0;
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
		padding: 13px 39px;
		font-size: 15px;
		line-height: 22px;
		border-color: var(--brandDarkBlue);
	}

	/* The arrow is a solid triangle pointing up, and bobs gently to say "up". */
	.bounce {
		display: inline-block;
		width: 0;
		height: 0;
		border-bottom: 8px solid currentColor;
		border-right: 6px solid transparent;
		border-left: 6px solid transparent;
		animation: bounce 1.6s ease-in-out infinite;
	}

	@keyframes bounce {
		0%,
		100% {
			transform: translateY(2px);
		}
		50% {
			transform: translateY(-4px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.bounce {
			animation: none;
		}
	}

	.more:hover {
		color: var(--brandWhite);
		background-color: var(--brandDarkBlue);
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

	/* Two across: every other tile dropped. */
	/* ---- The about band. ---- */
	.about-band {
		/* Runs into the footer (the negative margin cancels the footer's own top margin). */
		margin-bottom: -96px;
		padding: 96px 0 160px;
		background-color: var(--brandMedBlue);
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

	.band-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 24px;
		margin-bottom: 28px;
	}

	.about-band h2 {
		margin: 0;
		padding: 0;
		font-size: clamp(34px, calc(3.2vw + 4px), 50px);
		line-height: 1.02;
		letter-spacing: -0.01em;
		font-family: TradeGothicBold;
		font-weight: normal;
		color: var(--brandYellow);
		border: none;
	}

	.band-title {
		margin: 0 0 36px;
		font-family: TradeGothicBold;
		font-weight: normal;
		font-size: clamp(30px, calc(2.8vw), 42px);
		line-height: 1.1;
		color: var(--brandYellow);
	}

	.band-block {
		margin-top: 80px;
		padding-top: 36px;
		border-top: solid 1px var(--ruleOnBlue);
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
		font-size: 19px;
		line-height: 30px;
		color: var(--brandWhite);
	}

	.band-item p {
		flex: 1;
	}

	/* The research assistants, four across, below the lead. */
	.band-grid.four {
		grid-template-columns: repeat(4, minmax(0, 1fr));
	}

	.band-grid.team {
		margin-top: 48px;
	}

	/* Past staff and research assistants, set well apart from the current team, one column wide. */
	.past-people {
		margin-top: 72px;
	}

	.past-people .name {
		white-space: nowrap;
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

		/* The research assistants two across, rather than one long column. */
		.band-grid.four {
			grid-template-columns: repeat(2, minmax(0, 1fr));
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
		.about-band h2 {
			font-size: 29px;
		}

		.band-title {
			font-size: 26px;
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

		.fields {
			grid-template-columns: 1fr;
		}

		.about-link {
			justify-self: start;
		}

		.filters {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		/* One across. */
		.tiles {
			grid-template-columns: 1fr;
		}
	}
</style>
