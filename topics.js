(() => {
  const app = document.getElementById('sp');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const norm = s => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canMic = !!(SR && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const PREP = 60, LONG = 120;   // Part 2: one minute to prepare, speak for up to two
  let S, timer;
  function scene(pose, bubble, rest) {
    clearInterval(timer);
    app.innerHTML = '<div class="tk-stage"><img class="tk-st" src="img/st-' + pose + '.png" alt="Steventeacher"><div class="tk-bubble">' + bubble + '</div></div><div class="tk-panel">' + rest + '</div>';
  }
  function home() {
    scene('hello', '<b>Pick a topic.</b> I\'ll ask you three short questions, give you a cue card to talk about for one to two minutes, then ask three bigger questions.',
      '<div class="sp-topics">' + HWE_TOPICS.map((t, i) => '<button type="button" class="sp-topic" data-i="' + i + '">' + esc(t.topic) + '</button>').join('') + '</div>'
      + '<div class="tk-actions"><button class="btn" type="button" data-rand>Surprise me</button><a class="btn ghost" href="talk.html">Phrase practice instead</a></div>'
      + (canMic ? '<p class="tk-help">You\'ll need a microphone. Your browser turns your speech into text (Chrome uses Google\'s speech service for this). We never receive or store your audio.</p>'
                : '<p class="tk-help">This browser can\'t check speech, so you\'ll type your answers. For speaking practice, open this page in Chrome, Edge or Safari.</p>'));
    app.querySelectorAll('[data-i]').forEach(b => b.onclick = () => start(+b.dataset.i));
    app.querySelector('[data-rand]').onclick = () => start(Math.floor(Math.random() * HWE_TOPICS.length));
  }
  function start(i) {
    const t = HWE_TOPICS[i];
    S = { t, steps: t.part1.map(q => ({ part: 1, q })).concat([{ part: 2, q: t.part2.task, pts: t.part2.points }], t.part3.map(q => ({ part: 3, q }))), i: 0, turns: [] };
    step();
  }
  const label = s => ['', 'Part 1 · Short answers', 'Part 2 · Long turn', 'Part 3 · Discussion'][s.part];
  function cue(s) { return s.pts ? '<div class="tk-cue"><small>You should say:</small><ul>' + s.pts.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : ''; }
  function answerUI() {
    return (canMic ? '<div class="tk-actions"><button class="btn big" type="button" data-mic>🎤 Answer</button></div><button class="linkish" type="button" data-typeit>Can\'t talk right now? Type instead</button>' : '')
      + '<div class="tk-typing"' + (canMic ? ' hidden' : '') + '><textarea class="tk-type" rows="4" placeholder="Type your answer…" aria-label="Your answer"></textarea>'
      + '<div class="tk-actions"><button class="btn" type="button" data-send>Send</button></div></div>';
  }
  function wire(s) {
    const ta = app.querySelector('.tk-type');
    app.querySelector('[data-send]').onclick = () => { if (norm(ta.value)) feedback(s, { text: ta.value, typed: true }); else ta.focus(); };
    const mic = app.querySelector('[data-mic]'); if (mic) mic.onclick = () => listen(s);
    const ti = app.querySelector('[data-typeit]'); if (ti) ti.onclick = () => { app.querySelector('.tk-typing').hidden = false; ti.hidden = true; ta.focus(); };
  }
  function step() {
    const s = S.steps[S.i];
    if (s.part === 2) return prep(s);
    scene('ask', '<small>' + label(s) + ' · ' + esc(S.t.topic) + '</small>' + esc(s.q),
      '<p class="tk-help">' + (s.part === 1 ? 'Answer in 2–3 sentences: give a reason or an example.' : 'Give your opinion, explain why, and add an example. Aim for 30–60 seconds.') + '</p>' + answerUI());
    wire(s);
  }
  function prep(s) {
    let left = PREP;
    scene('listen', '<small>' + label(s) + ' · ' + esc(S.t.topic) + '</small>' + esc(s.q),
      cue(s) + '<p class="sp-clock">Prepare: <b>' + left + '</b> s</p><p class="tk-help">Make a few notes on paper: one or two words for each point. Then talk for 1–2 minutes.</p>'
      + '<div class="tk-actions"><button class="btn" type="button" data-go>I\'m ready</button></div>');
    const b = app.querySelector('.sp-clock b'), go = () => { clearInterval(timer); speak2(s); };
    app.querySelector('[data-go]').onclick = go;
    timer = setInterval(() => { left--; b.textContent = left; if (left <= 0) go(); }, 1000);
  }
  function speak2(s) {
    scene('ask', '<small>' + label(s) + '</small>Now talk for one to two minutes. I\'ll stop you at two minutes.', cue(s) + answerUI());
    wire(s);
  }
  async function listen(s) {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { scene('listen', 'I can\'t hear you: the microphone is blocked.', '<p class="tk-help">Allow the microphone for this site, then press Answer again.</p><div class="tk-actions"><button class="btn" type="button" data-again>Try again</button></div>'); app.querySelector('[data-again]').onclick = () => s.part === 2 ? speak2(s) : step(); return; }
    const T = { text: '', t0: performance.now(), pauses: [], spoke: 0 };
    scene('listen', '<small>I\'m listening…</small>' + esc(s.q), cue(s) + (s.part === 2 ? '<p class="sp-clock"><b>0:00</b> / 2:00</p>' : '') + '<p class="tk-heard" aria-live="polite"></p><p class="tk-meter"><span></span></p><div class="tk-actions"><button class="btn big on" type="button" data-stop>■ Stop</button></div>');
    const heard = app.querySelector('.tk-heard'), bar = app.querySelector('.tk-meter span'), clock = app.querySelector('.sp-clock b');
    // the mic level: speech vs silence every animation frame, noise floor learned as we go (same as Talk)
    const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(), buf = new Float32Array(1024);
    ac.createMediaStreamSource(stream).connect(an); an.fftSize = 2048;
    let floor = 0.01, last = null, quiet = null, live = true, stopped = false;
    (function tick() {
      if (!live) return;
      an.getFloatTimeDomainData(buf); let sum = 0; for (const x of buf) sum += x * x; const rms = Math.sqrt(sum / buf.length), now = performance.now();
      floor = Math.min(floor * 1.002 + 0.00001, Math.max(rms, 0.002));
      const talking = rms > Math.max(0.015, floor * 3);
      bar.style.width = Math.min(100, rms * 600) + '%';
      if (talking) { if (quiet !== null && last !== null && now - quiet >= 1500) T.pauses.push((now - quiet) / 1000); quiet = null; if (T.first == null) T.first = now; if (last !== null) T.spoke += Math.min(now - last, 100); last = now; T.last = now; }
      else if (quiet === null && last !== null) quiet = now;
      if (clock) { const el = Math.floor((now - T.t0) / 1000); clock.textContent = Math.floor(el / 60) + ':' + String(el % 60).padStart(2, '0'); if (el >= LONG) stop(); }
      requestAnimationFrame(tick);
    })();
    let kept = '', sr;
    const begin = () => {
      sr = new SR(); sr.lang = /^en/i.test(navigator.language) ? navigator.language : 'en-US'; sr.continuous = true; sr.interimResults = true;
      sr.onresult = e => { const now = [...e.results].map(r => r[0].transcript).join(' '); T.text = (kept + ' ' + now).trim(); heard.textContent = T.text; };
      sr.onerror = e => { T.err = e.error; };
      sr.onend = () => { if (live) { kept = T.text; try { begin(); } catch (e) {} } };
      sr.start();
    };
    begin();
    function stop() {
      if (stopped) return; stopped = true;
      live = false; T.secs = (performance.now() - T.t0) / 1000;
      const finish = () => { stream.getTracks().forEach(t => t.stop()); ac.close(); feedback(s, T); };
      sr.onend = finish;
      try { sr.stop(); } catch (e) { finish(); }
    }
    app.querySelector('[data-stop]').onclick = stop;
  }
  function feedback(s, T) {
    const words = norm(T.text).split(' ').filter(Boolean).length;
    if (!words) {
      const why = T.err === 'network' ? 'Your browser couldn\'t reach its speech service (a VPN or firewall can block it). Try without the VPN, or type your answer.'
        : T.spoke > 1500 ? 'I could hear you, but the words didn\'t come through. Try again, or type your answer.'
        : 'I couldn\'t hear you. Check the microphone is on and close to you, then try again.';
      scene('listen', 'Hmm, I didn\'t catch any words.', '<p class="tk-help">' + why + '</p><div class="tk-actions"><button class="btn" type="button" data-again>Try again</button></div>');
      app.querySelector('[data-again]').onclick = () => s.part === 2 ? speak2(s) : step(); return;
    }
    // what "long enough" means changes with the part: short answers, a 1–2 minute talk, a fuller opinion
    const aim = { 1: [15, 30], 2: [60, 120], 3: [30, 60] }[s.part], waim = { 1: [25, 50], 2: [100, 220], 3: [50, 100] }[s.part];
    const notes = []; let secs = 0, longP = 0, great;
    if (T.typed) {
      notes.push(words < waim[0] ? words + ' words. Aim for ' + waim[0] + '–' + waim[1] + ': add a reason or an example.' : 'Good length: ' + words + ' words.');
      great = words >= waim[0];
    } else {
      const span = T.first != null ? (T.last - T.first) / 1000 - T.pauses.reduce((a, x) => a + x, 0) : T.secs, wpm = Math.round(words / Math.max(1, span) * 60);
      longP = T.pauses.length; secs = Math.round(T.secs);
      const fmt = x => x >= 60 ? Math.floor(x / 60) + ' min ' + (x % 60) + ' s' : x + ' seconds';
      notes.push(secs < aim[0] ? 'You spoke for ' + fmt(secs) + '. Aim for ' + fmt(aim[0]) + ' to ' + fmt(aim[1]) + (s.part === 2 ? ': cover every point on the card, with an example for each.' : ': add a reason or an example.') : 'Good length: ' + fmt(secs) + '.');
      const many = s.part === 2 ? 5 : 3;
      notes.push(longP >= many ? 'You stopped ' + longP + ' times for a second or more. Keep the sentence going with “let me think…” or “what I mean is…”.' : longP ? 'Only ' + longP + ' long pause' + (longP > 1 ? 's' : '') + '. Nice and smooth.' : 'No long pauses. Very smooth!');
      notes.push('About ' + wpm + ' words a minute' + (wpm < 90 ? ': try to keep a steady flow.' : wpm > 190 ? ': a little fast; slow down so every word is clear.' : '.'));
      great = secs >= aim[0] && longP < many;
    }
    if (s.part === 2) notes.push('Did you cover all ' + s.pts.length + ' points? Look at the card again and check.');
    S.turns.push({ part: s.part, secs, words, pauses: longP });
    const last = S.i + 1 >= S.steps.length;
    scene(great ? 'great' : 'ask', great ? 'Great answer!' : 'Thanks! Here\'s my feedback.',
      '<p class="tk-said"><small>You said</small>' + esc(T.text) + '</p><ul class="tk-notes">' + notes.map(n => '<li>' + n + '</li>').join('') + '</ul>'
      + '<div class="tk-actions"><button class="btn" type="button" data-next>' + (last ? 'Finish' : 'Next') + '</button><button class="btn ghost" type="button" data-again>Try again</button></div>');
    app.querySelector('[data-again]').onclick = () => { S.turns.pop(); s.part === 2 ? speak2(s) : step(); };
    app.querySelector('[data-next]').onclick = () => { S.i++; last ? end() : step(); };
  }
  function end() {
    const t = S.turns, secs = t.reduce((a, x) => a + x.secs, 0), words = t.reduce((a, x) => a + x.words, 0), pauses = t.reduce((a, x) => a + x.pauses, 0);
    scene('great', '<b>Topic done: ' + esc(S.t.topic) + '!</b> One topic a day is a great habit before a speaking test.',
      '<div class="dr-stats"><span><b>' + t.length + '</b>answers</span><span><b>' + words + '</b>words</span>' + (secs ? '<span><b>' + Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') + '</b>talking</span><span><b>' + pauses + '</b>long pauses</span>' : '') + '</div>'
      + '<div class="tk-actions"><button class="btn" type="button" data-home>Another topic</button><a class="btn ghost" href="talk.html">Phrase practice</a></div>');
    app.querySelector('[data-home]').onclick = home;
  }
  home();
})();
