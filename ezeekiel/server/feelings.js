// What Ezeekiel feels while he answers. Claude begins every answer with one of these words in square brackets, and the
// server takes it off again: the page gets the feeling for his face, and the visitor only sees his words.

/** The feelings Claude can choose, and when each one fits. How he shows them is in ezeekiel/robot/face.js and poses.js. */
export const FEELINGS = {
  happy: "a greeting, a thank-you or a compliment",
  curious: "an interesting question or idea",
  excited: "good news, or something Jhoncarlo achieved",
  confused: "you don't understand what the visitor means, and ask them to say it again",
  surprised: "something unexpected",
  sad: "disappointing news, such as a job that is no longer open, also when you answer it kindly; or you have to say that you don't know or can't help",
  playful: "a joke or small talk",
  confident: "a clear answer you know from the facts",
  embarrassed: "you made a mistake",
};

const MARK = /^\s*\[([a-z]{0,14})\]\s*/i;
const UNFINISHED = /^\s*(\[[a-z]{0,14}(\]\s*)?)?$/i; // it can still become a mark, or his words haven't begun

/** Listens to an answer that comes in pieces. `feel` hears the feeling, and `say` everything that is really said. */
export function hear({ feel, say }) {
  let start = ""; // held back until it is clear what it is
  let begun = false;
  const begin = () => {
    begun = true;
    const [mark, word = ""] = MARK.exec(start) ?? [""];
    const feeling = word.toLowerCase();
    const words = start.slice(mark.length);
    if (words && Object.hasOwn(FEELINGS, feeling)) feel(feeling);
    if (words) say(words);
  };
  return {
    add(words) {
      if (begun) return say(words);
      start += words;
      if (!UNFINISHED.test(start)) begin();
    },
    end: () => begun || begin(),
  };
}
