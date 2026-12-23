/** Browsers build each visual effect the first time it is drawn, and nothing moves until it is
    built. Effects on a playing video cannot be rehearsed behind the opening cover, because no
    video plays yet. So each is drawn once here, at thumbnail size behind the metal, while people
    still look at the wordmark. What counts is the combination (video, round corners,
    see-through, resized), not the size, so the real slides then find everything ready. */
export async function warmUp(main: HTMLElement, cancelled: () => boolean) {
  const box = document.createElement("div");
  box.className = "warmup";
  box.setAttribute("aria-hidden", "true");
  const video = '<video muted loop playsinline tabindex="-1" src="/video/custom-software.mp4"></video>';
  // the same layers inside each other as on the real slides, or browsers take another route
  box.innerHTML = `
    <div class="warm-win"><div class="warm-bg">${video}</div><p>a</p></div>
    <div class="warm-pop"><div class="warm-lift"><div class="warm-card"><div class="pop-glow"></div><div class="warm-body">${video}</div></div></div></div>
    <div class="warm-win warm-tile"><div></div></div>
    <div class="warm-ink"><span class="pencil idea">a</span><svg class="mark" viewBox="0 0 40 20"><path d="M4 10 Q20 2 36 10" /></svg></div>`;
  const videos = [...box.querySelectorAll("video")];
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const find = (name: string) => box.querySelector<HTMLElement>(name)!;
  const win = find(".warm-win"), bg = find(".warm-bg"), text = find("p"), pop = find(".warm-pop"), lift = find(".warm-lift"), glow = find(".pop-glow");
  const frame = find(".warm-tile"), tile = frame.firstElementChild as HTMLElement;

  main.prepend(box);
  main.dataset.warming = "";
  try {
    videos.forEach((video) => (video.muted = true));
    await Promise.race([Promise.all(videos.map((video) => video.play())), pause(4000)]);
    const steps: [HTMLElement, Partial<CSSStyleDeclaration>][] = [
      [win, { transform: "scale(0.873)" }],
      [win, { transform: "none" }],
      [bg, { opacity: "0.5", transform: "scale(1.05)" }],
      [bg, { opacity: "0.6", transform: "none" }],
      [bg, { opacity: "0.7", transform: "scale(0.97)" }],
      [bg, { opacity: "1", transform: "scale(1.05)" }],
      [bg, { opacity: "1", transform: "none" }],
      [text, { opacity: "0.5", transform: "translateY(3.4px)" }],
      [text, { opacity: "0.5", transform: "none" }],
      [text, { opacity: "1", transform: "translateY(3.4px)" }],
      [text, { opacity: "1", transform: "none" }],
      [pop, { opacity: "0.5", transform: "translateY(5.3px) scale(0.93)" }],
      [pop, { opacity: "0.6", transform: "none" }],
      [pop, { opacity: "1", transform: "none" }],
      [lift, { transform: "none" }],
      [glow, { opacity: "0.5" }],
      [glow, { opacity: "1" }],
      [pop, { opacity: "0.6", transform: "translateY(5.3px) scale(0.93)" }],
      [pop, { opacity: "0.6", transform: "none" }],
      [lift, { transform: "scale(0.8)" }],
      [pop, { opacity: "1", transform: "none" }],
      [tile, { opacity: "0.5" }],
      [tile, { opacity: "0.5", transform: "translate(5.3px, 3.4px) scale(0.8)" }],
      [tile, { opacity: "1", transform: "translate(5.3px, 3.4px) scale(0.8)" }],
      [tile, { opacity: "1", transform: "none" }],
      [frame, { transform: "scale(0.873)" }],
      [frame, { overflow: "visible" }],
      [tile, { opacity: "0.5" }],
    ];
    for (const [el, look] of steps) {
      if (cancelled()) break;
      Object.assign(el.style, look);
      await pause(60); // apart, so the metal never misses more than a frame or two in a row
    }
  } catch {
    // the video may not start, for example in low power mode; then there is nothing to prepare
  } finally {
    videos.forEach((video) => {
      video.pause();
      video.removeAttribute("src");
      video.load();
    });
    box.remove();
    delete main.dataset.warming;
  }
}
