const norm = s => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
// typed answers: contractions count the same as the full form ("doesn't" = "does not", "it's" = "it is")
const canon = s => norm(s).replace(/\bwon't\b/g, 'will not').replace(/\bcan't\b/g, 'can not').replace(/\bcannot\b/g, 'can not').replace(/\bshan't\b/g, 'shall not')
  .replace(/n't\b/g, ' not').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will').replace(/\bi'm\b/g, 'i am').replace(/'d\b/g, ' would')
  .replace(/\b(it|that|there|he|she|what|where|who|here)'s\b/g, '$1 is').replace(/\s+/g, ' ').trim();
document.querySelectorAll('.ex').forEach(ex => {
  const btn = ex.querySelector('button'), fb = ex.querySelector('.fb');
  if (!btn || ex.classList.contains('speak')) return;
  btn.addEventListener('click', () => {
    let ok, picked = true;
    if (ex.dataset.type === 'gap') {
      const v = norm(ex.querySelector('input').value);
      picked = v.length > 0;
      ok = JSON.parse(ex.dataset.answers).some(a => canon(a) === canon(v));
    } else {
      const c = ex.querySelector('input:checked');
      picked = !!c;
      ok = c && c.value === ex.dataset.answer;
    }
    fb.hidden = false;
    if (picked && ex.dataset.slug) { HWE.practised(ex.dataset.slug); HWE.paint(); }
    if (!picked) { fb.className = 'fb'; fb.textContent = 'Choose or type an answer first.'; return; }
    fb.className = 'fb ' + (ok ? 'ok' : 'no');
    fb.textContent = ok ? 'Correct! ' : 'Not quite. ';
    if (ex.dataset.explain) { const sm = document.createElement('small'); sm.textContent = ex.dataset.explain; fb.appendChild(sm); }
    // one try only: lock the question and show which option was right
    ex.querySelectorAll('input').forEach(i => i.disabled = true);
    btn.disabled = true;
    if (ex.dataset.type !== 'gap') ex.querySelectorAll('.opt').forEach(o => {
      const i = o.querySelector('input');
      if (i.value === ex.dataset.answer) o.classList.add('right'); else if (i.checked) o.classList.add('wrong');
    });
  });
});
document.querySelectorAll('[data-print]').forEach(b => b.addEventListener('click', () => window.print()));
(() => {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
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
  const canRecord = !!(navigator.mediaDevices && window.MediaRecorder);
  document.querySelectorAll('.ex.speak').forEach(ex => {
    const b = ex.querySelector('[data-sp]'), fb = ex.querySelector('.fb'), au = ex.querySelector('audio'), d = { p: ex.dataset.phrase };
    if (!canRecord && !SR) { b.outerHTML = '<small>Say your answer out loud, then open the example answer.</small>'; return; }
    let mr, sr, stream, text = '', on = false;
    const say = h => { fb.hidden = false; fb.className = 'fb'; fb.innerHTML = h; };
    function done() {
      b.textContent = '🎤 Answer again'; b.classList.remove('on'); on = false;
      if (!SR) { say('Listen to yourself, then open the example answer below and compare.'); return; }
      if (!norm(text)) { say('I couldn\'t hear any words. Check the microphone and try again.'); return; }
      const h = heardPhrase(d, text);
      HWE.practised(ex.dataset.slug); HWE.paint();
      if (h.m) { fb.hidden = false; fb.className = 'fb ok'; fb.innerHTML = '<b>Yes! You used it.</b> <small>You said: ' + esc(h.x).replace(esc(h.m), '<mark>' + esc(h.m) + '</mark>') + '</small><small>Now open the example answer and compare.</small>'; }
      else { fb.hidden = false; fb.className = 'fb no'; fb.innerHTML = '<b>I didn\'t hear “' + esc(d.p) + '”.</b> <small>You said: ' + esc(text) + '</small><small>Try again and use the phrase.</small>'; }
    }
    b.onclick = async () => {
      if (on) { if (mr && mr.state === 'recording') mr.stop(); if (sr) { sr.onend = done; try { sr.stop(); } catch (e) { done(); } } else done(); return; }
      text = ''; fb.hidden = true;
      try {
        if (canRecord) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks = [];
          mr = new MediaRecorder(stream); mr.ondataavailable = e => chunks.push(e.data);
          mr.onstop = () => { stream.getTracks().forEach(t => t.stop()); au.src = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType })); au.hidden = false; };
          mr.start();
        }
        if (SR) {
          sr = new SR(); sr.lang = /^en/i.test(navigator.language) ? navigator.language : 'en-US'; sr.continuous = true; sr.interimResults = true;
          sr.onresult = e => { text = [...e.results].map(r => r[0].transcript).join(' '); say('<small>I hear: ' + esc(text) + '</small>'); };
          sr.onerror = () => {}; sr.start();
        }
        on = true; b.textContent = '■ Stop'; b.classList.add('on');
      } catch (e) { say('No microphone, so say your answer out loud and compare with the example.'); }
    };
  });
})();
