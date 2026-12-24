// What Claude can do on the page besides talking. The page knows what each button does (site/scripts/ezeekiel/talk.js).

export const BUTTONS = {
  cv: "download Jhoncarlo's CV",
  credentials: "go to the experience, courses and education on the page",
  skills: "go to the full list of skills on the page",
  projects: "go to the projects Jhoncarlo has built, on the page, with links to their code",
  about: "go to the part about Jhoncarlo on the page",
  summary: "get a quick summary of Jhoncarlo's qualifications from you",
  message: "write a message to Jhoncarlo, which you pass on by email",
};
const MOST = 3;

export const TOOLS = [
  {
    name: "offer_buttons",
    description: `Shows up to ${MOST} buttons below your words, as a useful next step. Write your answer first and use this tool last; your turn ends with it. The buttons are: ${Object.entries(BUTTONS).map(([name, does]) => `"${name}" to ${does}`).join("; ")}.`,
    input_schema: {
      type: "object",
      properties: { buttons: { type: "array", items: { type: "string", enum: Object.keys(BUTTONS) } } },
      required: ["buttons"],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: "take_message",
    description: "Starts taking a message for Jhoncarlo. Use it as soon as a visitor says that they want to contact, hire, email or write to him. The page then asks for the visitor's name, email address and message, shows it all to check, makes sure with a 6-digit code that the address is theirs, and passes it on. Use this tool without writing anything, and never ask for those details yourself.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
    eager_input_streaming: true,
  },
];

/** The buttons Claude asked for, without doubles or anything the page doesn't know. */
export function chosenButtons(wishes) {
  const { input } = wishes.find(({ name }) => name === "offer_buttons") ?? {};
  if (!input) return [];
  let buttons;
  try {
    ({ buttons } = JSON.parse(input));
  } catch {
    return [];
  }
  return Array.isArray(buttons) ? [...new Set(buttons)].filter((name) => Object.hasOwn(BUTTONS, name)).slice(0, MOST) : [];
}
