(() => {
  const app = document.getElementById('talk'), by = Object.fromEntries(HWE_DATA.map(d => [d.s, d]));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const norm = s => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  // irregular past forms, so "held him back" matches "hold (someone) back"
  const IRR = { hold: 'held', take: 'took taken', get: 'got gotten', give: 'gave given', make: 'made', go: 'went gone', come: 'came',
    keep: 'kept', bring: 'brought', catch: 'caught', run: 'ran', break: 'broke broken', fall: 'fell fallen', throw: 'threw thrown',
    sleep: 'slept', pay: 'paid', say: 'said', tell: 'told', find: 'found', see: 'saw seen', stand: 'stood', draw: 'drew drawn',
    drive: 'drove driven', sell: 'sold', think: 'thought', buy: 'bought', feel: 'felt', leave: 'left', lose: 'lost', meet: 'met',
    speak: 'spoke spoken', wear: 'wore worn', win: 'won', bite: 'bit bitten', blow: 'blew blown', fly: 'flew flown', hang: 'hung',
    hide: 'hid hidden', ride: 'rode ridden', shake: 'shook shaken', steal: 'stole stolen', swim: 'swam swum', tear: 'tore torn',
    sink: 'sank sunk', light: 'lit', lead: 'led', spend: 'spent', send: 'sent', build: 'built', teach: 'taught', fight: 'fought',
    do: 'did done does', be: 'is are was were been', have: 'has had', know: 'knew known', grow: 'grew grown', begin: 'began begun' };
  const FILL = "(?: [a-z']+){0,3}";
  function pattern(phrase) {
    const words = norm(phrase.replace(/\((someone|somebody|something|sb|sth)\)/gi, ' qslotq ').replace(/\(([^)]*)\)/g, '$1')).split(' ');
    const parts = words.map(w => {
      if (w === 'qslotq') return FILL;
      if (w === "one's" || w === 'your') return " (?:my|your|his|her|our|their|one's|its)";
      const forms = [w].concat((IRR[w] || '').split(' ').filter(Boolean));
      const stem = w.length > 3 ? w.replace(/e$/, '') : w;
      return ' (?:' + forms.concat([stem + "[a-z']*"]).join('|') + ')';
    });
    return new RegExp('(?:^| )' + parts.join('').replace(/^ /, '') + '(?: |$)');
  }
  // Did the spoken answer use the phrase, in any form? Contractions are opened up first ("it's down" = "it is down"),
  // and a note in brackets at the end of the phrase ("be down (website or network)") isn't required.
  function heardPhrase(d, text) {
    const x = norm(text).replace(/'s\b/g, ' is').replace(/'re\b/g, ' are').replace(/'m\b/g, ' am').replace(/n't\b/g, ' not').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will');
    for (const p of [d.p, d.p.replace(/\s*\([^)]*\)\s*$/, '')]) { const m = x.match(pattern(p)); if (m) return { x, m: m[0].trim() }; }
    return { x, m: '' };
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canMic = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const FOLLOW = ['Why do you think that is?', 'What happened next?', 'How did you feel about it?', 'Would you do the same thing again? Why?',
    'Can you give me another example?', 'Is that common where you live?', 'What would you tell a friend in the same situation?', 'Has your opinion changed over time?'];
  const N = 4;
  let S;
  function say(text) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text), v = speechSynthesis.getVoices().filter(v => /^en(-|_)/i.test(v.lang));
    u.voice = v.find(v => /en.(GB|US)/i.test(v.lang) && /natural|google|daniel|samantha|serena/i.test(v.name)) || v[0] || null;
    u.lang = (u.voice && u.voice.lang) || 'en-GB'; u.rate = .95; speechSynthesis.speak(u);
  }
  function scene(pose, bubble, rest) {
    app.innerHTML = '<div class="tk-stage"><img class="tk-st" src="img/st-' + pose + '.png" alt="Steventeacher"><div class="tk-bubble">' + bubble + '</div></div><div class="tk-panel">' + rest + '</div>';
  }
  // the question's cue card: stays on screen while they speak, so they don't have to remember it
  function card(d) {
    return S.follow ? '<p class="tk-help">Keep going: answer in 2–3 sentences.</p>'
      : (d.cu ? '<div class="tk-cue"><small>You should say:</small><ul>' + d.cu.map(x => '<li>' + x + '</li>').join('') + '</ul></div>' : '')
        + '<p class="tk-use">Try to use <b>' + esc(d.p) + '</b><small>' + esc(d.mean) + '</small></p>';
  }
  function home() {
    scene('hello', '<b>Hi, I\'m Steventeacher!</b> I\'ll write you ' + N + ' questions. Answer each one out loud in 2–3 sentences, and try to use the phrase I give you.',
      (SR && canMic ? '<div class="tk-actions"><button class="btn big" type="button" data-start>Start talking</button></div><p class="tk-help">You\'ll need a microphone. Your browser turns your speech into text (Chrome uses Google\'s speech service for this). We never receive or store your audio.</p>'
                    : '<div class="tk-actions"><button class="btn big" type="button" data-start>Start</button></div><p class="tk-help">This browser can\'t check speech, so you\'ll type your answers. For speaking practice, open this page in Chrome, Edge or Safari.</p>')
      + '<p class="tk-help">Getting ready for a speaking test? Try <a href="speaking.html">Speaking topics</a>: IELTS-style Part 1, 2 and 3 questions.</p>');
    const b = app.querySelector('[data-start]'); if (b) b.onclick = start;
  }
  function start() {
    const p = HWE.all(), seen = shuffle(Object.keys(p).filter(s => by[s] && by[s].q)), fresh = shuffle(HWE_DATA.filter(d => !p[d.s] && d.q).map(d => d.s));
    const order = seen.concat(fresh).sort((a, b) => !!by[b].cu - !!by[a].cu);   // phrases with a cue card first
    S = { picks: order.slice(0, N).map(s => by[s]), i: 0, follow: false, turns: [], used: 0 };
    ask();
  }
  function ask() {
    const d = S.picks[S.i], q = S.follow ? shuffle(FOLLOW.slice())[0] : d.q;
    S.q = q;
    scene('ask', (S.follow ? '' : '<small>Question ' + (S.i + 1) + ' of ' + N + '</small>') + esc(q), card(d)
      + (SR && canMic ? '<div class="tk-actions"><button class="btn big" type="button" data-mic>🎤 Answer</button></div><button class="linkish" type="button" data-typeit>Can\'t talk right now? Type instead</button>' : '')
      + '<div class="tk-typing"' + (SR && canMic ? ' hidden' : '') + '><textarea class="tk-type" rows="4" placeholder="Type your answer…" aria-label="Your answer"></textarea>'
      + '<div class="tk-actions"><button class="btn" type="button" data-send>Send</button></div></div>');
    const ta = app.querySelector('.tk-type');
    app.querySelector('[data-send]').onclick = () => { if (norm(ta.value)) feedback(d, { text: ta.value, typed: true }); else ta.focus(); };
    const mic = app.querySelector('[data-mic]'); if (mic) mic.onclick = listen;
    const ti = app.querySelector('[data-typeit]'); if (ti) ti.onclick = () => { app.querySelector('.tk-typing').hidden = false; ti.hidden = true; ta.focus(); };
  }
  async function listen() {
    speechSynthesis && speechSynthesis.cancel();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { scene('listen', 'I can\'t hear you: the microphone is blocked.', '<p class="tk-help">Allow the microphone for this site, then press Answer again.</p><div class="tk-actions"><button class="btn" type="button" data-again>Try again</button></div>'); app.querySelector('[data-again]').onclick = ask; return; }
    const d = S.picks[S.i], T = { text: '', t0: performance.now(), pauses: [], spoke: 0 };
    scene('listen', '<small>I\'m listening…</small>' + esc(S.q), card(d) + '<p class="tk-heard" aria-live="polite"></p><p class="tk-meter"><span></span></p><div class="tk-actions"><button class="btn big on" type="button" data-stop>■ Stop</button></div>');
    const heard = app.querySelector('.tk-heard'), bar = app.querySelector('.tk-meter span');
    // the mic level: speech vs silence every animation frame, noise floor learned as we go
    const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(), buf = new Float32Array(1024);
    ac.createMediaStreamSource(stream).connect(an); an.fftSize = 2048;
    let floor = 0.01, last = null, quiet = null, live = true;
    (function tick() {
      if (!live) return;
      an.getFloatTimeDomainData(buf); let sum = 0; for (const x of buf) sum += x * x; const rms = Math.sqrt(sum / buf.length), now = performance.now();
      floor = Math.min(floor * 1.002 + 0.00001, Math.max(rms, 0.002));
      const talking = rms > Math.max(0.015, floor * 3);
      bar.style.width = Math.min(100, rms * 600) + '%';
      if (talking) { if (quiet !== null && last !== null && now - quiet >= 1500) T.pauses.push((now - quiet) / 1000); quiet = null; if (T.first == null) T.first = now; if (last !== null) T.spoke += Math.min(now - last, 100); last = now; T.last = now; }
      else if (quiet === null && last !== null) quiet = now;
      requestAnimationFrame(tick);
    })();
    let kept = '', sr;
    const begin = () => {
      sr = new SR(); sr.lang = /^en/i.test(navigator.language) ? navigator.language : 'en-US'; sr.continuous = true; sr.interimResults = true;
      sr.onresult = e => { const now = [...e.results].map(r => r[0].transcript).join(' '); T.text = (kept + ' ' + now).trim(); heard.textContent = T.text; };
      sr.onerror = e => { T.err = e.error; if (e.error === 'not-allowed' || e.error === 'service-not-allowed') heard.textContent = 'Speech checking is blocked in this browser.'; };
      sr.onend = () => { if (live) { kept = T.text; try { begin(); } catch (e) {} } };
      sr.start();
    };
    begin();
    app.querySelector('[data-stop]').onclick = () => {
      live = false; T.secs = (performance.now() - T.t0) / 1000;
      const finish = () => { stream.getTracks().forEach(t => t.stop()); ac.close(); feedback(d, T); };
      sr.onend = finish;
      try { sr.stop(); } catch (e) { finish(); }
    };
  }
  function feedback(d, T) {
    const words = norm(T.text).split(' ').filter(Boolean).length;
    if (!words) {
      const why = T.err === 'network' ? 'Your browser couldn\'t reach its speech service (a VPN or firewall can block it). Try without the VPN, or type your answer.'
        : T.err === 'not-allowed' || T.err === 'service-not-allowed' ? 'Speech checking is blocked: allow the microphone for this site, or type your answer.'
        : T.spoke > 1500 ? 'I could hear you, but the words didn\'t come through. Try again, or type your answer.'
        : 'I couldn\'t hear you. Check the microphone is on and close to you, then try again.';
      scene('listen', 'Hmm, I didn\'t catch any words.', '<p class="tk-help">' + why + '</p><div class="tk-actions"><button class="btn" type="button" data-again>Try again</button></div>');
      app.querySelector('[data-again]').onclick = ask; return;
    }
    const h = S.follow ? { x: norm(T.text), m: '' } : heardPhrase(d, T.text);
    const notes = [];
    if (!S.follow) notes.push(h.m ? '✓ You used <b>' + esc(d.p) + '</b>.' : '✗ You didn\'t use <b>' + esc(d.p) + '</b> this time. It could go like this: <i>' + esc(d.mo) + '</i>');
    let secs = 0, longP = 0, great;
    if (T.typed) {
      const sent = T.text.split(/[.!?]+/).filter(x => x.trim().split(/\s+/).length >= 3).length;
      notes.push(words < 20 ? words + ' words. Aim for 25–40: add a reason or an example.' : 'Good length: ' + words + ' words.');
      notes.push(sent < 2 ? 'That\'s one sentence. Add a second one: why, or what happened next?' : sent + ' sentences. Nice.');
      great = (S.follow || h.m) && words >= 20 && sent >= 2;
    } else {
      // speaking time = first sound to last sound, minus the long pauses (the gaps between syllables count as speaking)
      const span = T.first != null ? (T.last - T.first) / 1000 - T.pauses.reduce((a, x) => a + x, 0) : T.secs, wpm = Math.round(words / Math.max(1, span) * 60);
      longP = T.pauses.length; secs = Math.round(T.secs);
      notes.push(secs < 15 ? 'You spoke for ' + secs + ' seconds. Aim for 20–30: add a reason or an example.' : 'Good length: ' + secs + ' seconds.');
      notes.push(longP >= 3 ? 'You stopped ' + longP + ' times for a second or more. Keep the sentence going with “let me think…” or “what I mean is…”.' : longP ? 'Only ' + longP + ' long pause' + (longP > 1 ? 's' : '') + '. Nice and smooth.' : 'No long pauses. Very smooth!');
      notes.push('About ' + wpm + ' words a minute' + (wpm < 90 ? ': try to keep a steady flow.' : wpm > 190 ? ': a little fast; slow down so every word is clear.' : '.'));
      great = (S.follow || h.m) && secs >= 15 && longP < 3;
    }
    S.turns.push({ secs, words, pauses: longP, used: !!h.m, follow: S.follow });
    if (h.m) { S.used++; HWE.grade(d.s, true); } else if (!S.follow) HWE.practised(d.s);
    // show what they wrote, as written, with the phrase marked (found again in the original text, any case or punctuation)
    let said = esc(T.text);
    if (h.m) {
      const rx = new RegExp(h.m.split(' ').map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]")).join("[\\s,'’-]+"), 'i'), m = T.text.match(rx);
      said = m ? esc(T.text.slice(0, m.index)) + '<mark>' + esc(m[0]) + '</mark>' + esc(T.text.slice(m.index + m[0].length)) : esc(h.x).replace(esc(h.m), '<mark>' + esc(h.m) + '</mark>');
    }
    scene(great ? 'great' : 'ask', great ? 'Great answer!' : 'Thanks! Here\'s my feedback.',
      '<p class="tk-said"><small>You said</small>' + said + '</p><ul class="tk-notes">' + notes.map(n => '<li>' + n + '</li>').join('') + '</ul>'
      + '<div class="tk-actions"><button class="btn" type="button" data-next>' + (S.follow && S.i + 1 >= N ? 'Finish' : 'Next') + '</button><button class="btn ghost" type="button" data-again>Try again</button>'
      + (S.follow ? '' : '<button class="btn ghost" type="button" data-ex>See an example</button>') + '</div><p class="tk-ex" hidden></p>');
    app.querySelector('[data-again]').onclick = () => { S.turns.pop(); if (h.m) S.used--; ask(); };
    const ex = app.querySelector('[data-ex]'); if (ex) ex.onclick = () => { const p = app.querySelector('.tk-ex'); p.hidden = false; p.innerHTML = '<small>Example</small>' + esc(d.mo); ex.hidden = true; };
    app.querySelector('[data-next]').onclick = () => {
      if (!S.follow) S.follow = true; else { S.follow = false; S.i++; }
      S.i < N ? ask() : end();
    };
  }
  function end() {
    const t = S.turns, secs = t.reduce((a, x) => a + x.secs, 0), words = t.reduce((a, x) => a + x.words, 0), pauses = t.reduce((a, x) => a + x.pauses, 0);
    HWE.paint && HWE.paint();
    scene('great', '<b>That was fun! See you tomorrow.</b> Talking a little every day is the fastest way to get fluent.',
      '<div class="dr-stats"><span><b>' + t.length + '</b>answers</span><span><b>' + words + '</b>words</span><span><b>' + S.used + '/' + N + '</b>phrases used</span>' + (secs ? '<span><b>' + Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') + '</b>talking</span><span><b>' + pauses + '</b>long pauses</span>' : '') + '</div>'
      + '<ul class="tk-notes">' + S.picks.map(d => '<li><a href="phrase/' + d.s + '.html">' + esc(d.p) + '</a></li>').join('') + '</ul>'
      + '<div class="tk-actions"><button class="btn" type="button" data-start>Talk again</button><a class="btn ghost" href="drill.html">Drills</a></div>');
    app.querySelector('[data-start]').onclick = start;
  }
  if ('speechSynthesis' in window) speechSynthesis.getVoices();
  home();
})();
