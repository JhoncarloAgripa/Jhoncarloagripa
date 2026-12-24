// Stands the courses in a ring the visitor turns: swipe, drag, the arrows, the arrow keys or a sideways swipe on a
// trackpad brings the next badge to the front. Without this file the courses are a row that scrolls sideways
// (styles/page.css), and on paper they stay in their groups by provider (styles/print.css).

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

/** A position on a ring of n places, counted the short way round from the front: from -n/2 up to n/2. */
export const wrap = (p, n) => p - n * Math.floor((p + n / 2) / n); // whole turns only, so a near position comes back exact

/** How far from the centre the badges stand: just enough that neighbours don't touch, and a little more. */
export const ringRadius = (width, n) => width / 2 / Math.tan(Math.PI / n) + width * 0.14;

/** How wide the badge in front is, for a ring this wide: half of a phone, never smaller than a badge in the list was. */
export const badgeWidth = (stage) => (stage < 600 ? stage * 0.5 : clamp(stage * 0.19, 144, 240));

/** The badge a released drag comes to rest on: a flick (badges per millisecond) carries on, at most three badges. */
export const settle = (pos, velocity) => Math.round(pos + clamp(velocity * 240, -3, 3));
