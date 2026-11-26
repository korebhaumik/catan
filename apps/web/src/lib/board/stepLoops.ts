// Looping CSS animations inside the board SVG are costly on phones. Browsers cannot hand SVG
// children to the compositor, so every running loop makes the main thread restyle the board on
// every frame, and each step change repaints the whole SVG. With chimneys, ships, waves and
// leaves running, an idle board kept a throttled phone CPU about 80% busy.
//
// Board loops use step lengths and delays on a shared 400ms grid, so their visible frames only
// change on grid boundaries. This action pauses each loop and moves it to the current time once
// per boundary: the board looks the same, but restyles and repaints a few times a second.
export const LOOP_STEP_MS = 400;

export function stepLoops(node: Element) {
  let loops: Animation[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;

  const now = () => Number(document.timeline.currentTime ?? performance.now());
  const advance = () => {
    const time = now();
    for (const animation of loops) {
      try {
        animation.currentTime = time;
      } catch {
        // A cancelled animation is replaced on the next collect.
      }
    }
  };
  const tick = () => {
    advance();
    timer = setTimeout(tick, LOOP_STEP_MS - (now() % LOOP_STEP_MS) + 1);
  };
  const collect = () => {
    frame = 0;
    loops = node.getAnimations({ subtree: true }).filter((animation) =>
      animation.effect?.getTiming().iterations === Infinity);
    for (const animation of loops) if (animation.playState !== 'paused') animation.pause();
    advance();
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(collect);
  };

  const observer = new MutationObserver(schedule);
  observer.observe(node, { subtree: true, childList: true, attributes: true });
  collect();
  tick();
  return {
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    },
  };
}
