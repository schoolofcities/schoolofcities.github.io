import { resolveDownloads } from '$lib/posts/downloads.js';

const dataUrls = import.meta.glob('./data/*', { eager: true, query: '?url', import: 'default' });
const pngUrls = import.meta.glob('./published/*/*.png', {
	eager: true,
	query: '?url',
	import: 'default'
});
const embedMeta = import.meta.glob('./published/*/embed.json', {
	eager: true,
	import: 'default'
});

const askingSource =
	'Statistics Canada, Table 46-10-0092-01 (quarterly asking rents, two-bedroom apartments, census metropolitan areas) and Table 18-10-0004-01 (monthly consumer price index).';

const charts = {
	'net-change-map': {
		title: 'After inflation, asking rents in 2026 are above 2019 levels in every metro area except Toronto',
		subtitle: 'Net change in 2-bedroom apartment asking rent in Canadian metro areas, Q1 2019 to Q1 2026',
		source: askingSource,
		alt: 'Map of 40 Canadian metro areas with an arrow for each, showing the net change in two-bedroom asking rent from the first quarter of 2019 to the first quarter of 2026, after inflation. Every arrow but one points up, and the largest increases are in Quebec and Atlantic Canada, led by Drummondville (+63%). Toronto’s is the only arrow pointing down, a decline of 15%.',
		description: [
			'The graphic is a map of Canada with one arrow for each of 40 metro areas, showing the net change in two-bedroom asking rent from the first quarter of 2019 to the first quarter of 2026. Increases fall into four classes: 0% to 10%, 10% to 25%, 25% to 50%, and 50% or more. Each larger class has a longer, thicker arrow, stepping in colour from orange through red and pink to purple. A decline is a blue arrow pointing down.',
			'After inflation, in first-quarter 2026 dollars, 3 metro areas are in the smallest class, 21 in the second, 13 in the third, and 2 in the largest. Toronto is the only decline, at −15.3%. The largest increases are in Drummondville (+63.4%), Sherbrooke (+51.0%), Halifax (+45.5%), St. John’s (+45.0%), and Moncton (+39.0%). The smallest are in Vancouver (+0.8%), Edmonton (+1.1%), and Winnipeg (+9.3%). Before inflation, every metro area has an increase, from +3.9% in Toronto to +105.0% in Drummondville, and 37 of the 40 are in the two largest classes.',
			'Insets enlarge southern British Columbia and the Windsor–Quebec City corridor (on phones, southern British Columbia, southern Ontario, and southern Quebec); the arrows they cover are drawn faintly on the national map. A legend above the map shows the classes. A toggle switches between the after-inflation and before-inflation views, and hovering over or tapping an arrow shows that metro area’s change and its starting and latest monthly rent, before and after inflation, with its peak.'
		],
		data: 'net-change-by-city.csv',
		widths: [360, 720, 1080],
		graphicVerb: 'created',
		authors: ['Aniket Kali', 'Jeff Allen'],
		note: 'Longer, darker arrows mean a larger increase; blue marks a decline. After inflation, each city’s Q1 2019 rent is restated in first-quarter 2026 dollars using its province’s monthly consumer price index.'
	},
	'city-rent-trajectories': {
		title: 'Most metro areas saw a steep climb in asking rents followed by a modest drop – but with several exceptions',
		subtitle: 'Net change in 2-bedroom apartment asking rent in Canadian metro areas, Q1 2019 to Q1 2026',
		source: askingSource,
		alt: 'Grid of 40 small line charts, one per metro area, of the net change in two-bedroom asking rent since the first quarter of 2019, after inflation, each over a grey line for Canada. Most lines climb steeply to a peak between 2023 and 2025 and then fall back part of the way, as Canada’s does. Toronto never rises above its 2019 level and ends 15% below it.',
		description: [
			'The graphic is a grid of 40 small line charts, one for each metro area, all on the same scale. Each shows the net change in two-bedroom asking rent from that metro area’s first-quarter 2019 level, quarter by quarter to the first quarter of 2026, over Canada’s line in grey. Each line changes colour with its height, in the map’s classes: blue below 0%, then orange, red, pink, and purple as the increase passes 10%, 25%, and 50%. Dots mark the start and end of each line, with the final change printed at the end, and a dot and label mark each line’s peak (not on phones).',
			'After inflation, Canada’s line rises to a peak of +25.6% in the fourth quarter of 2023, then falls to +14.5%. Vancouver peaks at +22.5% and ends at +0.8%. Calgary peaks at +34.3% and ends at +13.5%. Montreal peaks at +43.5% and ends at +34.0%. St. John’s has the highest peak, +65.2%. Toronto never rises above its 2019 level and ends at −15.3%. Of the 40 metro areas, 39 end below their peak; Saskatoon ends at its highest level.',
			'The panels start in geographic order, from British Columbia to the Atlantic provinces and from west to east within each. Buttons re-sort them alphabetically, by their change from 2019 to 2026, or by their highest peak. A toggle switches between after-inflation and before-inflation rents, and hovering over or tapping a panel shows its chart at twice the size, with Canada’s line behind it and its peak marked.'
		],
		data: 'net-change-by-quarter.csv',
		widths: [360, 720, 1080],
		graphicVerb: 'created',
		authors: ['Aniket Kali', 'Jeff Allen'],
		note: 'Each line shows a city’s net change from its own Q1 2019 level, in first-quarter 2026 dollars after inflation unless switched to before inflation.'
	},
	'asking-vs-paid': {
		title: 'Despite a decline in asking rents since late 2023, the rents primary-market tenants actually pay are largely still rising',
		subtitle: 'Change in asking rents and rents paid in Canadian metro areas since late 2023',
		source:
			'Statistics Canada, Table 46-10-0092-01 (two-bedroom asking rents, Q4 2023 to Q1 2026; Canada is all census metropolitan areas); Canada Mortgage and Housing Corporation (CMHC), Rental Market Survey (average rent in occupied purpose-built apartments, October 2023 to October 2025; Canada is the average of 40 metros weighted by rental units); Statistics Canada, Table 18-10-0004-01 (monthly consumer price index).',
		alt: 'Dumbbell chart of the change since late 2023 in asking rents and in the rents people pay, after inflation, for all Canadian metro areas and 12 cities. Across Canada, asking rents are down 9%, while rents paid are up 8%. In all 12 cities, rents paid have risen more than asking rents, with the widest gaps in Quebec City, Calgary, Montreal, and Vancouver.',
		description: [
			'The graphic is a dumbbell chart. Each row is a place, with a yellow dot for the change in its asking rent and a blue dot for the change in the average rent people pay in purpose-built rental apartments, joined by a dashed line, with each change printed beside its dot. All Canadian metros is the top row, set off by a line, followed by 12 cities. The horizontal axis is the percentage change since late 2023, when asking rents peaked nationally: from the fourth quarter of 2023 to the first quarter of 2026 for asking rents, and from October 2023 to October 2025 for rents paid.',
			'After inflation, asking rents across all Canadian metros are down 8.8%, and rents paid are up 8.4%. Rents paid have risen more than asking rents in all 12 cities; asking rents are down in 10 of them, and rents paid are up in 11. Sorted by the difference, the cities are Quebec City (asking −7%, paid +17%), Calgary (−16%, +7%), Montreal (−6%, +15%), Vancouver (−16%, +3%), Kitchener–Cambridge–Waterloo (−12%, +6%), St. John’s (−5%, +10%), Halifax (−5%, +10%), Edmonton (−3%, +10%), Toronto (−13%, +1%), Ottawa (0%, +8%), Hamilton (−7%, 0%), and Winnipeg (+5%, +7%). Before inflation, asking rents across all Canadian metros are down 4.5%, and rents paid are up 13.0%.',
			'Buttons sort the cities, largest first, by the change in asking rents, the change in rents paid, or the difference between the two (the default). A toggle switches between after-inflation and before-inflation changes. The legend gives the period each measure covers.'
		],
		data: 'asking-vs-paid-change.csv',
		widths: [360, 720],
		graphicVerb: 'created',
		authors: ['Aniket Kali', 'Jeff Allen'],
		note: 'The two sources cover different units, so only changes are compared rather than dollar levels. A change in the CMHC average can also reflect new buildings entering the survey. Ottawa is the Ontario part of the Ottawa–Gatineau metro area.'
	},
	'headline-context': {
		title: 'Few headlines about rent, whether falling or rising, gave readers context about broader rent trends',
		subtitle: 'Share of Canadian news headlines about rents falling or rising, 2019 to 2026, that place the change within broader rental trends',
		source:
			'Headlines containing “rent” or “rents” from 41 Canadian news outlets, mostly CTV News, Toronto Star, Global News, The Globe and Mail, and CBC (not every outlet in the country), January 2019 to March 2026, collected through Media Cloud and coded by two independent passes of a language model.',
		alt: 'Two bars of small squares, one square per news headline, for headlines about falling and rising rents. Few in either group place the change within broader rental trends: 22 of 145 about falling rents (15%), and 38 of 360 about rising rents (11%). Hovering over or selecting a square shows the headline, its outlet and date, and a link to the article.',
		description: [
			'The graphic has two bars of small squares, one for the 145 headlines about rents falling and one for the 360 headlines about rents rising. Every headline is one square, in six rows (12 on phones). Each bar starts with the headlines that give some context, in green, followed after a small gap by those that give little, in grey. Both bars use the same square size and spacing, so their lengths compare directly. Under each bar, the share with some context is printed in green.',
			'A headline gives some context if it says the change is small or slowing, that rents are still high or above an earlier level (or falling from a peak), that the trend differs elsewhere or for some people, that affordability tells a different story, or that the trend may not last. Of 145 headlines about falling rents, 22 (15.2%) give some context. Of 360 headlines about rising rents, 38 (10.6%) do.',
			'Hovering over, tapping, or moving along a bar with the left and right arrow keys opens a card with the headline, the outlet, the date, the kind of context given, and a link to the article. All 505 headlines are in the downloadable data.'
		],
		data: 'headlines-classified.csv',
		widths: [360, 720],
		graphicVerb: 'created',
		authors: ['Aniket Kali', 'Jeff Allen'],
		note: 'A figure alone, a record high, or a streak does not count as context, and only the headline is read, so an article may say more. Comparisons with an earlier level are coded as “still above” it, since after inflation rents are higher than in 2019 nearly everywhere; Toronto is the one city where they are lower.'
	}
};

export default resolveDownloads(charts, { dataUrls, pngUrls, embedMeta });
