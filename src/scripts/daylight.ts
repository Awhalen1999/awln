// Daytime in St. John's, in hours: the light theme's half of the day when the theme is on Auto. Fixed hours rather
// than the real sunrise and sunset, which drift by about three hours over the year. Page.astro and theme.ts both
// read it, so the theme and the toggle's sun always agree.
export const DAY = { from: 7, to: 19 };
