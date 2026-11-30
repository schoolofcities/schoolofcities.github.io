// Colours for the falling-rents graphics (the charts here and their helper components in components/): brand colours from styles.css, as CSS values (so in SVG they are set as styles,
// e.g. style:fill, since a fill attribute can't take var()). Originally the renters project's palette, moved to the nearest
// brand colours.
// The map's four arrow size classes step through an orange, red, crimson and plum spectrum; each
// small-multiple line takes the colour of its city's arrow, and a decline is always blue.
// The asking-vs-paid chart's two dots: brand yellow and medium blue, each edged in black.
export const FALLING_RENT_CLASS_COLORS = ['var(--brandOrange)', 'var(--brandRed)', 'var(--brandPink)', 'var(--brandPurple)'];
// The arrows' size classes, % net change: one scale for both the after- and before-inflation views, so switching between
// them changes the arrows, not the legend (before inflation, the increases are larger and the arrows longer). Used by the map,
// the small multiples' line colours, and the pop-ups' bars.
export const CLASS_BREAKS = [10, 25, 50];
export const FALLING_RENT_DECLINE_COLOR = 'var(--brandMedBlue)';
export const ASKING_RENT_COLOR = 'var(--brandYellow)';
export const PAID_RENT_COLOR = 'var(--brandMedBlue)';
