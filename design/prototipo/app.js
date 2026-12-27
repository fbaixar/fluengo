const paths = {
  arrow: "M5 12h14m-6-6 6 6-6 6",
  moon: "M21 14A9 9 0 0 1 10 3a8 8 0 0 0 11 11Z",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  inicio: "M3 10l9-7 9 7v11h-6v-7H9v7H3Z",
  trilha:
    "M7 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM7 7h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10M21 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  historia: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  progresso: "M4 20v-6h3v6zM11 20V9h3v11zM18 20V4h3v16z",
  revisao: "M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2",
  voz: "M3 9h4l5-5v16l-5-5H3Zm13 0q3 3 0 6m3-9q6 6 0 12",
  close: "M5 5l14 14M5 19 19 5",
  down: "M6 9l6 6 6-6",
};
const icon = (k) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const flui = (pose) => {
  const sprite = `<img alt="" src="../assets/flui-${pose}.webp">`;
  return `<button type="button" class="flui ${pose}" aria-label="Interagir com o Flui" data-action="flui"><span class="sprite">${sprite}${pose === "acenando" ? '<span class="wing">' + sprite + '</span><span class="blink"></span>' : ""}</span></button>`;
};
const link = (id, label, cls = "link") =>
  `<a href="#${id}" class="${cls}">${label}</a>`;
const go = (id, label) => link(id, label + icon("arrow"), "btn primary");
const button = (id, label, cls = "btn") =>
  `<button type="button" class="${cls}" data-action="${id}">${label}</button>`;
const title = (t) => `<h1 tabindex="-1">${t}</h1>`;
const speech = (pose, text) =>
  `<div class="speech">${flui(pose)}<div class="bubble">${text}</div></div>`;
const list = (rows) =>
  '<div class="list">' +
  rows
    .map(([id, i, t, d]) =>
      link(
        id,
        `<div class="badge">${paths[i] ? icon(i) : i}</div><span>${t}<p>${d}</p></span>${icon("arrow")}`,
        "",
      ),
    )
    .join("") +
  "</div>";
const nav = {
  inicio: "Início",
  trilha: "Trilha",
  historia: "História",
  revisao: "Revisão",
  progresso: "Progresso",
};
const root = document.documentElement;
root.dataset.theme = matchMedia("(prefers-color-scheme:dark)").matches
  ? "dark"
  : "light";
let signedIn = false,
  es = false,
  route,
  step,
  words,
  pt,
  course,
  choice,
  order,
  matched,
  feedback,
  attempt = 0,
  recognizer;
const courses = [
  { next: 1, redo: [], done: false },
  { next: 1, redo: [], done: false },
];
const theme = () =>
  button(
    "theme",
    icon(root.dataset.theme === "dark" ? "sun" : "moon"),
    "theme",
  ).replace("<button", '<button aria-label="Alternar tema"');
function header(publicPage) {
  const right = publicPage
    ? link("entrar", "Entrar")
    : link("idiomas", (es ? "Espanhol" : "Inglês") + icon("down"), "");
  return (
    `<header><div class="bar"><a class="logo" href="#${publicPage ? "ola" : "inicio"}"><img src="../assets/logo.svg" alt="Fluengo"><img src="../assets/logo-escuro.svg" alt="Fluengo"></a><div class="row">${right}${effectsControl()}${theme()}</div></div></header>` +
    (publicPage
      ? ""
      : "<nav>" +
        Object.entries(nav)
          .map(([k, t]) =>
            link(k, icon(k) + t, "").replace(
              "<a ",
              route === k ? '<a aria-current="page" ' : "<a ",
            ),
          )
          .join("") +
        "</nav>")
  );
}
function scene() {
  return `<section class="scene"><div class="copy"><span class="tag">100% gratuito</span>${title("Um novo idioma começa com um oi.")}<p>Inglês e espanhol colombiano em lições curtas.</p><div class="mini"><strong aria-live="polite">Como dar um oi em inglês?</strong><div class="row">${button("hello", "Hello!", "quick")}${button("bye", "Bye!", "quick")}</div></div>${go("idiomas", "Começar sem conta")}</div><div class="art">${flui("acenando")}<b lang="en"><span>Hello!</span><span>Hi!</span></b><b lang="es-CO"><span>¡Hola!</span><span>¡Buenas!</span></b></div></section>`;
}
function journey() {
  const index = sequence.indexOf(course.next);
  const count = course.done && !index ? sequence.length : index;
  const label = index
    ? "Retomar lição"
    : course.done
      ? "Praticar de novo"
      : "Começar lição";
  return `<section class="journey"><small>Pré-A1 · Unidade 1</small>${title("Primeiras conversas")}<div class="row">${flui(course.done ? "comemorando" : "lendo")}<div><h2>Oi e tchau</h2><p>Lição 1 de 4 · 4 min</p><progress aria-label="Passos da lição" value="${count}" max="${sequence.length}"></progress><strong>${count} de ${sequence.length} passos</strong></div></div>${go(course.next, label)}</section>`;
}
function trail() {
  const now = course.done ? 3 : 0;
  const rows = [
    [
      course.next,
      "Oi e tchau",
      course.done ? "Concluída" : "Lição atual · 4 min",
    ],
    ["vazio", "Meu nome", "Em breve"],
    ["vazio", "Tudo bem?", "Em breve"],
    [
      "revisao",
      "Revisão",
      course.done ? "Próxima prática" : "Pratique as expressões",
    ],
  ];
  return (
    '<ol class="trail">' +
    rows
      .map(
        ([id, name, desc], i) =>
          `<li ${now === i ? 'aria-current="step"' : ""}>${link(id, `<span class="badge">${!i && course.done ? "✓" : "0" + (i + 1)}</span><span>${name}<p>${desc}</p></span>${icon("arrow")}`, "")}${now === i ? flui("acenando") : ""}</li>`,
      )
      .join("") +
    "</ol>"
  );
}
const read = (label, text) =>
  button("audio", icon("voz") + label, "link").replace(
    "<button",
    '<button data-phrase="' + text + '"',
  );
function lines(rows) {
  return rows
    .map(
      ([name, t, p, phrase = t]) =>
        `<details><summary>${name} · <span lang="${es ? "es-CO" : "en"}">${t}</span></summary><p>${p}</p></details>${read("Ouvir " + name, phrase)}`,
    )
    .join("");
}
function conversation(rows) {
  return (
    '<div class="chat">' +
    rows
      .map(
        ([name, phrase, translation]) => `
 <div class="line">
  <span class="initial" aria-hidden="true">${name[0]}</span>
  <div class="message">
   <strong>${name}</strong>
   <details><summary><span lang="${es ? "es-CO" : "en-US"}">${phrase}</span></summary><p>${translation}</p></details>
   ${read("Ouvir " + name, phrase)}
  </div>
 </div>`,
      )
      .join("") +
    "</div>"
  );
}
function screen() {
  const story = es
    ? ["¡Hola, Leo!", "¡Hola, Ana! ¿Un café?", "Sí, gracias."]
    : ["Hello, Leo!", "Hi, Ana! Coffee?", "Yes, thanks."];
  const account = route === "criar";
  switch (route) {
    case "ola":
      return (
        scene() +
        list([
          [
            "idiomas",
            "voz",
            "Ouça e converse",
            "Da primeira palavra ao diálogo.",
          ],
          [
            "historia",
            "historia",
            "Leia uma história",
            "Descubra o sentido de cada fala.",
          ],
        ]) +
        link("criar", "Criar conta")
      );
    case "idiomas":
      return (
        title("O que você quer aprender?") +
        speech("acenando", "Você pode trocar quando quiser.") +
        button("en", "Inglês · Estados Unidos") +
        button("es", "Espanhol · Colômbia")
      );
    case "inicio":
      return (
        titleGreeting() +
        journey() +
        "<h2>Mais um pouquinho?</h2>" +
        list([
          ["historia", "historia", "Um café para dois", "História · 2 min"],
          ["revisao", "revisao", "Palavras do dia", "Revisão · 3 expressões"],
        ]) +
        (signedIn
          ? button("logout", "Sair da conta", "link")
          : link("criar", "Salvar progresso em uma conta"))
      );
    case "trilha":
      return (
        "<small>Pré-A1 · Unidade 1</small>" +
        title("Primeiras conversas") +
        trail()
      );
    case "historia":
      return (
        "<small>História · 2 min</small>" +
        title("Um café para dois") +
        speech("lendo", "Toque em uma fala para ver a tradução.") +
        conversation([
          ["Ana", story[0], "Oi, Leo!"],
          ["Leo", story[1], "Oi, Ana! Um café?"],
          ["Ana", story[2], "Sim, obrigada."],
        ]) +
        "<h2>O que Leo ofereceu?</h2>" +
        button("coffee", "Um café") +
        button("water", "Água")
      );
    case "revisao":
      return (
        title("Revisão do dia") +
        speech(
          "pensando",
          "Como você diria isso? Pense e abra para conferir.",
        ) +
        lines(words.slice(0, 3).map((w, i) => ["0" + (i + 1), pt[i], w, w])) +
        go("vazio", "Terminar revisão")
      );
    case "progresso":
      return (
        title("Seu progresso") +
        `<div class="stat"><strong>${course.done ? 50 : 30} XP</strong>Pré-A1 → A1</div><h2>Meta semanal</h2><div class="row"><progress value="2" max="4" aria-label="Dias de estudo"></progress>2 de 4 dias</div><h2>Próximas conquistas</h2>` +
        list([
          ["historia", "01", "Leitor", "Ler uma história"],
          ["revisao", "02", "Memória boa", "Revisar 3 palavras"],
          ["trilha", "03", "Explorador", "Terminar a unidade"],
        ])
      );
    case "criar":
    case "entrar":
      return (
        title(account ? "Criar conta" : "Entrar") +
        "<p>Demonstração local. Use dados fictícios. " +
        (account ? "Seu progresso continua aqui." : "") +
        '</p><form><label>E-mail<input type="email" required autocomplete="off"></label><label>Senha<input type="password" required minlength="8" placeholder="8 caracteres ou mais" autocomplete="new-password"></label><button class="btn primary">' +
        (account ? "Criar conta" : "Entrar") +
        "</button></form>" +
        link(
          account ? "entrar" : "criar",
          account ? "Já tenho conta" : "Criar conta",
        )
      );
    case "fim":
      return (
        '<div class="center finish"><span class="tag" aria-label="20 XP">+20 XP</span><div class="confetti" aria-hidden="true"></div>' +
        flui("comemorando") +
        '<div class="path" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
        title("Lição concluída!") +
        "<p>Agora você já sabe dizer oi e tchau.</p></div>" +
        go("progresso", "Ver progresso") +
        (signedIn
          ? link("inicio", "Voltar ao início")
          : link("criar", "Criar conta e salvar"))
      );
    default: {
      const states = {
        erro: ["Não deu para abrir a aula", "Tentar de novo", "carregando"],
        offline: ["Você está sem conexão", "Continuar a lição", course.next],
        vazio: ["Tudo em dia por aqui!", "Voltar ao início", "inicio"],
        carregando: ["Preparando a aula…", "Cancelar", "inicio"],
      };
      const [t, a, id] = states[route] || states.erro;
      return (
        title(t) +
        speech(
          "pensando",
          {
            erro: "Confira sua conexão.",
            offline: "Seu progresso será enviado quando a internet voltar.",
            vazio: "Não há mais atividades disponíveis agora.",
            carregando: "Já estamos chegando!",
          }[route] || "Vamos tentar de novo?",
        ) +
        go(id, a)
      );
    }
  }
}
function titleGreeting() {
  return (
    '<div class="row"><strong class="greeting">Oi, ' +
    (signedIn ? "estudante" : "visitante") +
    '!</strong><span class="tag push">★ ' +
    (course.done ? 50 : 30) +
    " XP</span></div>"
  );
}
const prompts = [
  "",
  "Diga oi",
  "Na hora de sair",
  "Como você diria “Olá”?",
  "O que você ouviu?",
  "Monte a frase",
  "Escreva no idioma da aula",
  "Ligue os pares",
  "Fale em voz alta",
  "Uma conversa rápida",
  "Hora de se despedir",
];
const answers = () => [
  ,
  ,
  ,
  words[0],
  words[1],
  words[3],
  words[2],
  words
    .slice(0, 3)
    .map((w, i) => w + " = " + pt[i])
    .join(" · "),
  words[3],
  ,
  words[1],
];
const tips = () => [
  "",
  "",
  "",
  "Imagine que acabou de encontrar uma pessoa.",
  es ? "Escute o som de “ch”." : "Escute o som de “b”.",
  "Comece pelo cumprimento.",
  es
    ? "São duas palavras. A segunda começa com d."
    : "São duas palavras. A segunda começa com m.",
  "Una a expressão à tradução.",
  "Diga primeiro o cumprimento e depois o nome.",
  "",
  "Pense no que você diz ao sair.",
];
const explanations = [
  "",
  "",
  "",
  "É uma saudação de chegada.",
  "É a despedida que você ouviu.",
  "O nome vem depois da saudação.",
  "Use essa expressão pela manhã.",
  "Cada expressão tem um momento de uso.",
  "O cumprimento vem antes do nome.",
  "",
  "É uma forma breve de se despedir.",
];
const options = () =>
  [1, 0, 2]
    .map((n, i) =>
      button(
        "pick" + n,
        '<span class="num">' + (i + 1) + "</span>" + words[n],
        "option",
      ).replace("<button", '<button aria-pressed="' + (choice === n) + '"'),
    )
    .join("");
const sequence = [1, 2, "tip", 3, 4, 5, 6, 7, 8, 9, 10];
const tip = {
  kind: "cultura",
  title: "Uma pausa antes do nome",
  body: "Ao entrar em sala de manhã, você pode cumprimentar o grupo todo de uma vez. Se quiser falar com alguém em especial, acrescente o nome da pessoa depois da saudação. Faça uma pausa curta antes do nome e repare como a frase soa quando você troca Ana por Leo. Agora tente em voz alta!",
};
function exercise() {
  switch (step) {
    case "tip":
      return (
        speech("pensando", "Dica de " + tip.kind) +
        '<p class="tip">' +
        tip.body +
        "</p>"
      );
    case 1:
    case 2:
      return (
        speech("acenando", words[step - 1] + "!<p>" + pt[step - 1] + "</p>") +
        read("Ouvir", words[step - 1]) +
        (step === 2
          ? speech("lendo", words[2] + "!<p>Bom dia</p>") +
            read("Ouvir", words[2])
          : "")
      );
    case 3:
    case 10:
      return (
        speech(
          "pensando",
          step === 3 ? "Você acabou de chegar." : "Até a próxima!",
        ) + options()
      );
    case 4:
      return speech("lendo", read("Ouvir a frase", words[1])) + options();
    case 5: {
      const tokens = [words[0], "Ana"];
      const chip = (i) => button("token" + i, tokens[i]);
      return (
        speech("pensando", "Olá, Ana!") +
        '<div class="row bank">' +
        order.map(chip).join("") +
        '</div><div class="row">' +
        [1, 0]
          .filter((i) => !order.includes(i))
          .map(chip)
          .join("") +
        "</div><p>Toque ou arraste até a linha. Toque de novo para remover.</p>"
      );
    }
    case 6:
      return (
        speech("pensando", "Bom dia!") +
        '<label>Sua resposta<input autocomplete="off" spellcheck="false"></label>'
      );
    case 7:
      return (
        speech("pensando", "Junte cada expressão à tradução.") +
        '<div class="pairs">' +
        [0, 5, 1, 3, 2, 4]
          .map((i) =>
            button(
              "pair" + i,
              (matched.includes(i % 3) ? "✓ " : "") +
                (i < 3 ? words[i] : pt[i - 3]),
            ).replace(
              "<button",
              "<button " +
                (matched.includes(i % 3) ? "disabled" : "") +
                ' aria-pressed="' +
                (choice === i) +
                '"',
            ),
          )
          .join("") +
        "</div>"
      );
    case 8:
      return (
        speech("acenando", words[3]) +
        read("Ouvir exemplo", words[3]) +
        "<p>O reconhecimento pode usar o serviço de voz do aparelho ou navegador. Vamos comparar as palavras, sem avaliar sotaque. Pode pular sem perder pontos.</p>"
      );
    case 9:
      return (
        speech("lendo", "Toque para traduzir.") +
        lines([
          ["Leo", words[3], "Olá, Ana!"],
          ["Ana", words[2] + ", Leo!", "Bom dia, Leo!"],
        ])
      );
  }
}
function lesson() {
  const info = [1, 2, "tip", 9].includes(step);
  let content = exercise(),
    action = info
      ? button("next", "Continuar", "btn primary")
      : button("check", "Conferir", "btn primary");
  if (step === 8)
    action =
      button("next", "Pular fala", "link") +
      button("mic", "Falar agora", "btn primary");
  if (feedback) {
    const ok = feedback === "ok",
      retry = feedback === "hint";
    content =
      title(
        ok ? "Acertou!" : retry ? "Quase lá! Veja a pista" : "Vamos conferir?",
      ) +
      speech(
        ok ? "comemorando" : "pensando",
        retry ? tips()[step] : answers()[step],
      ) +
      `<div class="verdict ${ok ? "right" : "wrong"}"><strong>${ok ? "✓ Resposta certa" : "× Resposta incorreta"}</strong>${choice !== null && [3, 4, 10].includes(step) ? "<span>" + words[choice] + "</span>" : ""}</div>` +
      (retry ? "" : "<p>" + explanations[step] + "</p>");
    action = button(
      retry ? "retry" : "next",
      retry ? "Tentar de novo" : "Continuar",
      "btn primary",
    );
  } else content = title(step === "tip" ? tip.title : prompts[step]) + content;
  return `<header><div class="bar lesson"><a aria-label="Sair e retomar depois" href="#inicio">${icon("close")}</a><progress aria-label="Lição" max="${sequence.length}" value="${sequence.indexOf(step) + 1}"></progress><strong>${course.review ? "Reforço" : sequence.indexOf(step) + 1 + " / " + sequence.length}</strong>${effectsControl()}${theme()}</div></header><main class="narrow activity ${feedback}" data-step="${step}"><small>${es ? "Espanhol" : "Inglês"} · Oi e tchau</small>${content}<p role="status"></p></main><footer><div class="bar">${action}</div></footer>`;
}
function reset() {
  choice = null;
  order = [];
  matched = [];
  feedback = "";
}
function render(focus = true) {
  stopSpeech();
  const publicPage = ["ola", "idiomas", "entrar", "criar"].includes(route);
  document.body.innerHTML = step
    ? lesson()
    : header(publicPage) +
      '<main class="' +
      (["ola", "inicio"].includes(route) ? "" : "narrow") +
      '">' +
      screen() +
      '<p role="status"></p></main>';
  const language = es ? "es-CO" : "en-US";
  if (step)
    document
      .querySelectorAll(
        ".option,.pairs button:nth-child(odd),.bank button,.bank + .row button",
      )
      .forEach((el) => (el.lang = language));
  document.title = document.querySelector("h1").textContent + " · Fluengo";
  mountMotion(focus);
  if (focus) {
    document.querySelector("h1").focus({ preventScroll: true });
    scrollTo(0, 0);
  }
}
function openPage() {
  recognizer?.abort();
  recognizer = null;
  lastCheck = null;
  route = location.hash.slice(1) || "ola";
  step = sequence.find((id) => String(id) === route) ?? 0;
  course = courses[Number(es)];
  if (step) course.next = step;
  words = es
    ? ["Hola", "Chao", "Buenos días", "Hola, Ana!"]
    : ["Hello", "Bye", "Good morning", "Hello, Ana!"];
  pt = ["Olá", "Tchau", "Bom dia"];
  attempt = 0;
  reset();
  render();
  if (route === "carregando")
    setTimeout(() => {
      if (route === "carregando") location.hash = course.next;
    }, 1600);
}
function statusMessage(s) {
  document.querySelector("[role=status]").textContent = s;
}
let playing;
function stopSpeech() {
  if (!playing) return;
  const synth = window.speechSynthesis;
  playing.finish();
  if (synth?.speaking || synth?.pending) synth.cancel();
}
function audio(control) {
  stopSpeech();
  document.querySelector(".voice-warning")?.remove();
  const synth = window.speechSynthesis;
  const text = control.dataset.phrase;
  const warn = () => {
    if (!control.isConnected) return;
    const note = document.createElement("p");
    note.className = "voice-warning";
    note.setAttribute("role", "alert");
    note.textContent =
      "Não foi possível iniciar o áudio. Confira o volume de mídia e se há uma voz em " +
      (es ? "espanhol" : "inglês") +
      " instalada. Se faltar, instale a voz e toque de novo. Frase: " +
      text;
    control.after(note);
    note.scrollIntoView({ block: "nearest" });
  };
  if (!synth || !window.SpeechSynthesisUtterance) return warn();
  const locales = es ? ["es-CO", "es-MX", "es-US", "es-419"] : ["en-US"];
  const voices = synth.getVoices();
  const normalize = (lang) => lang.replaceAll("_", "-").toLowerCase();
  const voice =
    locales
      .map((tag) => voices.find((v) => normalize(v.lang) === normalize(tag)))
      .find(Boolean) ??
    voices.find((v) => normalize(v.lang).split("-")[0] === (es ? "es" : "en"));
  if (voices.length && !voice) return warn();
  // O Android pode só publicar a lista depois do primeiro toque.
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice ? voice.lang.replaceAll("_", "-") : locales[0];
  if (voice) utterance.voice = voice;
  const stopWave = wave(control);
  let started = false;
  function finish() {
    clearTimeout(timer);
    stopWave();
    playing = null;
  }
  function fail() {
    if (playing?.utterance !== utterance) return;
    stopSpeech();
    warn();
  }
  const timer = setTimeout(fail, 2500);
  playing = { utterance, finish };
  utterance.onstart = () => {
    started = true;
    clearTimeout(timer);
  };
  utterance.onend = () => {
    if (playing?.utterance !== utterance) return;
    if (started) finish();
    else fail();
  };
  utterance.onerror = fail;
  try {
    synth.speak(utterance);
  } catch {
    fail();
  }
}
function grade(ok) {
  if (!ok && !course.review && !course.redo.includes(step))
    course.redo.push(step);
  playEffect(ok ? "win" : "soft");
  feedback = ok ? "ok" : ++attempt === 1 ? "hint" : "explain";
  render();
}
const clean = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\p{M}\p{P}]/gu, "")
    .trim()
    .replace(/\s+/g, " ");
function speak() {
  const API = window.SpeechRecognition || window.webkitSpeechRecognition;
  const unavailable = () =>
    statusMessage("Não consegui ouvir. Tente de novo ou pule a fala.");
  if (!API) return unavailable();
  recognizer?.abort();
  const r = (recognizer = new API());
  r.lang = es ? "es-CO" : "en-US";
  r.onresult = (e) => {
    if (step === 8 && recognizer === r)
      grade(clean(e.results[0][0].transcript) === clean(words[3]));
  };
  r.onerror = (e) => {
    if (e.error !== "aborted" && step === 8) unavailable();
  };
  const stop = wave(document.querySelector("[data-action=mic]"));
  r.onend = stop;
  statusMessage("Ouvindo…");
  try {
    r.start();
  } catch {
    stop();
    unavailable();
  }
}
function next() {
  if (course.review || step === 10) {
    course.review = course.redo.length > 0;
    if (course.review) {
      const id = course.redo.shift();
      if (id === step) openPage();
      else location.hash = id;
      return;
    }
    course.done = true;
    course.next = 1;
    location.hash = "fim";
  } else location.hash = sequence[sequence.indexOf(step) + 1];
}
// Protege apenas a segunda ativação por ponteiro no lugar de Conferir.
let lastCheck;
document.onclick = (e) => {
  const b = e.target.closest("button[data-action]");
  if (!b) return;
  const a = b.dataset.action,
    i = Number(a.slice(-1));
  if (b.closest("footer")) {
    if (
      e.detail &&
      lastCheck &&
      (a === "retry" || a === "next") &&
      e.timeStamp - lastCheck.time < 350 &&
      Math.hypot(e.clientX - lastCheck.x, e.clientY - lastCheck.y) < 28
    )
      return;
    lastCheck =
      e.detail && a === "check"
        ? { x: e.clientX, y: e.clientY, time: e.timeStamp }
        : null;
  }
  if (a === "effects") {
    toggleEffects(b);
    return;
  }
  if (a === "flui") {
    greet(b);
    return;
  }
  if (a === "hello" || a === "bye") {
    answerMini(a === "hello");
    return;
  }
  if (a === "logout") {
    signedIn = false;
    location.hash = "ola";
    return;
  }
  if (a === "theme") {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    b.innerHTML = icon(root.dataset.theme === "dark" ? "sun" : "moon");
    return;
  }
  if (a === "en" || a === "es") {
    es = a === "es";
    location.hash = "inicio";
    return;
  }
  if (a === "audio") return audio(b);
  if (a === "coffee" || a === "water")
    return statusMessage(
      a === "coffee"
        ? "✓ Acertou! Um café para Ana."
        : "Pista: releia a pergunta de Leo.",
    );
  if (a === "next") return next();
  if (a === "mic") return speak();
  if (a === "retry") {
    reset();
    render();
    return;
  }
  if (a === "check") {
    if (step === 7 && matched.length < 3)
      return statusMessage("Ligue todos os pares primeiro.");
    if (step === 5 && order.length < 2)
      return statusMessage("Use as duas palavras.");
    if (step === 6) {
      const value = document.querySelector("input").value;
      if (!value.trim()) return statusMessage("Digite uma resposta.");
      const ok = clean(value) === clean(words[2]);
      grade(ok);
      if (ok && es && !value.toLowerCase().includes("í"))
        statusMessage("Atenção ao acento em “días”.");
      return;
    }
    if ([3, 4, 10].includes(step) && choice === null)
      return statusMessage("Escolha uma expressão.");
    return grade(
      step === 7 ||
        (step === 5 ? order[0] === 0 : choice === (step === 3 ? 0 : 1)),
    );
  }
  if (a.startsWith("pick")) {
    choice = i;
    document
      .querySelectorAll(".option")
      .forEach((el) => el.setAttribute("aria-pressed", String(el === b)));
    playEffect("soft");
    return;
  }
  const from = b.getBoundingClientRect();
  let joined = null;
  if (a.startsWith("token"))
    order = order.includes(i) ? order.filter((n) => n !== i) : [...order, i];
  if (a.startsWith("pair")) {
    if (choice === null || Math.floor(choice / 3) === Math.floor(i / 3))
      choice = i;
    else if (choice % 3 === i % 3) {
      joined = i % 3;
      matched.push(joined);
      choice = null;
    } else return grade(false);
  }
  render(false);

  const target = document.querySelector('[data-action="' + a + '"]');
  if (a.startsWith("token")) flyToken(target, from);
  if (joined !== null) playEffect("win");
  if (e.detail !== 0) return;
  (target.disabled
    ? document.querySelector(".pairs button:enabled, footer button")
    : target
  ).focus();
};
document.onsubmit = (e) => {
  e.preventDefault();
  signedIn = true;
  location.hash = "inicio";
};
document.onkeydown = (e) => {
  if (e.key === "Enter" && step === 6 && e.target.matches("input"))
    document.querySelector("footer button").click();
};
window.onhashchange = openPage;
openPage();
