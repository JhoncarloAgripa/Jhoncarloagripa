// Reads one or two sentences aloud, with a voice from Cloudflare. It speaks English only and is free up to a daily
// amount. After that the page uses the voice of the visitor's own browser.

import { parse } from "./request.js";

const MODEL = "@cf/deepgram/aura-1";
const SPEAKER = "orion";
const MOST = 400; // characters

/** Words as his voice says them: a response with an mp3. The recordings on the page are made with it too (ezeekiel/recordings). */
export const sayAloud = (ai, words) => ai.run(MODEL, { text: words, speaker: SPEAKER, encoding: "mp3" }, { returnRawResponse: true });

function read(text) {
  const { words } = parse(text);
  return typeof words === "string" && words.trim() && words.length <= MOST ? { words: words.trim() } : null;
}

async function answer({ words }, { env, headers, refuse }) {
  try {
    const sound = await sayAloud(env.AI, words);
    if (!sound.ok) throw new Error(`status ${sound.status}`);
    return new Response(sound.body, { headers: { ...headers, "Content-Type": "audio/mpeg" } });
  } catch (error) {
    console.error("The voice did not speak:", error.message);
    return refuse(503, "voice");
  }
}

export const voice = { kind: "voice", read, answer };
