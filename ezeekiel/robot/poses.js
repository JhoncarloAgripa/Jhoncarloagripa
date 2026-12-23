// How Ezeekiel holds himself for every feeling. The numbers are turns in radians, on top of the way he hovers.

/*
 * nod: head down. turn: head to his left. tilt: head to his right shoulder. chest: leans forward. ears: up. earTilt: only
 * one of them. wings: open. tail: swings to his left. height: how high he hovers. flame: how strong his engines burn.
 * Arms, seen from his own side: out: raised to the side. front: raised forward. inward: turned to the middle.
 * bend: the elbow, forward. fold: the elbow, to the middle.
 */
const ARM = { out: 0, front: 0, inward: 0, bend: 0, fold: 0 };
const REST = { nod: 0, turn: 0, tilt: 0, chest: 0, ears: 0, earTilt: 0, wings: 0, tail: 0, height: 0, flame: 0 };

const POSES = {
  idle: () => ({}),
  happy: (t) => ({ nod: -0.06, tilt: 0.1 * Math.sin(t * 3.2), ears: 0.16, wings: 0.1 + 0.05 * Math.sin(t * 6.4), tail: 0.16 * Math.sin(t * 6.4), height: 0.02 * Math.sin(t * 6.4), flame: 0.2, both: { out: 0.32, bend: 0.35 } }),
  curious: (t) => ({ nod: 0.02, tilt: -0.3 + 0.03 * Math.sin(t * 2), chest: 0.14, ears: 0.1, earTilt: 0.3, wings: 0.05, tail: 0.1 * Math.sin(t * 3), left: { front: 0.25, bend: 0.75 }, right: { front: 0.25, bend: 0.75 } }),
  thinking: (t) => ({ nod: -0.12, turn: 0.2, tilt: 0.2, ears: 0.03, wings: -0.04, tail: 0.08 * Math.sin(t * 1.6), right: { front: 0.95, inward: 0.35, bend: 1.15 + 0.08 * Math.sin(t * 7) }, left: { front: 0.3, inward: 0.55, bend: 1.25 } }),
  excited: (t) => ({ nod: -0.16, tilt: 0.07 * Math.sin(t * 9), ears: 0.3 + 0.06 * Math.sin(t * 18), wings: 0.24 + 0.09 * Math.sin(t * 18), tail: 0.24 * Math.sin(t * 9), height: 0.09 * Math.abs(Math.sin(t * 6)), flame: 0.7, both: { out: 2.1 + 0.2 * Math.sin(t * 12), bend: 0.2 } }),
  confused: (t) => ({ nod: 0.02, tilt: 0.34 + 0.02 * Math.sin(t * 2), turn: -0.08, ears: -0.06, earTilt: -0.32, wings: -0.06, right: { out: 1.75, fold: 1.35 + 0.12 * Math.sin(t * 11), front: 0.25 }, left: { out: 0.55, bend: 0.5, inward: -0.4 } }),
  surprised: () => ({ nod: -0.2, chest: -0.16, ears: 0.36, wings: 0.36, height: 0.09, flame: 0.5, both: { out: 1.15, front: 0.3, bend: 0.55 } }),
  sad: (t) => ({ nod: 0.13 + 0.02 * Math.sin(t * 1.2), tilt: 0.1, chest: 0.06, ears: -0.42, wings: -0.3, tail: 0.03 * Math.sin(t), height: -0.07, flame: -0.45, both: { out: -0.12, front: 0.22, inward: 0.3, bend: 0.3 } }),
  sleepy: (t) => ({ nod: 0.07 + 0.2 * Math.max(0, Math.sin(t * 0.9)) ** 3, tilt: 0.12 + 0.05 * Math.sin(t * 0.6), chest: 0.06, ears: -0.26, wings: -0.18, height: -0.05 + 0.015 * Math.sin(t * 1.2), flame: -0.4, both: { out: -0.06 } }),
  playful: (t) => ({ nod: 0.02, tilt: -0.22 + 0.07 * Math.sin(t * 5), chest: 0.04, turn: 0.08, ears: 0.14, earTilt: 0.2 * Math.sin(t * 5), wings: 0.08, tail: 0.32 * Math.sin(t * 10), flame: 0.25, left: { out: 1.25, front: 0.2, fold: -1.1 + 0.25 * Math.sin(t * 10) }, right: { out: 0.62, fold: 1.15 } }),
  confident: (t) => ({ nod: -0.09, turn: 0.06, tilt: -0.05, chest: -0.1, ears: 0.12, wings: 0.24 + 0.015 * Math.sin(t * 2), height: 0.03, flame: 0.3, both: { out: 0.86, fold: 1.5, front: -0.1 } }),
  listening: (t) => ({ nod: 0.05 + 0.05 * Math.max(0, Math.sin(t * 1.9)) ** 6, tilt: -0.25 - 0.03 * Math.sin(t * 2), chest: 0.1, ears: 0.2, earTilt: 0.16, wings: -0.1, left: { front: 0.15, bend: 0.35 }, right: { front: 0.15, bend: 0.35 } }),
  embarrassed: (t) => ({ nod: 0.07, turn: -0.26, tilt: -0.14, chest: 0.05, ears: -0.24, wings: -0.2, tail: 0.1 * Math.sin(t * 2.4), height: -0.02, flame: -0.2, right: { out: 2.0, fold: 1.5 + 0.09 * Math.sin(t * 9), front: -0.2 }, left: { front: 0.2, inward: 0.3, bend: 0.4 } }),
  asleep: () => ({ nod: 0.16, tilt: 0.14, ears: -0.3, wings: -0.2, height: -0.05, flame: -0.5 }),
};

/** The pose for a feeling at a moment, as one flat list of numbers. */
export function poseOf(feeling, time) {
  const { both = {}, left = {}, right = {}, ...rest } = (POSES[feeling] ?? POSES.idle)(time);
  const pose = { ...REST, ...rest };
  for (const [side, arm] of [["left", left], ["right", right]]) {
    for (const [name, value] of Object.entries({ ...ARM, ...both, ...arm })) pose[`${side}_${name}`] = value;
  }
  return pose;
}
