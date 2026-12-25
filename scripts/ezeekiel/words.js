// Ezeekiel's fixed words in the chat: buttons, the steps of a message and what he says when something goes wrong. Claude
// writes his answers in the visitor's language by itself; these follow the language of the visitor's last question
// (languageOf), so a Filipino question gets Filipino buttons too. He speaks formally in both.

export const WORDS = {
  en: {
    messageStart: "I will gladly pass your message on to Jhoncarlo. May I have your name, please?",
    problems: {
      minute: "I am receiving many questions at once. Please wait a minute, then ask again.",
      day: "I have answered all the questions I can for today. You may still leave Jhoncarlo a message.",
      offline: "I am unable to connect to the internet. Please check your connection, then ask again.",
      other: "I am unable to answer at the moment. Please try again shortly, or leave Jhoncarlo a message.",
      human: "I was unable to confirm that a person is asking, so I cannot answer just yet. Please try again in a moment.",
      broken: " … My apologies, my answer was interrupted. Could you please ask again?",
    },
    notSent: {
      minute: "There were many requests at once. Please wait a minute, then press “Try again”.",
      day: "I am unable to pass on any more messages today. Please write to him directly:",
      offline: "I am unable to connect to the internet, so your message has not been sent yet. Please check your connection, then try again.",
      other: "Something went wrong, and your message has not been sent yet. Please try again, or write to him directly:",
      human: "I was unable to confirm that a person is sending this, so your message has not been sent yet. Please try again, or write to him directly:",
    },
    buttons: {
      cv: "Download CV",
      credentials: "View qualifications",
      skills: "See all skills",
      projects: "See his projects",
      about: "Meet Jhoncarlo",
      summary: "Quick summary",
      message: "Leave a message",
      again: "Try again",
      cancel: "Cancel",
      send: "Send",
      change: "Make changes",
      newCode: "Send a new code",
      changeAddress: "Change my address",
      yesAddress: (address) => `Yes, ${address}`,
      discard: "Yes, discard it",
      keep: "No, go back",
    },
    fields: {
      question: { label: "Your question for Ezeekiel", hint: "Ask me anything", button: "Ask" },
      name: { label: "Your name", hint: "Your name", button: "Next" },
      email: { label: "Your email address", hint: "name@example.com", button: "Next" },
      words: { label: "Your message", hint: "Your message", button: "Next" },
      code: { label: "The 6-digit code from your email", hint: "6-digit code", button: "Send" },
    },
    stop: "Stop",
    stopped: "Very well. I have stopped that answer.",
    downloadStarted: "Your download has started. Is there anything else you would like to know?",
    summaryQuestion: "Give me a quick summary of his qualifications.",
    privacy: "Chats with Ezeekiel are saved for 7 days so Jhoncarlo can read them, then deleted. He answers with AI and can be wrong.",
    privacyLink: "Privacy and terms",
    askEmail: (name) => `${name ? `Thank you, ${name}. ` : ""}At which email address may Jhoncarlo reply to you?`,
    askWords: "Thank you. What message would you like me to pass on to him?",
    badEmail: "That does not appear to be a valid email address. Could you please check it?",
    check: "This is what I will send to Jhoncarlo. Is everything correct?",
    codeFirst: "I will email you a short code first, to confirm that the address is yours.",
    details: { name: "Name", email: "Email", words: "Message" },
    startOver: "Certainly. Let us go through it again. May I have your name?",
    codeSent: (email) => `One last step. I have emailed a 6-digit code to ${email} to confirm that the address is yours. Please enter it here.`,
    correctAddress: "Certainly. What is the correct email address?",
    sent: (email) => `Thank you. Your message has been sent to Jhoncarlo, and he will reply to you at ${email}. Is there anything else I can help you with?`,
    savedOnly: (email) => `Your message has been saved, so Jhoncarlo can read it. However, the email to him could not be sent. If it is urgent, please also write to him directly: ${email}`,
    rude: "I am unable to pass that on, because part of it is not suitable for work. Could you please rephrase it?",
    wrongCode: "That is not the code I sent. Could you please check it again?",
    oldCode: "That code is no longer valid. Shall I send you a new one?",
    noMail: (place, instead) => `It appears that “${place}” cannot receive email. ${instead ? `Did you mean ${instead}?` : "Could you please check the address?"}`,
    cancelled: "Understood. Nothing has been sent. How else may I help you?",
    discard: "Shall I discard your unfinished message? Nothing has been sent yet.",
    discarded: "Understood. I have discarded it, and nothing has been sent. How else may I help you?",
  },
  fil: {
    messageStart: "Ikalulugod kong iparating kay Jhoncarlo ang inyong mensahe. Maaari ko po bang malaman ang inyong pangalan?",
    problems: {
      minute: "Marami po akong natatanggap na tanong ngayon. Maghintay po muna kayo ng isang minuto, saka magtanong muli.",
      day: "Nasagot ko na po ang lahat ng tanong na kaya ko ngayong araw. Maaari pa rin po kayong mag-iwan ng mensahe kay Jhoncarlo.",
      offline: "Hindi po ako makakonekta sa internet. Pakisuri po ang inyong koneksyon, saka magtanong muli.",
      other: "Hindi po ako makasagot sa ngayon. Pakisubukan pong muli mamaya, o mag-iwan ng mensahe kay Jhoncarlo.",
      human: "Hindi ko po matiyak na tao ang nagtatanong, kaya hindi pa po ako makasagot. Pakisubukan pong muli maya-maya.",
      broken: " … Paumanhin po, naputol ang aking sagot. Maaari po bang itanong ninyo itong muli?",
    },
    notSent: {
      minute: "Maraming kahilingan nang sabay-sabay. Maghintay po ng isang minuto, saka pindutin ang “Subukang muli”.",
      day: "Hindi na po ako makapagpapadala ng mensahe ngayong araw. Pakisulatan na lang po siya nang direkta:",
      offline: "Hindi po ako makakonekta sa internet, kaya hindi pa naipapadala ang inyong mensahe. Pakisuri po ang inyong koneksyon, saka subukang muli.",
      other: "May nangyaring mali, at hindi pa naipapadala ang inyong mensahe. Pakisubukan pong muli, o sulatan siya nang direkta:",
      human: "Hindi ko po matiyak na tao ang nagpapadala nito, kaya hindi pa naipapadala ang inyong mensahe. Pakisubukan pong muli, o sulatan siya nang direkta:",
    },
    buttons: {
      cv: "I-download ang CV",
      credentials: "Tingnan ang mga kwalipikasyon",
      skills: "Tingnan ang lahat ng kasanayan",
      projects: "Tingnan ang kanyang mga proyekto",
      about: "Kilalanin si Jhoncarlo",
      summary: "Maikling buod",
      message: "Mag-iwan ng mensahe",
      again: "Subukang muli",
      cancel: "Kanselahin",
      send: "Ipadala",
      change: "Baguhin",
      newCode: "Magpadala ng bagong code",
      changeAddress: "Palitan ang aking email",
      yesAddress: (address) => `Oo, ${address}`,
      discard: "Oo, itapon na",
      keep: "Hindi, bumalik",
    },
    fields: {
      question: { label: "Ang inyong tanong para kay Ezeekiel", hint: "Magtanong ng kahit ano", button: "Itanong" },
      name: { label: "Ang inyong pangalan", hint: "Ang inyong pangalan", button: "Susunod" },
      email: { label: "Ang inyong email address", hint: "pangalan@example.com", button: "Susunod" },
      words: { label: "Ang inyong mensahe", hint: "Ang inyong mensahe", button: "Susunod" },
      code: { label: "Ang 6-digit na code mula sa inyong email", hint: "6-digit na code", button: "Ipadala" },
    },
    stop: "Ihinto",
    stopped: "Sige po. Inihinto ko na ang sagot na iyon.",
    downloadStarted: "Nagsimula na po ang pag-download. May iba pa po ba kayong nais malaman?",
    summaryQuestion: "Bigyan mo ako ng maikling buod ng kanyang mga kwalipikasyon.",
    privacy: "Ang mga usapan kay Ezeekiel ay itinatago nang 7 araw para mabasa ni Jhoncarlo, at pagkatapos ay binubura. Sumasagot siya gamit ang AI at maaaring magkamali.",
    privacyLink: "Privacy at mga tuntunin",
    askEmail: (name) => `${name ? `Salamat po, ${name}. ` : ""}Saang email address po kayo maaaring sagutin ni Jhoncarlo?`,
    askWords: "Salamat po. Ano pong mensahe ang nais ninyong iparating ko sa kanya?",
    badEmail: "Mukhang hindi wastong email address iyan. Maaari po bang pakisuri?",
    check: "Ito po ang ipapadala ko kay Jhoncarlo. Tama po ba ang lahat?",
    codeFirst: "Padadalhan ko po muna kayo ng maikling code sa email, para matiyak na sa inyo ang address.",
    details: { name: "Pangalan", email: "Email", words: "Mensahe" },
    startOver: "Sige po. Balikan natin ito. Maaari ko po bang malaman ang inyong pangalan?",
    codeSent: (email) => `Isang hakbang na lang po. Nagpadala ako ng 6-digit na code sa ${email} para matiyak na sa inyo ang address. Pakilagay po ito rito.`,
    correctAddress: "Sige po. Ano po ang tamang email address?",
    sent: (email) => `Salamat po. Naipadala na ang inyong mensahe kay Jhoncarlo, at sasagutin niya kayo sa ${email}. May iba pa po ba akong maitutulong?`,
    savedOnly: (email) => `Naitago na po ang inyong mensahe, kaya mababasa ito ni Jhoncarlo. Ngunit hindi naipadala ang email sa kanya. Kung apurahan, pakisulatan na rin po siya nang direkta: ${email}`,
    rude: "Hindi ko po ito maipaparating, dahil may bahagi nitong hindi angkop sa trabaho. Maaari po bang isulat ninyo ito sa ibang paraan?",
    wrongCode: "Hindi po iyan ang code na ipinadala ko. Maaari po bang pakisuring muli?",
    oldCode: "Hindi na po wasto ang code na iyan. Padadalhan ko po ba kayo ng bago?",
    noMail: (place, instead) => `Mukhang hindi nakatatanggap ng email ang “${place}”. ${instead ? `Ang ibig po ba ninyong sabihin ay ${instead}?` : "Maaari po bang pakisuri ang address?"}`,
    cancelled: "Sige po. Walang naipadala. Paano pa po ako makatutulong?",
    discard: "Itatapon ko po ba ang hindi pa tapos na mensahe? Wala pang naipapadala.",
    discarded: "Sige po. Itinapon ko na ito, at walang naipadala. Paano pa po ako makatutulong?",
  },
};

// Words that only Filipino uses, and short ones that English uses too ("may", "at", "pa"), which count only together
// with the others. Taglish counts as Filipino: "Ano yung skills niya sa Python?"
const FILIPINO = new Set(("ang ng mga po opo ba siya sya niya nya kanya kaniya ako ikaw kayo ninyo nyo natin namin tayo kami sila nila " +
  "ito iyan iyon yan yung ano paano saan sino kailan bakit magkano ilan gusto pwede puwede wala hindi salamat lang rin din naman " +
  "talaga kasi nga mayroon meron kung ngayon trabaho karanasan kumusta kamusta alam marunong si kay mo ka").split(" "));
const SHARED = new Set("may pa na sa at oo ko".split(" "));

/** "fil" or "en" for a visitor's words, or null when they are too few to tell. */
export function languageOf(text) {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const own = words.filter((word) => FILIPINO.has(word)).length;
  const shared = words.filter((word) => SHARED.has(word)).length;
  if (own >= 2 || (own && own >= words.length / 2) || (own && own + shared >= 3)) return "fil";
  return !own && words.length >= 3 ? "en" : null;
}
