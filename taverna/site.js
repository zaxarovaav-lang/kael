{
  const KEY = 'kael-taverna-key';
  const store = {
    get(k){ try { return localStorage.getItem(k) } catch(e){ return null } },
    set(k,v){ try { localStorage.setItem(k,v) } catch(e){} }
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // nav
  const nav = document.getElementById('nav');
  const onScroll = () => { if (nav) nav.classList.toggle('solid', scrollY > 60); drawVine(); };

  // reveal
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { threshold: .1, rootMargin: '0px 0px -40px 0px' });
  const watch = root => root.querySelectorAll('.rv:not(.in)').forEach(el => io.observe(el));
  watch(document);

  // vine
  const svg = document.getElementById('vine'), path = document.getElementById('vpath'), head = document.getElementById('vhead');
  let plen = 0;
  function buildVine(){
    if (!svg) return;
    const w = svg.clientWidth, h = svg.clientHeight, mid = w/2, amp = w*.3, n = 6;
    let d = `M${mid} 0`;
    for (let i=0;i<n;i++){ const y0=h*i/n, y1=h*(i+1)/n, s=i%2?1:-1; d += ` C${mid+s*amp} ${y0+(y1-y0)*.3},${mid+s*amp} ${y0+(y1-y0)*.7},${mid} ${y1}`; }
    path.setAttribute('d', d); plen = path.getTotalLength(); path.style.strokeDasharray = plen; drawVine();
  }
  function drawVine(){
    if (!plen) return;
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = Math.min(1, Math.max(0, max > 0 ? scrollY/max : 0));
    path.style.strokeDashoffset = plen*(1-p);
    const pt = path.getPointAtLength(plen*p), pt2 = path.getPointAtLength(Math.max(0, plen*p-6));
    const ang = Math.atan2(pt.y-pt2.y, pt.x-pt2.x)*180/Math.PI;
    head.setAttribute('transform', `translate(${pt.x},${Math.max(6,pt.y)}) rotate(${ang-90})`);
  }
  if (svg){ const ro = new ResizeObserver(buildVine); ro.observe(svg); }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // lantern glow + fireflies
  const glow = document.getElementById('glow'), cv = document.getElementById('sparks');
  if (glow && cv && matchMedia('(hover: hover)').matches){
    const ctx = cv.getContext('2d'); let parts = [], run = false, dpr = 1;
    const size = () => { dpr = Math.min(2, devicePixelRatio||1); cv.width = innerWidth*dpr; cv.height = innerHeight*dpr; };
    size(); addEventListener('resize', size);
    const cols = ['255,226,160','224,181,106','190,225,150','255,240,200'];
    const tick = () => {
      ctx.clearRect(0,0,cv.width,cv.height);
      parts = parts.filter(p => p.l > 0);
      for (const p of parts){
        p.t += .08; p.x += p.vx + Math.sin(p.t)*.35; p.y += p.vy; p.vy -= .006; p.l -= 1;
        const a = Math.max(0, p.l/p.m) * (.6 + .4*Math.sin(p.t*2));
        ctx.beginPath(); ctx.fillStyle = `rgba(${p.c},${a})`; ctx.shadowColor = `rgba(${p.c},${a})`; ctx.shadowBlur = 10*dpr;
        ctx.arc(p.x*dpr, p.y*dpr, p.r*dpr, 0, Math.PI*2); ctx.fill();
      }
      if (parts.length) requestAnimationFrame(tick); else run = false;
    };
    let lx = 0, ly = 0;
    addEventListener('pointermove', e => {
      glow.style.setProperty('--x', e.clientX+'px'); glow.style.setProperty('--y', e.clientY+'px');
      if (reduce) return;
      const dist = Math.hypot(e.clientX-lx, e.clientY-ly); lx = e.clientX; ly = e.clientY;
      if (Math.random() < Math.min(.9, dist/30)){
        const m = 70+Math.random()*60;
        parts.push({ x:e.clientX+(Math.random()-.5)*14, y:e.clientY+(Math.random()-.5)*14, vx:(Math.random()-.5)*.6, vy:-.15-Math.random()*.35, r:1+Math.random()*1.6, l:m, m, t:Math.random()*6, c:cols[Math.random()*cols.length|0] });
      }
      if (parts.length > 160) parts.splice(0, parts.length-160);
      if (!run){ run = true; requestAnimationFrame(tick); }
    }, { passive: true });
  }

  // ---------- locks ----------
  const norm = s => s.toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/g,' ').trim();
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function decrypt(sealed, pass){
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', enc.encode(norm(pass)), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name:'PBKDF2', salt:b64(sealed.salt), iterations:sealed.iter, hash:'SHA-256' }, base, { name:'AES-GCM', length:256 }, false, ['decrypt']);
    const buf = await crypto.subtle.decrypt({ name:'AES-GCM', iv:b64(sealed.iv) }, key, b64(sealed.data));
    return new TextDecoder().decode(buf);
  }

  const sealedEl = document.getElementById('sealed');
  const getKeys = () => { try { return JSON.parse(store.get(KEY+'s') || '[]') } catch(e){ return [] } };
  const addKey = k => { const ks = getKeys(); if (!ks.includes(k)) { ks.push(k); store.set(KEY+'s', JSON.stringify(ks)); } };
  async function tryAll(blobs, keys){
    for (const k of keys) for (const s of blobs) { try { return await decrypt(s, k); } catch(e){} }
    throw new Error('no key');
  }
  if (sealedEl){
    let blobs = JSON.parse(sealedEl.textContent); if (!Array.isArray(blobs)) blobs = [blobs];
    const page = document.body.dataset.page;
    const lock = document.getElementById('lock'), content = document.getElementById('content');
    const form = document.getElementById('lockform'), input = document.getElementById('pass'), err = document.getElementById('err');
    const open = html => {
      content.innerHTML = html; content.hidden = false; lock.hidden = true;
      store.set('kael-taverna-read-'+page, '1');
      watch(content); buildVine(); bindZoom(content);
    };
    const saved = getKeys();
    if (saved.length) tryAll(blobs, saved).then(open).catch(() => { lock.hidden = false; });
    else lock.hidden = false;
    form.addEventListener('submit', async e => {
      e.preventDefault(); err.textContent = '';
      try { const html = await tryAll(blobs, [input.value]); addKey(input.value); open(html); scrollTo({ top: 0 }); }
      catch(x){ err.textContent = 'Не тот ключ. Каэл ухмыляется и прячет дверь за спину.'; form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); }
    });
  }

  // click art to view fullscreen
  function bindZoom(root){ root.querySelectorAll('.phead .fig.photo img, .wideimg img, .floatr img, .cfig img').forEach(img => {
    if (img.dataset.zoom) return; img.dataset.zoom = '1';
    img.style.cursor = 'zoom-in';
    img.addEventListener('click', () => {
      const z = document.createElement('div'); z.className = 'zoom'; z.tabIndex = -1;
      const i = document.createElement('img'); i.src = img.src; i.alt = img.alt; z.appendChild(i);
      const close = () => { z.remove(); removeEventListener('keydown', esc); };
      const esc = e => { if (e.key === 'Escape') close(); };
      z.addEventListener('click', close); addEventListener('keydown', esc);
      document.body.appendChild(z); z.focus();
    });
  }); }
  bindZoom(document);

  // tavern page: door states and the finale card
  const doors = document.querySelectorAll('.door[data-page]');
  if (doors.length){
    let read = 0;
    doors.forEach(d => {
      const r = store.get('kael-taverna-read-'+d.dataset.page);
      if (r) read++;
      d.classList.toggle('locked', !r);
      d.querySelector('.state').textContent = r ? 'Прочитано' : 'Каэл расскажет позже';
    });
    const fin = document.getElementById('finale-state'), finBtn = document.getElementById('finale-go'), finSkip = document.getElementById('finale-skip');
    if (fin){
      if (read >= doors.length){ fin.textContent = 'Вы заглянули к каждому. Теперь можно и попрощаться.'; finSkip.hidden = true; finBtn.hidden = false; }
      else { fin.textContent = `Сначала загляните к каждому: прочитано ${read} из ${doors.length}.`; finBtn.hidden = true; finSkip.hidden = false; }
    }
  }
}
