/* ============================================================
   Moteur de motion · UNSA Indigo · v2
   Une seule boucle d'animation. Tout passe par le compositeur.
   ============================================================ */
(function () {
  /* ============================================================
     Mesure · un appel court, sans blocage, sans cookie
     ============================================================ */
  function ev(type) {
    try {
      var d = JSON.stringify({ type: type, chemin: location.pathname });
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/ev', new Blob([d], { type: 'application/json' }));
      } else {
        fetch('/api/ev', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: d, keepalive: true }).catch(function () {});
      }
    } catch (e) {}
  }
  window.unsaEv = ev;

  'use strict';

  var doux = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var html = document.documentElement;
  var body = document.body;
  var accueil = /\/(index\.html)?$/.test(location.pathname);

  /* ============================================================
     Préchargeur · accueil uniquement, une fois par session
     ============================================================ */
  var pre = document.getElementById('preload');
  if (pre) {
    if (doux || sessionStorage.getItem('unsa_vu')) {
      pre.classList.add('parti');
      body.classList.remove('accueil');
    } else {
      sessionStorage.setItem('unsa_vu', '1');
      setTimeout(function () { pre.classList.add('parti'); }, 2500);
    }
  }

  /* ============================================================
     Compte a rebours jusqu au scrutin
     ============================================================ */
  (function rebours() {
    var zone = document.getElementById('tictac');
    var court = document.getElementById('compte');
    if (!zone && !court) return;
    var cible = new Date('2027-01-12T08:00:00+01:00').getTime();
    var ch = zone ? {
      j: zone.querySelector('[data-j]'), h: zone.querySelector('[data-h]'),
      m: zone.querySelector('[data-m]'), s: zone.querySelector('[data-s]')
    } : null;

    function deux(v) { return v < 10 ? '0' + v : '' + v; }

    function battre() {
      var reste = cible - Date.now();
      if (reste <= 0) {
        if (ch) { ch.j.textContent = '0'; ch.h.textContent = '00'; ch.m.textContent = '00'; ch.s.textContent = '00'; }
        if (court) court.textContent = "C'est aujourd'hui";
        return;                                   // le scrutin est ouvert, on arrete
      }
      var sec = Math.floor(reste / 1000);
      var jr = Math.floor(sec / 86400), he = Math.floor(sec % 86400 / 3600);
      var mi = Math.floor(sec % 3600 / 60), se = sec % 60;
      if (ch) {
        ch.j.textContent = jr; ch.h.textContent = deux(he);
        ch.m.textContent = deux(mi); ch.s.textContent = deux(se);
      }
      if (court) court.textContent = jr > 0 ? jr + 'j ' + deux(he) + 'h ' + deux(mi) + 'm'
                                            : deux(he) + 'h ' + deux(mi) + 'm ' + deux(se) + 's';
      setTimeout(battre, 1000 - (Date.now() % 1000));
    }
    battre();
  })();

  /* ============================================================
     Appel à candidatures · bandeau haut de page
     Fonctionne quel que soit le réglage d'animations.
     ============================================================ */
  (function bandeau() {
    var ap = document.getElementById('appel');
    if (!ap) return;
    // bandeau permanent · il ne se ferme pas
    body.classList.add('appel-on');
    try { localStorage.removeItem('unsa_appel'); } catch (e) {}
    if (window.ResizeObserver) new ResizeObserver(function () { mesurer(); }).observe(ap);
    // la hauteur réelle remplace la valeur posée en CSS
    function mesurer() {
      var h = ap.firstElementChild.getBoundingClientRect().height;
      if (h > 0) {
        body.style.setProperty('--appelH', Math.round(h) + 'px');
        // les liens d'ancre doivent s'arrêter sous le bandeau et sous le menu
        html.style.scrollPaddingTop = (Math.round(h) + 96) + 'px';
      }
    }
    mesurer();
    window.addEventListener('resize', mesurer, { passive: true });
    window.addEventListener('load', mesurer);

    [].slice.call(ap.querySelectorAll('a')).forEach(function (a) {
      a.addEventListener('click', function () { ev('bandeau_cta'); });
    });
  })();

  /* ============================================================
     Appel à candidatures · fenêtre d'ouverture
     Une fois par session, après le préchargeur sur l'accueil.
     ============================================================ */
  // La bulle de questions s'efface quand le formulaire de candidature est a l'ecran,
  // sinon elle recouvre le bouton d'envoi sur petit ecran.
  (function bulleEtForm() {
    var form = document.getElementById('formulaire');
    var bulle = document.getElementById('bulle');
    if (!form || !bulle || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (es) {
      bulle.classList.toggle('cache', es[0].isIntersecting);
    }, { rootMargin: '-45% 0px -10% 0px' }).observe(form);

    // une seule fois : la personne a atteint le formulaire
    var vu = false;
    new IntersectionObserver(function (es) {
      if (es[0].isIntersecting && !vu) { vu = true; ev('form_vu'); }
    }, { threshold: 0.25 }).observe(form);
  })();

  // Bulle de questions : on compte les ouvertures. Les envois se comptent
  // dans la table des messages, inutile de les mesurer deux fois.
  (function mesureBulle() {
    var b = document.getElementById('bulle');
    if (!b) return;
    b.addEventListener('click', function () { ev('bulle_ouverte'); });
  })();

  (function fenetre() {
    var po = document.getElementById('pop');
    if (!po) return;
    var deja = false;
    try { deja = sessionStorage.getItem('unsa_pop') === 'vu'; } catch (e) {}
    if (deja) return;
    if (location.hash === '#formulaire' || location.hash === '#candidature') {
      try { sessionStorage.setItem('unsa_pop', 'vu'); } catch (e) {}
      return;                                  // la personne vient déjà pour candidater
    }

    var rendre = null, minuteur = null, clos = false;
    function ouvrir() {
      try { sessionStorage.setItem('unsa_pop', 'vu'); } catch (e) {}
      rendre = document.activeElement;
      po.classList.add('ouvert');
      requestAnimationFrame(function () { po.classList.add('vu'); });
      var b = po.querySelector('.boite');
      if (b) b.focus();
      document.addEventListener('keydown', surTouche);
      ev('pop_vu');
      minuteur = setTimeout(function () {       // il se referme seul au bout de dix secondes
        if (!clos) { ev('pop_auto'); fermer(); }
      }, 10000);
    }
    function fermer() {
      if (clos) return;
      clos = true;
      if (minuteur) { clearTimeout(minuteur); minuteur = null; }
      po.classList.remove('vu');
      document.removeEventListener('keydown', surTouche);
      setTimeout(function () { po.classList.remove('ouvert'); }, 420);
      if (rendre && rendre.focus) rendre.focus();
    }
    function surTouche(e) { if (e.key === 'Escape') fermer(); }

    po.querySelector('.fermer').addEventListener('click', function () { ev('pop_ferme'); fermer(); });
    po.querySelector('.plus').addEventListener('click', function () { ev('pop_plus_tard'); fermer(); });
    po.addEventListener('click', function (e) { if (e.target === po) { ev('pop_ferme'); fermer(); } });
    [].slice.call(po.querySelectorAll('a')).forEach(function (a) {
      a.addEventListener('click', function () {
        ev(a.getAttribute('href').indexOf('tel:') === 0 ? 'pop_appel' : 'pop_cta');
        fermer();
      });
    });

    // on laisse passer le préchargeur de l'accueil quand il est en train de jouer
    var pl = document.getElementById('preload');
    var attente = (pl && !pl.classList.contains('parti')) ? 2950 : 1000;
    setTimeout(ouvrir, attente);
  })();

  /* ============================================================
     Titres · un masque par mot
     ============================================================ */
  function decouper(titre) {
    if (titre.dataset.coupe) return;
    titre.dataset.coupe = '1';
    var sortie = [];
    [].slice.call(titre.childNodes).forEach(function (n) {
      if (n.nodeType === 3) {
        n.nodeValue.split(/(\s+)/).forEach(function (bout) {
          if (bout === '') return;
          if (/^\s+$/.test(bout)) { sortie.push(document.createTextNode(bout)); return; }
          var hors = document.createElement('span');
          hors.className = 'mot';
          var dans = document.createElement('span');
          dans.textContent = bout;
          hors.appendChild(dans);
          sortie.push(hors);
        });
      } else {
        if (n.nodeType === 1) n.classList.add('mot-f');
        sortie.push(n);
      }
    });
    titre.textContent = '';
    sortie.forEach(function (n) { titre.appendChild(n); });
    [].slice.call(titre.querySelectorAll('.mot, .mot-f')).forEach(function (m, i) {
      var d = Math.min(i * 46, 620) + 'ms';
      (m.firstElementChild || m).style.transitionDelay = d;
      if (m.classList.contains('mot-f')) m.style.transitionDelay = d;
    });
  }
  [].slice.call(document.querySelectorAll('h1, h2')).forEach(decouper);

  /* ============================================================
     Surlignage à la lecture · découpe en mots
     ============================================================ */
  var lires = [];
  [].slice.call(document.querySelectorAll('.head .sub')).forEach(function (p) {
    if (p.dataset.lu) return;
    p.dataset.lu = '1';
    p.classList.add('lire');
    var mots = p.textContent.split(/(\s+)/);
    p.textContent = '';
    mots.forEach(function (w) {
      if (/^\s*$/.test(w)) { p.appendChild(document.createTextNode(w)); return; }
      var s = document.createElement('span');
      s.textContent = w;
      p.appendChild(s);
    });
    lires.push(p);
  });

  /* ============================================================
     Éléments révélés au défilement
     ============================================================ */
  function marquer(sel, classe, pas) {
    [].slice.call(document.querySelectorAll(sel)).forEach(function (el, i) {
      if (el.classList.contains('mo') || el.closest('.hero') || el.closest('#preload')) return;
      el.classList.add('mo');
      if (classe) el.classList.add(classe);
      if (pas) el.style.transitionDelay = Math.min((i % 4) * pas, pas * 3) + 'ms';
    });
  }
  marquer('.card, .stat', 'mo-z', 90);
  marquer('.doc-narrow > h2, .doc-narrow > .chapeau, .doc-narrow > p, .doc-narrow > ul, .doc-narrow > .mesure, .doc-narrow > .callout, .doc-narrow > .table-wrap, .doc-narrow > .qa');
  marquer('.tl-item', 'mo-g', 110);
  marquer('.fact', 'mo-r', 90);
  marquer('.fiche > .chapeau, .fiche > ul, .fiche > p, .fiche > .callout, .fiche > h3');
  marquer('.person-card', 'mo-g');
  marquer('.join, .fiche-end, .toc-cta', 'mo-r');
  marquer('.page-nav');

  var obs = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('vu');
      obs.unobserve(e.target);
      if (e.target.dataset.chiffre) compter(e.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -10% 0px' });

  [].slice.call(document.querySelectorAll('.mo, .kicker, h1, h2')).forEach(function (c) { obs.observe(c); });

  // filet de sécurité : rien ne doit rester masqué si l'observateur échoue
  setTimeout(function () {
    [].slice.call(document.querySelectorAll('.mo, .kicker, h1, h2')).forEach(function (c) {
      if (c.classList.contains('vu')) return;
      if (c.getBoundingClientRect().top < window.innerHeight * 1.2) c.classList.add('vu');
    });
  }, 2600);

  /* ============================================================
     Chiffres qui défilent
     ============================================================ */
  function compter(el) {
    var fin = parseFloat(el.dataset.chiffre), av = el.dataset.avant || '', ap = el.dataset.apres || '';
    var dec = (el.dataset.dec | 0), t0 = 0, duree = 1300;
    function pas(t) {
      if (!t0) t0 = t;
      var k = Math.min((t - t0) / duree, 1);
      var v = (fin * (1 - Math.pow(1 - k, 3))).toFixed(dec);
      el.textContent = av + (dec ? v.replace('.', ',') : Number(v).toLocaleString('fr-FR')) + ap;
      if (k < 1) requestAnimationFrame(pas);
    }
    requestAnimationFrame(pas);
  }
  [].slice.call(document.querySelectorAll('.stat b')).forEach(function (b) {
    var m = b.textContent.trim().match(/^([^\d]*)(\d[\d  ]*(?:[.,]\d+)?)(.*)$/);
    if (!m || /\d/.test(m[3])) return;
    var val = parseFloat(m[2].replace(/[  ]/g, '').replace(',', '.'));
    if (!isFinite(val) || val === 0) return;
    b.dataset.chiffre = val; b.dataset.avant = m[1]; b.dataset.apres = m[3];
    b.dataset.dec = /[.,]/.test(m[2]) ? 2 : 0;
    b.textContent = m[1] + '0' + m[3];
    obs.observe(b);
  });

  /* ============================================================
     Lueur sous le curseur
     ============================================================ */
  [].slice.call(document.querySelectorAll('.card, .stat')).forEach(function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });
  });

  /* ============================================================
     Défilement horizontal épinglé
     ============================================================ */
  var pin = null;
  (function monterPin() {
    var grille = document.querySelector('.droits-grid');
    if (!grille || doux) return;
    var sec = grille.closest('.sec');
    var wrap = document.createElement('div');
    wrap.className = 'pinwrap';
    var stick = document.createElement('div');
    stick.className = 'pinstick';
    grille.parentNode.insertBefore(wrap, grille);
    wrap.appendChild(stick);
    // l'en-tête reste affiché pendant que le rail défile
    var tete = sec ? sec.querySelector('.head') : null;
    if (tete) {
      var boite = document.createElement('div');
      boite.className = 'wrap';
      boite.appendChild(tete);
      stick.appendChild(boite);
    }
    stick.appendChild(grille);
    grille.className = 'pintrack';
    grille.removeAttribute('style');

    var hint = document.createElement('div');
    hint.className = 'pinhint';
    hint.innerHTML = '<i></i> Continuez à faire défiler <i></i>';
    stick.appendChild(hint);
    var bar = document.createElement('div');
    bar.className = 'pinbar';
    bar.innerHTML = '<i></i>';
    stick.appendChild(bar);

    pin = { wrap: wrap, stick: stick, track: grille, bar: bar, hint: hint, dist: 0 };
    mesurerPin();
  })();

  function mesurerPin() {
    if (!pin) return;
    pin.track.style.setProperty('--trackX', '0px');
    var d = pin.track.scrollWidth - window.innerWidth;
    pin.dist = Math.max(d, 0);
    pin.wrap.style.height = (window.innerHeight + pin.dist) + 'px';
    // position dans la page, et non dans la section parente
    pin.haut = pin.wrap.getBoundingClientRect().top + window.pageYOffset;
  }

  /* ============================================================
     Boucle unique
     ============================================================ */
  var hero = document.querySelector('.hero');
  var heroIn = document.querySelector('.hero-in');
  var pageHero = document.querySelector('.page-hero');
  var bulle = document.getElementById('bulle');
  var lueur = document.querySelector('.sec.dark .glow');
  var marquee = document.querySelector('.marquee');
  var haut, tourne = false, yAv = 0, mq = 0;

  haut = document.createElement('button');
  haut.id = 'haut'; haut.type = 'button';
  haut.setAttribute('aria-label', 'Revenir en haut de la page');
  haut.innerHTML = '<i aria-hidden="true"></i>';
  haut.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  body.appendChild(haut);

  var barre = null;
  if (!doux) {
    barre = document.createElement('div');
    barre.id = 'progres';
    body.appendChild(barre);
  }

  function cadre() {
    tourne = false;
    var y = window.pageYOffset, vh = window.innerHeight;
    var total = html.scrollHeight - vh;

    if (barre) barre.style.transform = 'scaleX(' + (total > 0 ? Math.min(y / total, 1) : 0) + ')';
    haut.classList.toggle('on', y > vh * 0.9);

    if (!doux) {
      if (hero) {
        var k = Math.min(y / (hero.offsetHeight || 1), 1);
        hero.style.setProperty('--par', (y * 0.45) + 'px');
        hero.style.setProperty('--zoom', (1.06 + k * 0.10).toFixed(4));
        hero.style.setProperty('--heroDark', (k * 0.55).toFixed(3));
        if (heroIn) {
          heroIn.style.setProperty('--heroY', (-y * 0.26) + 'px');
          heroIn.style.setProperty('--heroZ', (1 - k * 0.07).toFixed(4));
          heroIn.style.setProperty('--heroO', Math.max(1 - k * 1.7, 0).toFixed(3));
        }
      }
      if (pageHero) pageHero.style.setProperty('--par', (y * 0.26) + 'px');

      if (lueur) {
        var rg = lueur.parentElement.getBoundingClientRect();
        var kg = 1 - Math.min(Math.abs(rg.top + rg.height / 2 - vh / 2) / vh, 1);
        lueur.style.setProperty('--par', ((rg.top - vh * 0.5) * -0.22) + 'px');
        lueur.style.setProperty('--glowS', (0.8 + kg * 0.55).toFixed(3));
      }

      if (marquee) {
        // le bandeau avance tout seul et accélère avec le défilement
        mq = (mq + 0.55 + (y - yAv) * 0.55) % (marquee.scrollWidth / 2 || 1);
        if (mq < 0) mq += marquee.scrollWidth / 2 || 1;
        marquee.style.setProperty('--mqX', (-mq) + 'px');
      }

      if (pin && pin.dist > 0) {
        var p = Math.min(Math.max((y - pin.haut) / pin.dist, 0), 1);
        pin.track.style.setProperty('--trackX', (-p * pin.dist) + 'px');
        pin.bar.style.setProperty('--pinP', p.toFixed(4));
        pin.hint.style.setProperty('--hintO', (p > 0.04 ? 0 : 1));
      }

      lires.forEach(function (p) {
        var r = p.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        var sp = p.children, n = sp.length;
        var av = (vh * 0.78 - r.top) / Math.max(r.height, 1);
        var jusqua = Math.round(Math.min(Math.max(av, 0), 1) * n);
        for (var i = 0; i < n; i++) sp[i].classList.toggle('lu', i < jusqua);
      });
    }

    if (bulle) {
      var v = y - yAv;
      if (v > 26 && y > 400) bulle.classList.add('repos');
      else if (v < 6) bulle.classList.remove('repos');
    }
    yAv = y;
  }

  function surDef() { if (!tourne) { tourne = true; requestAnimationFrame(cadre); } }
  window.addEventListener('scroll', surDef, { passive: true });
  window.addEventListener('resize', function () { mesurerPin(); surDef(); }, { passive: true });
  window.addEventListener('load', function () { mesurerPin(); surDef(); });

  // le bandeau continue de bouger même à l'arrêt
  if (!doux && marquee) (function boucle() { cadre(); requestAnimationFrame(boucle); })();
  else cadre();
})();
