// Checks what Ezeekiel's chat makes of words: the links in his answers, and the details in a visitor's question.

import assert from "node:assert/strict";
import { test } from "node:test";
import { linksIn } from "../site/scripts/ezeekiel/cloud.js";
import { readContent } from "./content.mjs";
import { detailsIn } from "../site/scripts/ezeekiel/talk.js";
import { WORDS, languageOf } from "../site/scripts/ezeekiel/words.js";

const EMAIL = "jhon@example.com";
const PLACES = new Set(["github.com", "jhoncarloagripa.github.io"]);
const link = (text, href = `https://${text}`) => ({ text, href });

test("an address he gives becomes a link, when the page itself links to that place", () => {
  const pieces = (text) => linksIn(text, { email: EMAIL, places: PLACES });
  assert.deepEqual(pieces("His code is at github.com/JhoncarloAgripa."), ["His code is at ", link("github.com/JhoncarloAgripa"), "."]);
  assert.deepEqual(pieces("See https://github.com/JhoncarloAgripa/Jhoncarloagripa, please"), ["See ", link("https://github.com/JhoncarloAgripa/Jhoncarloagripa", "https://github.com/JhoncarloAgripa/Jhoncarloagripa"), ", please"]);
  assert.deepEqual(pieces("(www.github.com/x)"), ["(", link("www.github.com/x"), ")"]);
  assert.deepEqual(pieces(`Write to ${EMAIL} or visit jhoncarloagripa.github.io/Jhoncarloagripa/.`),
    ["Write to ", link(EMAIL, `mailto:${EMAIL}`), " or visit ", link("jhoncarloagripa.github.io/Jhoncarloagripa/"), "."]);
});

test("other addresses stay words: places the page doesn't know, file names, and anybody else's email", () => {
  for (const text of ["Go to evil.example/login now", "It is all in portfolio.json.", "Reply to maria@github.com", "ftp://github.com/x", "Just words."]) {
    assert.deepEqual(linksIn(text, { email: EMAIL, places: PLACES }), [text], text);
  }
});

test("a message written out in one question gives its name, address and words, so none is asked for again", () => {
  const question = "Hi, I'm Ana Reyes, ana.reyes@example.com. Please tell him I would like to hire him for data entry.";
  assert.deepEqual(detailsIn(question), { name: "Ana Reyes", email: "ana.reyes@example.com", words: question });
  assert.deepEqual(detailsIn("My name is Ana and I want to leave him a message"), { name: "Ana" });
  assert.deepEqual(detailsIn("Ako si Ana Cruz. Gusto kong mag-iwan ng mensahe."), { name: "Ana Cruz" });
  assert.deepEqual(detailsIn("You can reach me at ana@example.com. I need a virtual assistant for my shop."),
    { email: "ana@example.com", words: "You can reach me at ana@example.com. I need a virtual assistant for my shop." });
});

test("a question finds no details where it has none, nor a name in a sentence about something else", () => {
  for (const question of ["Can he build chatbots?", "I am interested in hiring him", "I'm Looking for an assistant", "My email is ana@example"]) {
    assert.deepEqual(detailsIn(question), {}, question);
  }
  assert.deepEqual(detailsIn("ana@example.com"), { email: "ana@example.com" }, "an address alone is not a message");
  assert.deepEqual(detailsIn(`My name is ${"A".repeat(120)}`), {}, "longer than the field for a name");
});

test("a question written in Filipino or Taglish is Filipino; one in English is English; a word or two leaves it as it was", () => {
  for (const question of ["May karanasan ba siya sa customer service? Magkano ang bayad niya?", "Ano ang mga kasanayan niya?",
    "Ano yung skills niya sa Python?", "Pwede ba siyang magtrabaho remotely?", "Kumusta?", "Salamat po"]) assert.equal(languageOf(question), "fil", question);
  for (const question of ["May I have his CV?", "What is his hourly rate?", "Does he know React and SQL?", "Is he available at the moment?",
    "Hi, I'm Ana Reyes, ana.reyes@example.com. Please tell him I would like to hire him."]) assert.equal(languageOf(question), "en", question);
  for (const question of ["Hi", "CV", "OK thanks po", "Jhoncarlo?"]) assert.equal(languageOf(question), null, question);
});

test("every fixed word he says in English, he can say in Filipino, in the same shape", () => {
  const shape = (words) => Object.fromEntries(Object.entries(words).map(([key, value]) => [key, typeof value === "object" ? shape(value) : typeof value]));
  assert.deepEqual(shape(WORDS.fil), shape(WORDS.en));
  const texts = (words) => Object.values(words).flatMap((value) => (typeof value === "object" ? texts(value) : [typeof value === "function" ? value("X", "Y") : value]));
  const [english, filipino] = [texts(WORDS.en), texts(WORDS.fil)];
  for (const [index, text] of filipino.entries()) {
    assert.ok(text.trim(), `empty: ${english[index]}`);
    if (!["Email", "X", "Y"].includes(text.trim())) assert.notEqual(text, english[index], `not translated: ${text}`);
  }
});

test("his English privacy note is the one in the content, word for word", () => {
  assert.equal(WORDS.en.privacy, readContent().ezeekiel.privacy);
});
