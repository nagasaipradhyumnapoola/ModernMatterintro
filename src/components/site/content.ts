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

/** Top bar: the About panel. */
export const ABOUT = {
  title: "About ModernMatter",
  body: "ModernMatter is an independent creative digital agency in Chennai working at the intersection of design, software and artificial intelligence. We craft distinctive digital experiences, engineer intelligent systems and build purposeful technology that helps businesses evolve. Combining creative thinking with technical expertise, we turn complex challenges into seamless, scalable solutions built for a world that never stops changing.",
  tagline: "We don’t just build for today. We build what matters tomorrow.",
};

/** Top bar: the Services panel. */
export const OFFER = [
  { name: "Website & App Development", text: "Distinctive websites, e-commerce platforms and custom applications." },
  { name: "AI Voice Agents", text: "Intelligent voice assistants for sales, customer support and reception." },
  { name: "Custom AI Agents", text: "Purpose-built AI and multi-agent systems tailored to your business." },
  { name: "Business Automation", text: "Intelligent workflows that eliminate repetitive tasks and streamline operations." },
  { name: "SEO & GEO", text: "Improve visibility across traditional search engines and AI-powered search platforms." },
  { name: "Custom Software & Architecture", text: "Scalable software, platforms, integrations and system architectures." },
  { name: "Industry-Specific Solutions", text: "Specialized digital products designed around industry-specific challenges, including TableAssist for restaurants." },
];

/** Length of the whole story, in screens of scroll. */
export const TOTAL = 19.6;
