// Bytes written out as hex, and read back. Newer engines have this built in (Uint8Array toHex and fromHex), but
// Node 22 and 24 don't, and the tests should pass there too.

export const toHex = (bytes) => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

export const fromHex = (text) => Uint8Array.from(text.match(/../g) ?? [], (pair) => parseInt(pair, 16));
