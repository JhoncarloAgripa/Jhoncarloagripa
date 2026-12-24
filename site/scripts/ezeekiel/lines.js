// What Ezeekiel says by himself, word for word as he says it. His lines are in the `ezeekiel` part of
// content/portfolio.json. The page says them, ezeekiel/recordings records them with his voice, and the tests check that
// each one has its recording.

/** What he says at a step of a stop on his tour. At the last step he also asks the visitor something. */
export function stepLine({ steps, ask }, index) {
  return index === steps.length - 1 && ask ? `${steps[index].say} ${ask}` : steps[index].say;
}

/** Everything he says by himself: his greeting, the tour, and how he opens the conversation. */
export function ownLines({ greeting, declined, opening, tour }) {
  const stops = Object.values(tour.stops);
  return [
    greeting,
    declined,
    opening,
    tour.start,
    ...tour.interests.map(({ reply }) => reply),
    ...stops.flatMap((stop) => stop.steps.map((_, index) => stepLine(stop, index))),
    ...stops.map(({ chat }) => chat),
    tour.end,
  ];
}
