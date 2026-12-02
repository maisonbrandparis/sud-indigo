/* ============================================================
   Moteur de motion · UNSA Indigo
   Une seule boucle d'animation, un seul observateur.
   ============================================================ */
(function () {
  'use strict';

  var doux = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (doux.matches) return;

  var html = document.documentElement;

  /* ---------------------------------------------- barre de progression */
  var barre = document.createElement('div');
  barre.id = 'progres';
  document.body.appendChild(barre);

  /* ---------------------------------------------- retour haut de page */
  var haut = document.createElement('button');
  haut.id = 'haut';
  haut.type = 'button';
  haut.setAttribute('aria-label', 'Revenir en haut de la page');
  haut.innerHTML = '<i aria-hidden="true"></i>';
  haut.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.body.appendChild(haut);

  /* ---------------------------------------------- titres mot à mot */
  function decouper(titre) {
    if (titre.dataset.coupe) return;
    titre.dataset.coupe = '1';
    var nouveaux = [];
    [].slice.call(titre.childNodes).forEach(function (n) {
      if (n.nodeType === 3) {
        // texte brut : un bloc par mot, les espaces sont conservés
        n.nodeValue.split(/(\s+)/).forEach(function (bout) {
          if (bout === '') return;
          if (/^\s+$/.test(bout)) { nouveaux.push(document.createTextNode(bout)); return; }
          var s = document.createElement('span');
          s.className = 'mot';
          s.textContent = bout;
          nouveaux.push(s);
        });
      } else {
        // élément : on le laisse dans le flux normal du texte, sinon il
        // devient insécable et casse les retours à la ligne du titre
        if (n.nodeType === 1) n.classList.add('mot-f');
        nouveaux.push(n);
      }
    });
    titre.textContent = '';
    nouveaux.forEach(function (n) { titre.appendChild(n); });
    [].slice.call(titre.querySelectorAll('.mot, .mot-f')).forEach(function (m, i) {
      m.style.transitionDelay = Math.min(i * 34, 520) + 'ms';
    });
  }

  [].slice.call(document.querySelectorAll('h1, .sec h2, .head h2, .fiche h2')).forEach(decouper);

  /* ---------------------------------------------- éléments à révéler */
  function marquer(sel, classe, pas) {
    [].slice.call(document.querySelectorAll(sel)).forEach(function (el, i) {
      if (el.classList.contains('mo') || el.closest('.hero')) return;
      el.classList.add('mo');
      if (classe) el.classList.add(classe);
      if (pas) el.style.transitionDelay = Math.min((i % 4) * pas, pas * 3) + 'ms';
    });
  }

  marquer('.card, .stat', 'mo-z', 70);
  marquer('.doc-narrow > h2, .doc-narrow > .chapeau, .doc-narrow > p, .doc-narrow > ul, .doc-narrow > .mesure, .doc-narrow > .callout, .doc-narrow > .table-wrap, .doc-narrow > .qa');
  marquer('.tl-item', 'mo-g', 90);
  marquer('.fact', null, 70);
  marquer('.fiche > .chapeau, .fiche > ul, .fiche > p, .fiche > .callout, .fiche > h3');
  marquer('.person-card, .join, .fiche-end, .toc-cta');
  marquer('.page-nav, .hero-facts');

  /* le titre et le filet des rubriques se déclenchent ensemble */
  var cibles = [].slice.call(document.querySelectorAll('.mo, .kicker, h1, h2'));

  var obs = new IntersectionObserver(function (entrees) {
    entrees.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('vu');
      obs.unobserve(e.target);
      if (e.target.dataset.chiffre) compter(e.target);
    });
  }, { threshold: 0.14, rootMargin: '0px 0px -8% 0px' });

  cibles.forEach(function (c) { obs.observe(c); });

  /* ---------------------------------------------- chiffres qui défilent */
  function compter(el) {
    var fin = parseFloat(el.dataset.chiffre);
    var av = el.dataset.avant || '';
    var ap = el.dataset.apres || '';
    var dec = (el.dataset.dec | 0);
    var t0 = 0, duree = 1100;
    function pas(t) {
      if (!t0) t0 = t;
      var k = Math.min((t - t0) / duree, 1);
      var e = 1 - Math.pow(1 - k, 3);
      var v = (fin * e).toFixed(dec);
      el.textContent = av + (dec ? v.replace('.', ',') : Number(v).toLocaleString('fr-FR')) + ap;
      if (k < 1) requestAnimationFrame(pas);
    }
    requestAnimationFrame(pas);
  }

  [].slice.call(document.querySelectorAll('.stat b')).forEach(function (b) {
    var m = b.textContent.trim().match(/^([^\d]*)(\d[\d  ]*(?:[.,]\d+)?)(.*)$/);
    if (!m) return;
    if (/\d/.test(m[3])) return;                      // « 3 → 1 » : deux nombres, on laisse tel quel
    var brut = m[2].replace(/[  ]/g, '').replace(',', '.');
    var val = parseFloat(brut);
    if (!isFinite(val) || val === 0) return;
    b.dataset.chiffre = val;
    b.dataset.avant = m[1];
    b.dataset.apres = m[3];
    b.dataset.dec = /[.,]/.test(m[2]) ? 2 : 0;
    b.textContent = m[1] + '0' + m[3];
    obs.observe(b);
  });

  /* ---------------------------------------------- lueur sous le curseur */
  [].slice.call(document.querySelectorAll('.card, .stat')).forEach(function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });
  });

  /* ---------------------------------------------- boucle de défilement */
  var hero = document.querySelector('.hero');
  var heroIn = document.querySelector('.hero-in');
  var pageHero = document.querySelector('.page-hero');
  var bulle = document.getElementById('bulle');
  var lueur = document.querySelector('.sec.dark .glow');
  var dernier = -1, tourne = false, yAvant = 0;

  function cadre() {
    tourne = false;
    var y = window.pageYOffset;
    var hauteur = html.scrollHeight - window.innerHeight;

    barre.style.transform = 'scaleX(' + (hauteur > 0 ? Math.min(y / hauteur, 1) : 0) + ')';

    if (hero) {
      var h = hero.offsetHeight || 1;
      var k = Math.min(y / h, 1);
      hero.style.setProperty('--par', (y * 0.32) + 'px');
      hero.style.setProperty('--zoom', (1.06 + k * 0.05).toFixed(4));
      if (heroIn) {
        heroIn.style.setProperty('--heroY', (-y * 0.14) + 'px');
        heroIn.style.setProperty('--heroO', Math.max(1 - k * 1.5, 0).toFixed(3));
      }
    }

    if (pageHero) {
      pageHero.style.setProperty('--par', (y * 0.18) + 'px');
    }

    if (lueur) {
      var r = lueur.parentElement.getBoundingClientRect();
      lueur.style.setProperty('--par', ((r.top - window.innerHeight * 0.5) * -0.12) + 'px');
    }

    haut.classList.toggle('on', y > window.innerHeight * 0.9);

    if (bulle) {
      // la bulle s'efface quand on descend vite, revient dès qu'on ralentit
      var vitesse = y - yAvant;
      if (vitesse > 26 && y > 400) bulle.classList.add('repos');
      else if (vitesse < 6) bulle.classList.remove('repos');
    }
    yAvant = y;
    dernier = y;
  }

  function surDefilement() {
    if (!tourne) { tourne = true; requestAnimationFrame(cadre); }
  }

  window.addEventListener('scroll', surDefilement, { passive: true });
  window.addEventListener('resize', surDefilement, { passive: true });
  cadre();

  /* ---------------------------------------------- arrivée de la page */
  requestAnimationFrame(function () { document.body.classList.add('pret'); });
})();
