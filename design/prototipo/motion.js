const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let effects = false,
  context,
  drag,
  sceneFrame;
const effectsIcon = () =>
  effects
    ? icon("voz")
    : icon("voz").replace(paths.voz, "M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m0-6-6 6");
const effectsControl = () =>
  `<button class="effects" type="button" aria-label="Só efeitos e vibração" title="Só efeitos e vibração" aria-pressed="${effects}" data-action="effects">${effectsIcon()}<span>Efeitos</span></button>`;
function toggleEffects(b) {
  effects = !effects;
  b.setAttribute("aria-pressed", effects);
  b.innerHTML = effectsIcon() + "<span>Efeitos</span>";
  playEffect("soft");
}
function playEffect(kind) {
  if (!effects || document.hidden) return;
  const win = kind === "win";
  navigator.vibrate?.(win ? 24 : 10);
  if (!window.AudioContext) return;
  context ??= new AudioContext();
  if (context.state === "suspended") context.resume();
  const now = context.currentTime;
  const oscillator = context.createOscillator(),
    gain = context.createGain();
  oscillator.frequency.setValueAtTime(win ? 590 : 360, now);
  oscillator.frequency.exponentialRampToValueAtTime(
    win ? 940 : 420,
    now + 0.08,
  );
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.15);
}
const gestures = new Map();
function updateGestures() {
  for (const [animation, el] of gestures) {
    if (!el.isConnected || reduced.matches) {
      animation.cancel();
      continue;
    }
    if (document.hidden || el.closest(".paused")) animation.pause();
    else if (animation.playState === "paused") animation.play();
  }
}
reduced.addEventListener("change", updateGestures);
const viewport = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    target.classList.toggle("paused", !isIntersecting);
  }
  updateGestures();
});
function pausePage() {
  document.documentElement.classList.toggle("hidden-page", document.hidden);
  updateGestures();
}
document.addEventListener("visibilitychange", pausePage);
function animateOnce(el, frames, duration) {
  if (reduced.matches || document.hidden) return;
  const animation = el.animate(frames, { duration, easing: "ease-out" });
  gestures.set(animation, el);
  animation.onfinish = animation.oncancel = () => gestures.delete(animation);
}
function greet(el) {
  playEffect("win");
  animateOnce(
    el,
    [
      { transform: "none" },
      { transform: "translateY(-9%) rotate(-7deg)" },
      { transform: "rotate(5deg)" },
      { transform: "none" },
    ],
    420,
  );
  const hello = document.createElement("span");
  hello.className = "hello";
  hello.textContent = es ? "¡Hola!" : "Oi!";
  el.querySelector(".hello")?.remove();
  el.append(hello);
  setTimeout(() => hello.remove(), 1100);
}
function answerMini(ok) {
  const el = document.querySelector(".art .flui");
  viewport.unobserve(el);
  el.outerHTML = flui(ok ? "comemorando" : "pensando");
  viewport.observe(document.querySelector(".art .flui"));
  document.querySelector(".mini strong").textContent = ok
    ? "✓ Isso! Hello é um oi."
    : "Bye é tchau. Tente dizer oi!";
  document.querySelector(".art b").textContent = ok ? "Yes!" : "Hello!";
  document.querySelector(".art b+b").textContent = ok ? "¡Sí!" : "¡Hola!";
  playEffect(ok ? "win" : "soft");
}
function wave(control) {
  document.querySelectorAll(".wave").forEach((el) => el.remove());
  const bars = document.createElement("span");
  bars.className = "wave";
  bars.setAttribute("aria-hidden", "true");
  bars.innerHTML = "<i></i>".repeat(5);
  control.append(bars);
  viewport.observe(bars);
  return () => {
    viewport.unobserve(bars);
    bars.remove();
  };
}
function flyToken(el, start) {
  const end = el.getBoundingClientRect();
  animateOnce(
    el,
    [
      {
        transform: `translate(${start.left - end.left}px,${start.top - end.top}px)`,
      },
      { transform: "none" },
    ],
    230,
  );
  playEffect("soft");
}
function drawPairs() {
  const board = document.querySelector(".pairs");
  if (!board) return;
  board.querySelector("svg")?.remove();
  const box = board.getBoundingClientRect();
  const paths = matched.map((n) => {
    const a = board
      .querySelector('[data-action="pair' + n + '"]')
      .getBoundingClientRect();
    const b = board
      .querySelector('[data-action="pair' + (n + 3) + '"]')
      .getBoundingClientRect();
    const x = a.right - box.left,
      y = a.top + a.height / 2 - box.top;
    const u = b.left - box.left,
      v = b.top + b.height / 2 - box.top;
    return `<path d="M${x} ${y} C${u} ${y} ${x} ${v} ${u} ${v}"/>`;
  });
  board.insertAdjacentHTML(
    "beforeend",
    `<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3">${paths.join("")}</svg>`,
  );
}
const pairSize = new ResizeObserver(drawPairs);
function celebrate(panel) {
  const confetti = panel.querySelector(".confetti");
  for (let i = 0; i < 22; i++) {
    const bit = document.createElement("i");
    bit.style.left = 3 + ((i * 37) % 93) + "%";
    bit.style.animationDelay = (i % 7) * 65 + "ms";
    bit.style.setProperty("--tilt", (i % 2 ? -1 : 1) * (60 + i * 15) + "deg");
    confetti.append(bit);
  }
  const xp = panel.querySelector(".tag");
  let start;
  function tick(now) {
    if (!xp.isConnected) return;
    start ??= now;
    const value =
      reduced.matches || document.hidden || panel.classList.contains("paused")
        ? 20
        : Math.min(20, Math.floor((now - start) / 36));
    xp.textContent = "+" + value + " XP";
    if (value < 20) requestAnimationFrame(tick);
  }
  if (!reduced.matches) requestAnimationFrame(tick);
}
function mountMotion(enter) {
  updateGestures();
  viewport.disconnect();
  pairSize.disconnect();
  drag = null;
  document
    .querySelectorAll(".scene,.art b,.flui,.finish,.trail,.activity")
    .forEach((el) => viewport.observe(el));
  document.querySelector(".activity")?.classList.toggle("enter", enter);
  const pairs = document.querySelector(".pairs");
  if (pairs) {
    drawPairs();
    pairSize.observe(pairs);
  }
  const finish = document.querySelector(".finish");
  if (finish) celebrate(finish);
}
function leaves(x, y) {
  if (reduced.matches || document.hidden || sceneFrame) return;
  const hero = document.querySelector(".scene:not(.paused)");
  if (!hero) return;
  sceneFrame = requestAnimationFrame(() => {
    hero.style.setProperty("--dx", x + "px");
    hero.style.setProperty("--dy", y + "px");
    sceneFrame = 0;
  });
}
window.addEventListener(
  "scroll",
  () => leaves(0, Math.min(28, scrollY * 0.12)),
  { passive: true },
);
document.addEventListener("pointerdown", (e) => {
  const piece = e.target.closest('[data-action^="token"]');
  if (!piece || !e.isPrimary || e.button !== 0) return;
  drag = { piece, id: e.pointerId, x: e.clientX, y: e.clientY };
  piece.setPointerCapture(e.pointerId);
});
document.addEventListener("pointermove", (e) => {
  if (!drag) {
    if (e.target.closest(".scene"))
      leaves(
        (e.clientX / innerWidth - 0.5) * 24,
        (e.clientY / innerHeight - 0.5) * 20,
      );
    return;
  }
  if (e.pointerId !== drag.id) return;
  const x = e.clientX - drag.x,
    y = e.clientY - drag.y;
  if (Math.hypot(x, y) > 7) drag.active = true;
  if (drag.active) {
    drag.piece.style.transform = `translate(${x}px,${y}px)`;
    drag.piece.classList.add("dragging");
  }
});
function endDrag(e) {
  if (!drag || drag.id !== e.pointerId) return;
  const { piece, active } = drag;
  drag = null;
  if (!active) return;
  const bank = document.querySelector(".bank").getBoundingClientRect();
  const inBank =
    e.clientY >= bank.top &&
    e.clientY <= bank.bottom &&
    e.clientX >= bank.left &&
    e.clientX <= bank.right;
  const dropped =
    e.type === "pointerup" &&
    (piece.closest(".bank") ? e.clientY > bank.bottom : inBank);
  if (dropped) piece.click();
  else {
    piece.style.transform = "";
    piece.classList.remove("dragging");
    piece.addEventListener("click", cancelClick, { capture: true, once: true });
    setTimeout(
      () => piece.removeEventListener("click", cancelClick, true),
      350,
    );
  }
}
function cancelClick(e) {
  if (e.detail) e.stopPropagation();
}
document.addEventListener("pointerup", endDrag);
document.addEventListener("pointercancel", endDrag);
