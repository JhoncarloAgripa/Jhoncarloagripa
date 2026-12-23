// Makes the light copy of Ezeekiel that visitors download, from the full 3D file exported by Blender:
//   npm run model -- "D:/Model/velo-bot/velo_premium.glb"
// It joins the pieces that share a material, leaves out detail too small to see, and drops animation of
// bones that never move. The colours, the skeleton and the movements stay as they are.

import { statSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, quantize, reorder, resample, simplifyPrimitive, unpartition, weldPrimitive } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const [source, target = "../site/assets/ezeekiel/ezeekiel.glb.gz"] = process.argv.slice(2);
if (!source) {
  console.error('Say which 3D file to use, such as: npm run model -- "D:/Model/velo-bot/velo_premium.glb"');
  process.exit(1);
}

const KEEP = 0.2; // the share of triangles to aim for
const MOST_ERROR = 0.006; // the furthest a surface may move, as a share of the piece's size
const LIVE = ["Hover", "Fly", "Wave"]; // robot.js moves the eyes and the mouth itself
const COLOURED = "Velo_Lacquer"; // the only material that is painted point by point

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const file = await io.read(source);
const root = file.getRoot();
const countTriangles = () =>
  root.listMeshes().flatMap((mesh) => mesh.listPrimitives()).reduce((sum, piece) => sum + piece.getIndices().getCount() / 3, 0);
const before = countTriangles();

// 1. Leave out detail, one piece at a time, so every piece keeps its own shape.
for (const mesh of root.listMeshes()) {
  for (const piece of mesh.listPrimitives()) {
    if (piece.getMaterial().getName() !== COLOURED) piece.setAttribute("COLOR_0", null);
    weldPrimitive(piece);
    if (piece.listTargets().length === 0) simplifyPrimitive(piece, { simplifier: MeshoptSimplifier, ratio: KEEP, error: MOST_ERROR });
  }
}

// 2. Join everything that shares a material. Every piece hangs on the same skeleton, so this changes nothing
//    to see. The eyes and the mouth change shape by themselves and stay apart.
const skinned = root.listNodes().filter((node) => node.getMesh());
const holder = skinned[0].getParentNode() ?? root.listScenes()[0];
const byMaterial = Map.groupBy(
  skinned.flatMap((node) => node.getMesh().listPrimitives()).filter((piece) => piece.listTargets().length === 0),
  (piece) => piece.getMaterial(),
);
const skin = skinned[0].getSkin();
const buffer = root.listBuffers()[0];

for (const [material, pieces] of byMaterial) {
  const joined = file.createPrimitive().setMaterial(material);
  for (const name of pieces[0].listSemantics()) {
    const parts = pieces.map((piece) => piece.getAttribute(name));
    const values = new (parts[0].getArray().constructor)(parts.reduce((sum, part) => sum + part.getArray().length, 0));
    let at = 0;
    for (const part of parts) {
      values.set(part.getArray(), at);
      at += part.getArray().length;
    }
    joined.setAttribute(name, file.createAccessor().setType(parts[0].getType()).setArray(values).setNormalized(parts[0].getNormalized()).setBuffer(buffer));
  }
  const corners = [];
  let first = 0;
  for (const piece of pieces) {
    for (const corner of piece.getIndices().getArray()) corners.push(corner + first);
    first += piece.getAttribute("POSITION").getCount();
  }
  joined.setIndices(file.createAccessor().setType("SCALAR").setArray(new Uint32Array(corners)).setBuffer(buffer));
  const name = material.getName();
  holder.addChild(file.createNode(name).setMesh(file.createMesh(name).addPrimitive(joined)).setSkin(skin));
}
for (const node of skinned) if (node.getMesh().listPrimitives()[0].listTargets().length === 0) node.dispose();

// 3. Drop the animation of bones that stay in their resting place, and of the face.
const same = (a, b) => a.every((value, index) => Math.abs(value - b[index]) < 1e-4);
for (const animation of root.listAnimations()) {
  if (!LIVE.includes(animation.getName())) {
    animation.dispose();
    continue;
  }
  for (const channel of animation.listChannels()) {
    const path = channel.getTargetPath();
    if (path === "weights") {
      channel.dispose();
      continue;
    }
    const node = channel.getTargetNode();
    const rest = { translation: node.getTranslation(), rotation: node.getRotation(), scale: node.getScale() }[path];
    const output = channel.getSampler().getOutput();
    const keys = Array.from({ length: output.getCount() }, (_, index) => output.getElement(index, []));
    if (keys.every((key) => same(key, rest))) channel.dispose();
  }
}

await file.transform(
  resample({ tolerance: 5e-4 }),
  prune({ keepExtras: true }),
  dedup(),
  reorder({ encoder: MeshoptEncoder }),
  quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8, quantizationVolume: "scene" }),
  unpartition(),
);
writeFileSync(target, gzipSync(await io.writeBinary(file), { level: 9 }));
const kilobytes = (path) => `${Math.round(statSync(path).size / 1024)} KB`;
console.log(`Ezeekiel went from ${before} triangles and ${kilobytes(source)} to ${countTriangles()} triangles and ${kilobytes(target)}.`);
