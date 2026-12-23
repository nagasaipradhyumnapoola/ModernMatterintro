/* Everything that moves the story. Loaded as its own piece, so the page can appear and respond
   before the animation code has been read. */
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

export { gsap, Lenis, ScrollTrigger };
export { buildStory, rehearse } from "./story";
export { warmUp } from "./warmup";
