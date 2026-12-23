// The lamps around Ezeekiel. Nobody sees them, but his paint reflects them: warm gold on the left, violet on the right.

import { Color, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene } from "three";

/* Colour, power, [width, height], [x, y, z]. */
const LAMPS = [
  [[1, 0.92, 0.96], 13, [5, 2.4], [-2.5, 6, 4.5]], // the main light, high on the left
  [[1, 0.8, 0.9], 3.6, [6, 5], [4, 1, 7]], // fills the front
  [[1, 0.72, 0.34], 13, [1.2, 6], [-7, 1.5, 2]], // gold
  [[0.66, 0.42, 1], 16, [1.2, 6], [7, 1.5, 0]], // violet
  ...[[-7, -2.5], [-4, -6], [4, -6], [7, -2]].map(([x, z]) => [[0.5, 0.36, 1], 6, [0.7, 8], [x, 1, z]]), // the page's four pillars
];

export function lightUp(renderer) {
  const room = new Scene();
  room.background = new Color(0.012, 0.02, 0.022);
  for (const [colour, power, size, place] of LAMPS) {
    const panel = new Mesh(new PlaneGeometry(...size), new MeshBasicMaterial({ color: new Color(...colour).multiplyScalar(power), side: DoubleSide }));
    panel.position.set(...place);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  }
  const maker = new PMREMGenerator(renderer);
  const lights = maker.fromScene(room, 0.03).texture;
  maker.dispose();
  return lights;
}
