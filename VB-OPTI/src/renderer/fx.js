// Animations de l'interface : entrée des pages en cascade, apparition au défilement, compteur du score, effet d'onde, mesure de fluidité.
// N'ajoute que du visuel : aucune action sur le PC.
(() => {
  const page = document.getElementById('page');
  let dernier = 0, derniereId = '', fin;
  const actif = () => { const a = document.querySelector('#nav a.on'); return a ? a.dataset.p : ''; };
  const GRILLES = /^(g2|g2b|g3|gj)$/;

  // 1) Apparition au défilement : les blocs situés sous l'écran arrivent en glissant quand on les atteint
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vu'); io.unobserve(e.target); } }), { root: page, threshold: 0.06, rootMargin: '0px 0px -5% 0px' });
  const prep = el => {
    if (!(el instanceof Element) || el.classList.contains('rv') || el.classList.contains('sk') || !el.classList.contains('card')) return;
    if (el.getBoundingClientRect().top > innerHeight - 30) { el.classList.add('rv'); io.observe(el); }
  };
  const prepTout = () => page.querySelectorAll(':scope > .card, :scope > .g2 > .card, :scope > .g2b > .card, :scope > .g3 > .card, :scope > .gj > .card').forEach(prep);

  // 2) Entrée en cascade : chaque bloc reçoit un numéro, le CSS décale son apparition
  const anim = () => {
    if (!page.firstElementChild || page.firstElementChild.classList.contains('sk')) return; // squelette : on attend le vrai contenu
    const id = actif(), now = Date.now();
    if (id === derniereId && now - dernier < 800) return; // évite de rejouer en boucle si la page se rafraîchit
    if (id !== derniereId) page.scrollTo({ top: 0, behavior: 'instant' });
    derniereId = id; dernier = now;
    let i = 0;
    for (const el of page.children) {
      if (GRILLES.test(el.className.split(' ')[0])) for (const c of el.children) { c.classList.add('fxi'); c.style.setProperty('--i', Math.min(i++, 9)); }
      else { el.classList.add('fxi'); el.style.setProperty('--i', Math.min(i++, 9)); }
    }
    page.classList.add('in'); clearTimeout(fin); fin = setTimeout(() => page.classList.remove('in'), 1200);
    sweep();
    score(); prepTout();
  };
  // Ligne de lumière qui balaie la zone de la page à chaque changement de page
  const sl = document.createElement('div'); sl.id = 'sl'; document.getElementById('app').appendChild(sl);
  const sweep = () => { const r = page.getBoundingClientRect(), a = document.getElementById('app').getBoundingClientRect(); sl.style.left = (r.left - a.left) + 'px'; sl.style.width = r.width + 'px'; sl.classList.remove('go'); void sl.offsetWidth; sl.classList.add('go'); };
  new MutationObserver(m => { anim(); m.forEach(r => r.addedNodes.forEach(prep)); }).observe(page, { childList: true });
  anim();

  // 3) Score : le chiffre monte, l'anneau se remplit et prend la couleur du résultat
  function score() {
    const s = page.querySelector('.sc'); if (!s || s.dataset.fx) return; s.dataset.fx = 1;
    const t = s.firstChild; if (!t || t.nodeType !== 3) return;
    const cible = parseInt(t.nodeValue, 10); if (isNaN(cible)) return;
    const T = cible >= 75 ? ['#ffffff', '#b9f3d5', '#4fd99a'] : cible >= 60 ? ['#fff6df', '#ffdf9a', '#ffb84d'] : ['#ffe3e6', '#ffa3ad', '#ff5c6c'];
    s.style.setProperty('--r1', T[0]); s.style.setProperty('--r2', T[1]); s.style.setProperty('--r3', T[2]); s.style.setProperty('--ring', T[2]);
    requestAnimationFrame(() => s.style.setProperty('--p', Math.max(0, Math.min(100, cible))));
    setTimeout(() => { try { if (s.isConnected && Math.round(parseFloat(getComputedStyle(s).getPropertyValue('--p')) || 0) !== Math.max(0, Math.min(100, cible))) { s.style.transition = 'none'; s.style.setProperty('--p', Math.max(0, Math.min(100, cible))); } } catch {} }, 1500);
    const t0 = performance.now(), d = 900;
    const f = n => { const k = Math.min(1, (n - t0) / d); t.nodeValue = Math.round(cible * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }

  // 4) Effet d'onde au clic sur les gros boutons
  document.addEventListener('mousedown', e => {
    const b = e.target.closest('button.b1,button.b2'); if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, s = document.createElement('span');
    s.className = 'rp'; s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.appendChild(s); setTimeout(() => s.remove(), 650);
  });

  // 5) Barre de progression du défilement + bouton « retour en haut »
  const sp = document.createElement('div'); sp.id = 'sp'; document.getElementById('app').appendChild(sp);
  const up = document.createElement('button'); up.id = 'up'; up.textContent = '↑'; up.title = 'Retour en haut'; up.onclick = () => page.scrollTo({ top: 0, behavior: 'smooth' }); document.body.appendChild(up);
  let att = false;
  page.addEventListener('scroll', () => { if (att) return; att = true; requestAnimationFrame(() => { att = false;
    const max = page.scrollHeight - page.clientHeight, p = max > 0 ? page.scrollTop / max : 0;
    sp.style.transform = `scaleX(${p})`; sp.style.opacity = max > 30 && page.scrollTop > 4 ? 1 : 0; up.classList.toggle('on', page.scrollTop > 400); }); }, { passive: true });

  // 6) Mesure de fluidité : combien d'images par seconde l'interface affiche vraiment (plafonné par la fréquence de ton écran)
  const m = document.getElementById('fpsm');
  const mesure = () => new Promise(r => { let n = 0; const t0 = performance.now(); const f = t => { n++; if (t - t0 < 500) requestAnimationFrame(f); else r(Math.round(n * 1000 / (t - t0))); }; requestAnimationFrame(f); });
  window.vbFluidite = async () => { const v = await mesure(); if (m) m.innerHTML = `<b>${v}</b> FPS`; return v; };
  setTimeout(window.vbFluidite, 1500); setInterval(() => { if (!document.hidden && !document.documentElement.classList.contains('enjeu')) window.vbFluidite(); }, 12000); // mesure rare, jamais en arrière-plan ni en jeu

  // 7) Indicateur du menu qui glisse vers la page choisie + entrée en cascade du menu
  const nav = document.getElementById('nav');
  const nv = document.createElement('div'); nv.id = 'nv'; nav.appendChild(nv);
  let nvT = 0;
  const placer = () => { if (!nav.contains(nv)) nav.appendChild(nv); const a = nav.querySelector('a.on'); if (!a || !a.offsetHeight) { nv.style.opacity = 0; return; }
    const y = a.offsetTop + a.offsetHeight * 0.22, h = a.offsetHeight * 0.56; nv.style.height = h + 'px'; nv.style.transform = `translateY(${y}px)`; nv.style.opacity = 1; };
  new MutationObserver(() => { cancelAnimationFrame(nvT); nvT = requestAnimationFrame(placer); }).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
  nav.addEventListener('transitionend', e => { if (e.target === nav) placer(); });
  const cascadeMenu = () => { let n = 0; nav.querySelectorAll('.ppm,h4,a').forEach(e => e.style.setProperty('--n', Math.min(n++, 24))); nav.classList.add('go'); setTimeout(() => nav.classList.remove('go'), 1300); placer(); };
  setTimeout(cascadeMenu, 30);

  // 8) Lueur qui suit la souris sur le bloc survolé (une seule mise à jour par image affichée)
  let cible = null, mx = 0, my = 0, att2 = false;
  page.addEventListener('pointermove', e => { const c = e.target.closest && e.target.closest('.card'); if (!c) return; cible = c; mx = e.clientX; my = e.clientY;
    if (att2) return; att2 = true; requestAnimationFrame(() => { att2 = false; if (!cible) return; const r = cible.getBoundingClientRect(); cible.style.setProperty('--mx', (mx - r.left) + 'px'); cible.style.setProperty('--my', (my - r.top) + 'px'); }); }, { passive: true });

  // 9) Économie : on met toutes les animations en pause quand la fenêtre est cachée / réduite
  const pauseAuto = () => document.documentElement.classList.toggle('pause', document.hidden);
  document.addEventListener('visibilitychange', pauseAuto); pauseAuto();
})();
