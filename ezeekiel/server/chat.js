// Takes a question, asks Claude, and sends the answer back as it comes: one line of JSON for every piece.
//   {"say": "Jhoncarlo builds"}         words for the cloud
//   {"offer": ["cv", "summary"]}        buttons to put below them
//   {"start": "message"}                the visitor wants to write to Jhoncarlo
// The API key is a secret of the server (ANTHROPIC_API_KEY). It never reaches the page.

import Anthropic from "@anthropic-ai/sdk";
import content from "../../content/portfolio.json" with { type: "json" };
import { instructions } from "./instructions.js";
import { isId, parse } from "./request.js";
import { chosenButtons, TOOLS } from "./tools.js";

const MODEL = "claude-haiku-5-5";
const MOST = {
  turns: 13, // the new question and the six exchanges before it
  question: 500, // characters
  reply: 2_000,
};
const DECLINED = "I can’t help with that one. Ask me about Jhoncarlo’s work instead.";
const SPEECHLESS = "Sorry, I lost my words there. Could you ask that again?";

/** What the page sent, as messages for Claude, or null when something about it is wrong. */
export function read(text) {
  const { chat, turns } = parse(text);
  if (!isId(chat) || !Array.isArray(turns) || turns.length > MOST.turns || turns.length % 2 === 0) return null;

  // Visitor and Ezeekiel take turns, and the visitor speaks first and last.
  const fine = turns.every((words, index) =>
    typeof words === "string" && words.trim() && words.length <= (index % 2 ? MOST.reply : MOST.question));
  if (!fine) return null;
  return { chat, question: turns.at(-1).trim(), messages: turns.map((words, index) => ({ role: index % 2 ? "assistant" : "user", content: words })) };
}

/** Passes Claude's words and wishes on as they come. When the visitor leaves, Claude stops too. */
function speak(events, finished) {
  const encoder = new TextEncoder();
  let spoken = "";
  return new ReadableStream({
    async start(out) {
      const send = (piece) => out.enqueue(encoder.encode(`${JSON.stringify(piece)}\n`));
      const say = (words) => {
        send({ say: words });
        spoken += words;
      };
      const wishes = []; // the tools Claude used: { name, input }
      let ending = "";
      try {
        for await (const event of events) {
          if (event.type === "content_block_start" && event.content_block.type === "tool_use") wishes.push({ name: event.content_block.name, input: "" });
          else if (event.type === "content_block_delta" && event.delta.type === "text_delta") say(event.delta.text);
          else if (event.type === "content_block_delta" && event.delta.type === "input_json_delta") wishes.at(-1).input += event.delta.partial_json;
          else if (event.type === "message_delta") ending = event.delta.stop_reason;
        }
        const granted = ending === "tool_use" ? wishes : []; // an answer that was cut short can hold half a wish
        const message = granted.some(({ name }) => name === "take_message");
        const buttons = chosenButtons(granted);
        if (ending === "refusal") say(spoken ? `\n\n${DECLINED}` : DECLINED);
        else if (!spoken.trim() && !message) say(SPEECHLESS);
        if (message) send({ start: "message" });
        else if (buttons.length) send({ offer: buttons });
        out.close();
      } catch (error) {
        console.error("The answer broke off:", error.name);
        try {
          out.error(error); // the page then says that the answer was cut off
        } catch {} // the visitor had already left
      }
      finished(spoken.trim());
    },
    cancel: () => events.controller.abort(),
  });
}

async function answer({ chat, question, messages }, { env, headers, refuse, records, later, fetch }) {
  const { promise: spoken, resolve: keep } = Promise.withResolvers();
  later(spoken
    .then((words) => records.exchange(chat, question, words))
    .catch((error) => console.error("The chat was not saved:", error.message)));

  const claude = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL, maxRetries: 1, timeout: 30_000, fetch });
  try {
    const events = await claude.messages.create({
      model: MODEL,
      max_tokens: 1024, // room for a little thinking and a short answer
      output_config: { effort: "low" }, // quick, and enough for a chat
      cache_control: { type: "ephemeral" }, // the next question in the same chat costs less
      system: instructions(content, new Date().toISOString().slice(0, 10)),
      tools: TOOLS,
      messages,
      stream: true,
    });
    return new Response(speak(events, keep), { headers: { ...headers, "Content-Type": "application/x-ndjson; charset=utf-8" } });
  } catch (error) {
    keep("");
    // The owner finds the cause in Cloudflare's log. The visitor only needs to know that Ezeekiel can't answer now.
    if (error instanceof Anthropic.AuthenticationError) console.error("Claude does not accept the API key.");
    else if (error instanceof Anthropic.RateLimitError) console.error("The Claude account has reached its limit.");
    else if (error instanceof Anthropic.APIConnectionError) console.error("Claude could not be reached.");
    else if (error instanceof Anthropic.APIError) console.error(`Claude answered with an error: ${error.message}`);
    else console.error("Something went wrong on the server:", error);
    return refuse(503, "claude");
  }
}

export const chat = { kind: "question", read, answer };
