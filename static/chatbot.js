/* AI Twin chat widget with voice. Needs marked and DOMPurify loaded before this file.
   Voice uses the browser's built-in Web Speech API (no extra backend, no extra API cost). */
(function () {
  // Same origin: FastAPI serves this page, so "/chat" is enough.
  var API_BASE = "";
  var TIMEOUT_MS = 60000;

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var canListen = !!SR;
  var canSpeak = "speechSynthesis" in window;

  var ICON_MIC =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><line x1="12" y1="18" x2="12" y2="22"/></svg>';
  var ICON_SPEAKER =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/><line class="aiw-slash" x1="3" y1="3" x2="21" y2="21"/></svg>';
    var RESUME_URL = "/Maryam_Arif_Resume.pdf";

  function isResumeRequest(q) {
    q = q.toLowerCase();
    if (!/\b(resume|cv)\b/.test(q)) return false;
    return /\b(download|send|share|give|get|show|see|need|want|attach|email)\b.{0,15}\b(resume|cv)\b/.test(q) ||
           /\b(download|copy|pdf|file)\b.{0,25}\b(resume|cv)\b/.test(q) ||
           /\b(resume|cv)\b.{0,15}\b(pdf|file|download|copy)\b/.test(q) ||
           /^\W*(her |maryam'?s? )?(resume|cv)\W*$/.test(q);
  }
  var root = document.createElement("div");
  root.innerHTML =
    '<button id="aiw-fab" type="button" aria-label="Open chat with Maryam\'s AI twin" aria-expanded="false">' +
      '<span class="aiw-dot"></span><span class="aiw-label">Ask my AI</span>' +
    '</button>' +
    '<div id="aiw-panel" role="dialog" aria-label="Chat with Maryam\'s AI twin">' +
      '<div class="aiw-head">' +
        '<div class="aiw-title"><span class="aiw-mk">MA</span>' +
          '<div><b>Maryam\'s AI twin</b><small>ask about experience, projects, skills</small></div></div>' +
        '<div class="aiw-actions">' +
          (canSpeak ? '<button id="aiw-speak" type="button" aria-pressed="false" title="Read answers aloud" aria-label="Read answers aloud">' + ICON_SPEAKER + '</button>' : '') +
          '<button id="aiw-close" type="button" aria-label="Close chat">&times;</button>' +
        '</div>' +
      '</div>' +
      '<div id="aiw-msgs" aria-live="polite"></div>' +
      '<div id="aiw-chips">' +
        '<button type="button">Summarize her experience</button>' +
        '<button type="button">Tell me about Cortex</button>' +
        '<button type="button">What are her key skills?</button>' +
        '<button type="button">Download her resume</button>' +
      '</div>' +
      '<form id="aiw-form" autocomplete="off">' +
        '<input id="aiw-input" type="text" maxlength="500" placeholder="Ask anything about Maryam..." aria-label="Your question">' +
        (canListen ? '<button id="aiw-mic" type="button" aria-pressed="false" title="Ask by voice" aria-label="Ask by voice">' + ICON_MIC + '</button>' : '') +
        '<button id="aiw-send" type="submit">Send</button>' +
      '</form>' +
    '</div>';
  document.body.appendChild(root);

  var fab = document.getElementById("aiw-fab");
  var panel = document.getElementById("aiw-panel");
  var msgs = document.getElementById("aiw-msgs");
  var chips = document.getElementById("aiw-chips");
  var form = document.getElementById("aiw-form");
  var input = document.getElementById("aiw-input");
  var sendBtn = document.getElementById("aiw-send");
  var micBtn = document.getElementById("aiw-mic");
  var speakBtn = document.getElementById("aiw-speak");
  var defaultPlaceholder = input.placeholder;

  var busy = false;
  var speakOn = false;   // "read answers aloud" toggle
  var voiceTurn = false; // true when the current question was asked by voice

  /* ---------- helpers ---------- */
  function addMsg(text, who, extraClass) {
    var el = document.createElement("div");
    el.className = "aiw-msg " + who + (extraClass ? " " + extraClass : "");
    if (who === "bot" && !extraClass && window.marked && window.DOMPurify) {
      el.innerHTML = DOMPurify.sanitize(marked.parse(text, { gfm: true, breaks: true }));
      el.querySelectorAll("a").forEach(function (a) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      });
    } else {
      el.textContent = text;
    }
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    return el;
  }

  function hint(text) {
    input.placeholder = text;
    setTimeout(function () { input.placeholder = defaultPlaceholder; }, 4000);
  }

  /* ---------- text to speech ---------- */
  var voice = null;
  function pickVoice() {
    if (!canSpeak) return;
    var list = speechSynthesis.getVoices();
    voice =
      list.find(function (v) { return /^en[-_]/i.test(v.lang) && /google|samantha|zira|aria|natural|female/i.test(v.name); }) ||
      list.find(function (v) { return /^en/i.test(v.lang); }) ||
      null;
  }
  if (canSpeak) {
    pickVoice();
    speechSynthesis.onvoiceschanged = pickVoice;
  }

  // Some browsers (iOS Safari) only allow speech after a user tap, so we "unlock" it on taps.
  function unlockSpeech() {
    if (!canSpeak) return;
    try { speechSynthesis.speak(new SpeechSynthesisUtterance("")); } catch (e) {}
  }

  function stopSpeaking() {
    if (canSpeak) speechSynthesis.cancel();
  }

  function speak(text) {
    if (!canSpeak) return;
    stopSpeaking();
    var clean = text
      .replace(/https?:\/\/\S+/g, "")
      .replace(/[*_`#>|]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) return;
    // Long utterances get cut off in some browsers, so speak in short chunks.
    var sentences = clean.match(/[^.!?]+[.!?]*/g) || [clean];
    var chunks = [];
    var cur = "";
    sentences.forEach(function (s) {
      if ((cur + s).length > 200 && cur) { chunks.push(cur); cur = s; }
      else { cur += s; }
    });
    if (cur.trim()) chunks.push(cur);
    chunks.forEach(function (c) {
      var u = new SpeechSynthesisUtterance(c.trim());
      u.lang = "en-US";
      u.rate = 1;
      if (voice) u.voice = voice;
      speechSynthesis.speak(u);
    });
  }

  /* ---------- speech to text ---------- */
  var rec = null;
  var listening = false;
  var discard = false;   // true when we cancel listening (panel closed, error)
  var heardError = false;

  function setListeningUI(on) {
    listening = on;
    if (!micBtn) return;
    micBtn.classList.toggle("rec", on);
    micBtn.setAttribute("aria-pressed", on ? "true" : "false");
    input.placeholder = on ? "Listening..." : defaultPlaceholder;
  }

  function startListening() {
    if (!canListen || busy || listening) return;
    stopSpeaking();
    unlockSpeech();
    discard = false;
    heardError = false;
    input.value = "";

    rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    var finalText = "";
    rec.onstart = function () { setListeningUI(true); };
    rec.onresult = function (e) {
      var interim = "";
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t; else interim += t;
      }
      input.value = (finalText + interim).trim();
    };
    rec.onerror = function (e) {
      heardError = true;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        hint("Microphone is blocked. Allow it in your browser and try again.");
      } else if (e.error === "no-speech") {
        hint("I didn't hear anything. Tap the mic and try again.");
      } else if (e.error === "audio-capture") {
        hint("No microphone found. You can type instead.");
      } else if (e.error !== "aborted") {
        hint("Voice input isn't available right now. You can type instead.");
      }
    };
    rec.onend = function () {
      setListeningUI(false);
      var q = input.value.trim();
      if (discard || heardError || !q) { if (discard) input.value = ""; return; }
      input.value = "";
      voiceTurn = true;
      ask(q);
    };
    try { rec.start(); } catch (e) { setListeningUI(false); }
  }

  function stopListening(cancel) {
    if (!rec || !listening) return;
    discard = !!cancel;
    try { rec.stop(); } catch (e) {}
  }

  /* ---------- panel ---------- */
  function openPanel() {
    panel.classList.add("open");
    fab.setAttribute("aria-expanded", "true");
    if (!msgs.children.length) {
      addMsg(
        "Hi! I'm Maryam's AI twin. Ask me about her experience, projects, skills or goals" +
          (canListen ? ", by typing or with the mic" : "") + ".",
        "bot"
      );
    }
    setTimeout(function () { input.focus(); }, 50);
  }
  function closePanel() {
    stopListening(true);
    stopSpeaking();
    panel.classList.remove("open");
    fab.setAttribute("aria-expanded", "false");
  }

  /* ---------- ask the backend ---------- */
  async function ask(question) {
    if (busy) return;
        if (isResumeRequest(question)) {
      chips.style.display = "none";
      stopSpeaking();
      var spoken = voiceTurn || speakOn;
      voiceTurn = false;
      addMsg(question, "user");
      var card = addMsg("Here's Maryam's resume. You can download it as a PDF:", "bot", "typing");
      var dl = document.createElement("a");
      dl.className = "aiw-dl";
      dl.href = RESUME_URL;
      dl.download = "Maryam_Arif_Resume.pdf";
      dl.textContent = "Download resume (PDF)";
      card.appendChild(document.createElement("br"));
      card.appendChild(dl);
      msgs.scrollTop = msgs.scrollHeight;
      if (canSpeak && spoken) speak("Here is Maryam's resume. You can download it using the button.");
      return;
    }
    busy = true;
    sendBtn.disabled = true;
    if (micBtn) micBtn.disabled = true;
    chips.style.display = "none";
    stopSpeaking();
    var byVoice = voiceTurn;
    voiceTurn = false;
    addMsg(question, "user");
    var typing = addMsg("thinking...", "bot", "typing");

    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
    try {
      var res = await fetch(API_BASE + "/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question }),
        signal: controller.signal
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      var data = await res.json();
      typing.remove();
      var el = addMsg(data.answer || "I don't have enough information about that.", "bot");
      if (canSpeak && (speakOn || byVoice)) speak(el.textContent);
    } catch (err) {
      typing.remove();
      addMsg("Sorry, I couldn't get an answer right now. Please try again in a moment, or contact Maryam via LinkedIn or email.", "bot");
      console.error("Chat error:", err);
    } finally {
      clearTimeout(timer);
      busy = false;
      sendBtn.disabled = false;
      if (micBtn) micBtn.disabled = false;
      if (!byVoice) input.focus();
    }
  }

  /* ---------- events ---------- */
  fab.addEventListener("click", function () {
    panel.classList.contains("open") ? closePanel() : openPanel();
  });
  document.getElementById("aiw-close").addEventListener("click", closePanel);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && panel.classList.contains("open")) closePanel();
  });
  // Any element with data-open-chat opens the widget (e.g. the "Ask my AI" button in the hero).
    // Any element with data-ask="question" opens the chat and asks that question.
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-ask]");
    if (!t) return;
    e.preventDefault();
    openPanel();
    unlockSpeech();
    ask(t.getAttribute("data-ask"));
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-open-chat]");
    if (t) { e.preventDefault(); openPanel(); }
  });
  chips.querySelectorAll("button").forEach(function (b) {
    b.addEventListener("click", function () { unlockSpeech(); ask(b.textContent); });
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = input.value.trim();
    if (!q) return;
    input.value = "";
    unlockSpeech();
    ask(q);
  });
  if (micBtn) {
    micBtn.addEventListener("click", function () {
      if (listening) stopListening(false); // tap again = stop and send what was heard
      else startListening();
    });
  }
  if (speakBtn) {
    speakBtn.addEventListener("click", function () {
      speakOn = !speakOn;
      speakBtn.setAttribute("aria-pressed", speakOn ? "true" : "false");
      if (speakOn) unlockSpeech(); else stopSpeaking();
    });
  }
  window.addEventListener("beforeunload", function () { stopSpeaking(); });
})();
/* Animated demo chat in the hero card */
(function () {
  var box = document.getElementById("demo");
  if (!box) return;
  var userRow = document.getElementById("d-user"), userT = document.getElementById("d-user-t");
  var botRow = document.getElementById("d-bot"), botT = document.getElementById("d-bot-t");

  // Keep these in sync with what the real bot says (extra_info.txt and resume).
  var scenes = [
    { q: "Has Maryam published any article?",
      a: "Yes. On Medium she wrote “Beyond Basic RAG: Building Cortex”, about turning a basic RAG pipeline into an agentic system with reranking, guardrails and RAGAS evaluation." },
    { q: "Tell me about Cortex.",
      a: "Cortex is her agentic RAG assistant. Every answer is grounded in the user’s own documents with inline citations, using hybrid search, reranking and a self-correcting retry loop. It scored 1.00 faithfulness on RAGAS." },
    { q: "Where does she work now?",
      a: "Maryam is an AI/ML Technical Trainee at Invozone, learning machine learning and deep learning alongside her backend and AI-integration experience." },
    { q: "Is she open to opportunities?",
      a: "Yes, she is open to AI/ML engineering roles and projects. You can reach her through LinkedIn or email." },
    { q: "Tell me about FinSight AI.",
      a: "FinSight AI 2.0 is her agentic financial assistant. It routes questions to SQL, RAG, Hybrid or Clarify, runs validated read-only SQL on DuckDB, and reached 95% routing accuracy on a 60-question benchmark." }
  ];

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    userT.textContent = scenes[0].q; botT.textContent = scenes[0].a;
    userRow.classList.add("on"); botRow.classList.add("on");
    return;
  }

  var visible = true;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(box);
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function whenVisible() { while (!visible || document.hidden) await sleep(300); }
  async function type(el, text, speed) {
    el.classList.add("typing");
    for (var k = 1; k <= text.length; k++) {
      await whenVisible();
      el.textContent = text.slice(0, k);
      await sleep(speed);
    }
    el.classList.remove("typing");
  }

  async function play() {
    var n = 0;
    while (true) {
      var s = scenes[n % scenes.length]; n++;
      userRow.classList.remove("on"); botRow.classList.remove("on");
      await sleep(450);
      userT.textContent = ""; botT.textContent = ""; botT.className = "";
      userRow.classList.add("on");
      await type(userT, s.q, 38);
      await sleep(350);
      botRow.classList.add("on");
      botT.className = "think"; botT.textContent = "thinking...";
      await sleep(900);
      botT.className = ""; botT.textContent = "";
      await type(botT, s.a, 16);
      await sleep(3200);
    }
  }
  play();
})();