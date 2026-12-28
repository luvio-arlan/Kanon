(() => {
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  root.classList.add("js");

  // ---- sound: the same marimba as the film, only after a real press
  const NOTES = [523.25, 587.33, 659.25, 783.99, 1046.5];
  let audio;
  function play(frequency, delay = 0) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audio ??= new Context();
    audio.resume();
    const at = audio.currentTime + delay;
    for (const [ratio, level, decay] of [[1, 0.24, 0.6], [3.93, 0.07, 0.14], [9.4, 0.02, 0.05]]) {
      const tone = audio.createOscillator(), gain = audio.createGain();
      tone.frequency.value = frequency * ratio;
      gain.gain.setValueAtTime(level, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      tone.connect(gain).connect(audio.destination);
      tone.start(at); tone.stop(at + decay);
    }
  }

  // ---- the five keys and the ball that bounces between them
  const hero = $("hero"), group = $("keys"), ball = $("ball"), say = $("say");
  const keys = [...group.querySelectorAll(".key")];
  const TINTS = ["#ffd9cd", "#ffeab0", "#d3e6ff", "#cdf6e4", "#e6daff"];
  let place = null, flight = 0;
  const topOf = (key) => ({ x: key.offsetLeft + key.offsetWidth / 2 - ball.offsetWidth / 2, y: key.offsetTop - ball.offsetHeight - key.offsetWidth * 0.06 });
  function press(i) {
    const key = keys[i];
    key.classList.add("down");
    setTimeout(() => key.classList.remove("down"), 110);
    hero.style.setProperty("--tint", TINTS[i]);
    say.textContent = key.dataset.say;
  }
  function fly(to, seconds, height, land) {
    cancelAnimationFrame(flight);
    const from = place ?? { x: to.x - 120, y: to.y - 320 }, begun = performance.now();
    ball.style.opacity = 1;
    const step = (now) => {
      const u = Math.min(1, (now - begun) / 1000 / seconds);
      const x = from.x + (to.x - from.x) * u, y = from.y + (to.y - from.y) * u - 4 * height * u * (1 - u);
      const squash = u > 0.93 || u < 0.07 ? 0.16 : -0.06;
      place = { x, y };
      ball.style.transform = `translate(${x}px, ${y}px) scale(${1 + squash * 0.7}, ${1 - squash})`;
      if (u < 1) flight = requestAnimationFrame(step);
      else land?.();
    };
    flight = requestAnimationFrame(step);
  }
  function settle(i, height) {
    if (height < 5) { const at = topOf(keys[i]); ball.style.transform = `translate(${at.x}px, ${at.y}px)`; return; }
    fly(topOf(keys[i]), Math.sqrt(height) * 0.036, height, () => settle(i, height * 0.36));
  }
  function choose(i) {
    play(NOTES[i]);
    press(i);
    if (calm.matches) return;
    const at = topOf(keys[i]);
    place = at;
    settle(i, keys[i].offsetWidth * 0.8);
  }
  keys.forEach((key, i) => key.addEventListener("click", () => { touched = true; choose(i); }));
  addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.target.closest("input, textarea")) return;
    const i = Number(event.key) - 1;
    if (keys[i] && hero.getBoundingClientRect().bottom > 120) { touched = true; choose(i); }
  });
  // A silent first run so visitors see that these are real buttons.
  let touched = false;
  function demo(i) {
    if (touched || calm.matches) return;
    if (i === keys.length) return settle(i - 1, keys[0].offsetWidth * 0.7);
    fly(topOf(keys[i]), i ? 0.42 : 0.5, i ? keys[0].offsetWidth * 0.85 : 0, () => { if (touched) return; press(i); demo(i + 1); });
  }
  if (!calm.matches) setTimeout(() => demo(0), 1300);
  addEventListener("resize", () => { cancelAnimationFrame(flight); ball.style.opacity = 0; place = null; });

  // ---- scenes: a still that is always there, and a clip that plays once when you arrive
  const narrow = matchMedia("(max-width: 1080px)");
  const scenes = [...document.querySelectorAll("[data-clip]")];
  function dress(scene) {
    scene.querySelector(".stage")?.remove();
    const src = `./assets/scenes/${scene.dataset.clip}-${narrow.matches ? "square" : "wide"}`;
    const stage = document.createElement("div");
    stage.className = "stage"; stage.setAttribute("aria-hidden", "true");
    const image = new Image();
    image.alt = ""; image.loading = "lazy"; image.decoding = "async"; image.src = `${src}.webp`;
    stage.append(image);
    if (!calm.matches) {
      const video = document.createElement("video");
      video.muted = true; video.playsInline = true; video.preload = "none"; video.src = `${src}.mp4`;
      video.addEventListener("playing", () => { video.classList.add("live"); image.style.opacity = 0; }, { once: true });
      stage.append(video);
    }
    scene.prepend(stage);
  }
  const near = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    near.unobserve(target);
    const video = target.querySelector("video");
    if (video) video.preload = "auto";
  }), { rootMargin: "90% 0px" });
  const arrive = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    arrive.unobserve(target);
    target.classList.add("seen");
    target.querySelector("video")?.play().catch(() => {});
  }), { threshold: 0.35 });
  const prepare = () => scenes.forEach((scene) => { dress(scene); near.observe(scene); arrive.observe(scene); });
  prepare();
  narrow.addEventListener("change", prepare);

  // ---- film
  const film = $("launchFilm"), screen = $("screen"), clock = $("filmClock");
  const length = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  film.addEventListener("loadedmetadata", () => { clock.textContent = length(film.duration); });
  $("playFilm").addEventListener("click", () => {
    screen.classList.add("on"); film.controls = true; film.focus();
    film.play().catch(() => { screen.classList.remove("on"); film.controls = false; });
  });
  film.addEventListener("ended", () => { screen.classList.remove("on"); film.controls = false; film.load(); });

  // ---- the small calculator
  const growth = $("growth"), multiple = $("multiple");
  function compute() {
    for (const input of [growth, multiple]) input.style.setProperty("--at", `${(100 * (input.value - input.min)) / (input.max - input.min)}%`);
    $("growthOut").textContent = `${growth.value}%`;
    $("multipleOut").textContent = `${multiple.value} 倍`;
    $("priceOut").textContent = `${(5 * (1 + growth.value / 100) ** 3 * multiple.value).toFixed(1)} 元`;
  }
  $("calc").addEventListener("input", compute);
  $("calc").addEventListener("submit", (event) => event.preventDefault());
  compute();

  // ---- the proposal: nothing changes until you accept
  const proposal = $("proposal"), result = $("result");
  const COLORS = ["#ff4a26", "#ffab00", "#1f74ff", "#08bd83", "#9343ff"];
  function confetti(button) {
    if (calm.matches) return;
    const box = proposal.getBoundingClientRect(), from = button.getBoundingClientRect();
    for (let i = 0; i < 36; i++) {
      const bit = document.createElement("i"), angle = Math.random() * Math.PI * 2, far = 90 + Math.random() * 210, size = 8 + Math.random() * 10;
      bit.className = "bit";
      bit.style.cssText = `--x:${from.left - box.left + from.width / 2}px;--y:${from.top - box.top}px;width:${size}px;height:${size * (i % 3 ? 0.6 : 1)}px;background:${COLORS[i % 5]};${i % 3 ? "" : "border-radius:50%"}`;
      proposal.append(bit);
      const x = Math.cos(angle) * far, y = Math.sin(angle) * far * 0.6 - 150;
      bit.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${x * 0.8}px, ${y}px) rotate(${far}deg)`, opacity: 1, offset: 0.4, easing: "ease-in" }, { transform: `translate(${x}px, ${y + 420}px) rotate(${far * 4}deg)`, opacity: 0 }], { duration: 1300 + Math.random() * 500, easing: "cubic-bezier(0.1, 0.8, 0.4, 1)" }).finished.then(() => bit.remove());
    }
  }
  $("accept").addEventListener("click", (event) => {
    proposal.classList.add("yes");
    result.textContent = "已写入档案，旧版本还留着。";
    [0, 2, 4].forEach((n, i) => play(NOTES[n], i * 0.07));
    confetti(event.currentTarget);
  });
  $("later").addEventListener("click", () => {
    proposal.classList.remove("yes");
    result.textContent = "没有改动，这条建议先放着。";
    play(NOTES[1] / 2);
  });

  // ---- KANON hops under the pointer, and once when it comes into view
  const letters = [...$("word").children];
  const hop = (letter) => { letter.classList.remove("hop"); void letter.offsetWidth; letter.classList.add("hop"); };
  letters.forEach((letter) => letter.addEventListener("pointerenter", () => hop(letter)));
  new IntersectionObserver(([entry], self) => {
    if (!entry.isIntersecting) return;
    self.disconnect();
    letters.forEach((letter, i) => setTimeout(() => hop(letter), i * 110));
  }, { threshold: 0.6 }).observe($("word"));
})();
