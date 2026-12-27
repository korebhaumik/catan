// Looping CSS animations inside the board SVG are costly on phones. Browsers cannot hand SVG
// children to the compositor, so every running loop makes the main thread restyle the board on
// every frame, and each step change repaints the whole SVG. With chimneys, ships, waves and
// leaves running, an idle board kept a throttled phone CPU about 80% busy.
//
// Board loops use step lengths and delays on a shared 400ms grid, so their visible frames only
// change on grid boundaries. This action pauses each loop and moves it to the current time once
// per boundary: the board looks the same, but restyles and repaints a few times a second.
//
// A small element that needs smoother motion can carry `data-quick-loop`: its loops move every
// 33ms instead, about 30 frames a second. Keep that to a few small shapes, since each move repaints the area around them.
export const LOOP_STEP_MS = 400;
export const QUICK_STEP_MS = 1000 / 30;

export function stepLoops(node: Element) {
  let loops: Animation[] = [];
  let quick: Animation[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;

  const now = () => Number(document.timeline.currentTime ?? performance.now());
  const advance = (animations: Animation[]) => {
    const time = now();
    for (const animation of animations) {
      try {
        animation.currentTime = time;
      } catch {
        // A cancelled animation is replaced on the next collect.
      }
    }
  };
  let beat = -1;
  const tick = () => {
    const next = Math.floor(now() / LOOP_STEP_MS);
    advance(next === beat ? quick : [...loops, ...quick]);
    beat = next;
    const step = quick.length ? QUICK_STEP_MS : LOOP_STEP_MS;
    // The timeline's clock stands still between frames, which would fire a short step twice.
    timer = setTimeout(tick, step - (performance.now() % step) + 1);
  };
  const collect = () => {
    frame = 0;
    const all = node.getAnimations({ subtree: true }).filter((animation) =>
      animation.effect?.getTiming().iterations === Infinity);
    const isQuick = ({ effect }: Animation) => effect instanceof KeyframeEffect && !!effect.target?.hasAttribute('data-quick-loop');
    loops = all.filter((animation) => !isQuick(animation));
    quick = all.filter(isQuick);
    for (const animation of all) if (animation.playState !== 'paused') animation.pause();
    advance(all);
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
