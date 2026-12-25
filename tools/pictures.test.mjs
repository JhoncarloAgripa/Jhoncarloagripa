// Checks that hidden notes come out of a picture, and nothing else does.

import assert from "node:assert/strict";
import { test } from "node:test";
import { notesIn, withoutNotes } from "./pictures.mjs";

const ascii = (text) => Buffer.from(text, "latin1");
const u32be = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const u32le = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const u16be = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; };

/** A PNG chunk; the check sum is not read, so any four bytes do. */
const pngChunk = (type, data) => Buffer.concat([u32be(data.length), ascii(type), data, ascii("CRC!")]);
const png = (...chunks) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ...chunks]);

/** A WebP chunk, with the byte that keeps an odd one even. */
const webpChunk = (type, data) => Buffer.concat([ascii(type), u32le(data.length), data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
const webp = (...chunks) => {
  const body = Buffer.concat([ascii("WEBP"), ...chunks]);
  return Buffer.concat([ascii("RIFF"), u32le(body.length), body]);
};
const vp8x = (flags) => webpChunk("VP8X", Buffer.from([flags, 0, 0, 0, 9, 0, 0, 9, 0, 0]));

const jpegSegment = (marker, data) => Buffer.concat([Buffer.from([0xff, marker]), u16be(data.length + 2), data]);
const jpeg = (...segments) => Buffer.concat([Buffer.from([0xff, 0xd8]), ...segments]);
const scan = Buffer.concat([Buffer.from([0xff, 0xda]), u16be(4), Buffer.from([1, 2]), ascii("pixels\xff\x00more"), Buffer.from([0xff, 0xd9])]);

test("a PNG loses its text, date and camera notes, and keeps its colours and pixels", () => {
  const header = pngChunk("IHDR", Buffer.alloc(13, 1));
  const colours = pngChunk("iCCP", ascii("sRGB\0\0profile"));
  const pixels = pngChunk("IDAT", ascii("pixels"));
  const end = pngChunk("IEND", Buffer.alloc(0));
  const noted = png(header, pngChunk("tEXt", ascii("Comment\0made by me")), colours, pngChunk("iTXt", ascii("XML:com.adobe.xmp\0...")),
    pngChunk("zTXt", ascii("x\0\0z")), pngChunk("eXIf", ascii("MM\0*")), pngChunk("tIME", Buffer.alloc(7)), pixels, end);
  assert.deepEqual(notesIn(noted), ["tEXt", "iTXt", "zTXt", "eXIf", "tIME"]);
  const clean = withoutNotes(noted);
  assert.deepEqual(clean, png(header, colours, pixels, end));
  assert.deepEqual(notesIn(clean), []);
});

test("a WebP loses its EXIF and XMP notes, says so in its header, and keeps its colours and pixels", () => {
  const colours = webpChunk("ICCP", ascii("profile"));
  const pixels = webpChunk("VP8L", ascii("pixels!")); // an odd length, with the byte that evens it
  const noted = webp(vp8x(0x20 | 0x10 | 0x08 | 0x04), colours, pixels, webpChunk("EXIF", ascii("MM\0*")), webpChunk("XMP ", ascii("<x:xmpmeta/>")));
  assert.deepEqual(notesIn(noted), ["EXIF", "XMP "]);
  const clean = withoutNotes(noted);
  assert.deepEqual(clean, webp(vp8x(0x20 | 0x10), colours, pixels));
  assert.equal(clean.readUInt32LE(4), clean.length - 8, "the RIFF size still fits");
  assert.deepEqual(notesIn(clean), []);
});

test("a simple WebP, which has no room for notes, stays as it is", () => {
  const simple = webp(webpChunk("VP8 ", ascii("pixels")));
  assert.deepEqual(notesIn(simple), []);
  assert.deepEqual(withoutNotes(simple), simple);
});

test("a JPEG loses its EXIF, XMP, IPTC and comments, and keeps its colours and pixels", () => {
  const jfif = jpegSegment(0xe0, ascii("JFIF\0\x01\x01"));
  const colours = jpegSegment(0xe2, ascii("ICC_PROFILE\0\x01\x01..."));
  const tables = jpegSegment(0xdb, Buffer.alloc(65, 1));
  const noted = jpeg(jfif, jpegSegment(0xe1, ascii("Exif\0\0MM")), colours, jpegSegment(0xe1, ascii("http://ns.adobe.com/xap/1.0/\0<x/>")),
    jpegSegment(0xed, ascii("Photoshop 3.0\0")), jpegSegment(0xfe, ascii("made by me")), tables, scan);
  assert.deepEqual(notesIn(noted), ["APP1", "APP1", "APP13", "COM"]);
  const clean = withoutNotes(noted);
  assert.deepEqual(clean, jpeg(jfif, colours, tables, scan));
  assert.deepEqual(notesIn(clean), []);
});

test("a file that is no picture the site uses is named, never passed as clean", () => {
  assert.deepEqual(notesIn(ascii("GIF89a....")), ["not a PNG, WebP or JPEG"]);
  assert.throws(() => withoutNotes(ascii("GIF89a....")), /not a PNG, WebP or JPEG/);
});
