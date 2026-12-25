// No picture on the site carries hidden notes: who made it, where it was cut from, camera details or dates. The build
// takes them out of every picture in the site folder. Only whole notes are left out, so no pixel changes, and colour
// profiles stay, as they only say how to show the colours.

export const PICTURE = /\.(?:png|webp|jpe?g)$/i;

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_NOTES = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "tIME"]);
const WEBP_NOTES = new Map([["EXIF", 0x08], ["XMP ", 0x04]]); // each with its flag in the VP8X header
const JPEG_NOTES = new Map([[0xe1, "APP1"], [0xed, "APP13"], [0xfe, "COM"]]); // EXIF and XMP, IPTC, comments
const UNKNOWN = "not a PNG, WebP or JPEG";

/** The notes in a picture, by the name of their block: none for a clean one. */
export const notesIn = (bytes) => read(bytes).notes;

/** The same picture without its notes. */
export function withoutNotes(bytes) {
  const { notes, clean } = read(bytes);
  if (notes.includes(UNKNOWN)) throw new Error(UNKNOWN);
  return clean;
}

function read(bytes) {
  if (bytes.subarray(0, 8).equals(PNG_START)) return readPng(bytes);
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return readWebp(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return readJpeg(bytes);
  return { notes: [UNKNOWN], clean: bytes };
}

/** A PNG is a row of blocks: length, type, data and a check sum. */
function readPng(bytes) {
  const notes = [];
  const kept = [PNG_START];
  for (let at = 8; at < bytes.length; ) {
    const end = at + 12 + bytes.readUInt32BE(at);
    const type = bytes.toString("latin1", at + 4, at + 8);
    if (PNG_NOTES.has(type)) notes.push(type);
    else kept.push(bytes.subarray(at, end));
    at = end;
  }
  return { notes, clean: Buffer.concat(kept) };
}

/** A WebP is a RIFF file: blocks of a type and a length, each of an even size. */
function readWebp(bytes) {
  const notes = [];
  const kept = [];
  let flagsOff = 0;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = bytes.readUInt32LE(at + 4);
    const end = Math.min(at + 8 + size + (size % 2), bytes.length);
    const type = bytes.toString("latin1", at, at + 4);
    if (WEBP_NOTES.has(type)) {
      notes.push(type);
      flagsOff |= WEBP_NOTES.get(type);
    } else kept.push(Buffer.from(bytes.subarray(at, end)));
    at = end;
  }
  const header = kept.find((chunk) => chunk.toString("latin1", 0, 4) === "VP8X");
  if (header) header[8] &= ~flagsOff;
  const body = Buffer.concat([Buffer.from("WEBP", "latin1"), ...kept]);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(body.length);
  return { notes, clean: Buffer.concat([Buffer.from("RIFF", "latin1"), size, body]) };
}

/** A JPEG is a row of marked blocks up to the pixels, which then run to the end. */
function readJpeg(bytes) {
  const notes = [];
  const kept = [bytes.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    if (marker === 0xda) break; // the pixels begin
    const end = at + 2 + bytes.readUInt16BE(at + 2);
    if (JPEG_NOTES.has(marker)) notes.push(JPEG_NOTES.get(marker));
    else kept.push(bytes.subarray(at, end));
    at = end;
  }
  kept.push(bytes.subarray(at));
  return { notes, clean: Buffer.concat(kept) };
}
