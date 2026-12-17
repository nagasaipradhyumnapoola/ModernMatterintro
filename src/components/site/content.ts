import type { Exchange } from "@/components/ui/walking-crowd";

export const EMAIL = "modernmatteragency@gmail.com";
export const PHONE = "+91 7013636472";
export const SAMPLE_URL = "https://restaurent-sample-sable.vercel.app/";

export const SERVICES = [
  { name: "stunning websites", file: "stunning-websites", corner: "tl" },
  { name: "intelligent automations", title: "Automations", file: "intelligent-automations", corner: "tr" },
  { name: "custom software", file: "custom-software", corner: "br" },
  { name: "seamless digital experiences", title: "Digital experiences", file: "digital-experiences", corner: "bl" },
] as const;

/** What people in the footer say to each other: opener, then answer. */
export const EXCHANGES: Exchange[] = [
  ["They do really nice websites.", "You should contact them. They’re nice too."],
  ["Who made this?", "ModernMatter. Who else?"],
  ["I scrolled it three times.", "Only three?"],
  ["I have an idea.", "Don’t tell me. Tell them."],
  ["Is it just websites?", "Automations and software too."],
  ["Should I call or email?", "Either. It’s right up there."],
  ["My cousin makes websites.", "Show your cousin this one."],
  ["Where is everyone going?", "ModernMatter. Keep up."],
  ["My website is from 2009.", "Oh no. Call them today."],
  ["Can they automate my boss?", "Ask. They like a challenge."],
];
export const REMARKS = [
  "Hey, that tickles!",
  "Less clicking me, more emailing them.",
  "Nice aim.",
  "Yes, they made me walk too.",
  "The number’s up there.",
];
