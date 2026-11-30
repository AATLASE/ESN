/* Aatlase · interactions */
(function () {
  'use strict';

  /* Point d'envoi du formulaire.
     Mettre ici l'URL d'un webhook (n8n, Formspree, Make, API maison…).
     Laissé vide : la demande est simulée et affichée dans la console. */
  var FORM_ENDPOINT = '';

  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(pointer: fine)').matches;

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* ---------- Année ---------- */
  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ---------- Images : repli propre si une image distante échoue ---------- */
  $$('img[data-fallback]').forEach(function (img) {
    function broken() { img.classList.add('is-broken'); }
    if (img.complete && img.naturalWidth === 0) broken();
    img.addEventListener('error', broken);
  });

  /* ---------- Navigation ---------- */
  var nav = $('[data-nav]');
  var toggle = $('[data-nav-toggle]');
  var menu = $('[data-mobile-menu]');

  function onScroll() { nav.classList.toggle('is-scrolled', window.scrollY > 24); }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('.sr-only').textContent = open ? 'Fermer le menu' : 'Ouvrir le menu';
    menu.hidden = !open;
  }
  toggle.addEventListener('click', function () { setMenu(toggle.getAttribute('aria-expanded') !== 'true'); });
  $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menu.hidden) { setMenu(false); toggle.focus(); }
  });

  // section courante
  var navLinks = $$('.nav__links a');
  if ('IntersectionObserver' in window) {
    var sectionObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = en.target.id;
        navLinks.forEach(function (a) { a.classList.toggle('is-current', a.getAttribute('href') === '#' + id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['realisations', 'workflows', 'visibilite', 'equipe'].forEach(function (id) {
      var s = document.getElementById(id);
      if (s) sectionObs.observe(s);
    });
  }

  /* ---------- Halos qui suivent le pointeur ---------- */
  if (finePointer) {
    $$('[data-halo], .index__link').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });
  }

  /* ---------- Révélations au scroll ---------- */
  var reveals = $$('.reveal');
  if (reduced || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var revObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); revObs.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { revObs.observe(el); });
  }

  /* ---------- Hero : planète, projecteur, inactivité ---------- */
  var hero = $('[data-hero]');
  var canvas = $('[data-planet]');
  var hudRot = $('[data-hud-rot]');
  var hudState = $('[data-hud-state]');
  var hint = $('.hero__hint');
  var planet = null;

  if (canvas && window.AatlasePlanet && canvas.getContext) {
    var lastHud = 0;
    planet = new window.AatlasePlanet(canvas, {
      reducedMotion: reduced,
      onFrame: function (yaw) {
        var now = performance.now();
        if (now - lastHud < 120) return;
        lastHud = now;
        var deg = ((yaw * 180 / Math.PI) % 360 + 360) % 360;
        var str = deg.toFixed(1);
        while (str.length < 5) str = '0' + str;
        hudRot.textContent = str;
      }
    });
  }

  var IDLE_DELAY = 3000;
  var idleTimer = null;
  var isIdle = false;
  var everIdle = false;

  function setIdle(v) {
    if (v === isIdle) return;
    isIdle = v;
    root.classList.toggle('is-idle', v);
    if (planet) planet.setIdle(v);
    hudState.textContent = v ? 'En orbite' : 'Suivi du curseur';
    if (v) { everIdle = true; hint.classList.remove('is-shown'); }
  }
  function activity() {
    setIdle(false);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { setIdle(true); }, IDLE_DELAY);
  }
  ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, activity, { passive: true });
  });
  window.addEventListener('scroll', activity, { passive: true });
  activity();

  if (!reduced) {
    setTimeout(function () { if (!everIdle && window.scrollY < 40) hint.classList.add('is-shown'); }, 1800);
  }

  if (hero) {
    var rafPending = false, px = 0, py = 0;
    hero.addEventListener('pointermove', function (e) {
      px = e.clientX; py = e.clientY;
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(function () {
        rafPending = false;
        var r = hero.getBoundingClientRect();
        hero.style.setProperty('--sx', (px - r.left) + 'px');
        hero.style.setProperty('--sy', (py - r.top) + 'px');
        if (planet) {
          var cr = canvas.getBoundingClientRect();
          var nx = ((px - (cr.left + cr.width / 2)) / (r.width / 2));
          var ny = ((py - (cr.top + cr.height / 2)) / (r.height / 2));
          planet.setPointer(Math.max(-1, Math.min(1, nx)), Math.max(-1, Math.min(1, ny)));
        }
      });
    });
    hero.addEventListener('pointerleave', function () { if (planet) planet.setPointer(0, 0); });
  }

  /* ---------- Onglets accessibles (générique) ---------- */
  function tablist(list, onSelect) {
    var tabs = $$('[role="tab"]', list);
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      if (focus) tab.focus();
      onSelect(tab);
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab, false); });
      tab.addEventListener('keydown', function (e) {
        var n = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = tabs[(i + 1) % tabs.length];
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') n = tabs[0];
        else if (e.key === 'End') n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n, true); }
      });
    });
  }

  /* ---------- Réalisations ---------- */
  var workList = $('[data-tabs="work"]');
  var urlEl = $('[data-browser-url]');
  if (workList) {
    tablist(workList, function (tab) {
      var key = tab.getAttribute('data-tab');
      $$('[data-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== key; });
      $$('[data-note]').forEach(function (n) { n.hidden = n.getAttribute('data-note') !== key; });
      $$('[data-mpanel]').forEach(function (m) { m.hidden = m.getAttribute('data-mpanel') !== key; });
      urlEl.textContent = 'demo.aatlase.fr/' + key;
    });
  }

  /* ---------- Workflows ---------- */
  var FLOWS = {
    avis: {
      steps: [
        { kind: 'Déclencheur', title: 'Prestation terminée', text: "Paiement en caisse, rendez-vous clôturé ou facture envoyée." },
        { kind: '2 h plus tard', title: 'Message personnalisé', text: 'Un SMS ou un email au prénom du client, au bon moment.' },
        { kind: 'Réponse', title: 'Le client note sa visite', text: 'Une question, un clic. Aucun compte à créer.' },
        { kind: 'Aiguillage', fork: [
          { yes: true, tag: '4 ou 5 étoiles', title: 'Lien direct vers votre fiche Google', text: "L'avis public est publié en dix secondes." },
          { yes: false, tag: '1 à 3 étoiles', title: 'Retour privé et alerte immédiate', text: 'Vous rappelez le client avant qu’il ne publie.' }
        ] }
      ],
      result: "Plus d'avis publics, et les critiques arrivent d'abord chez vous.",
      tools: 'n8n · Google Business Profile · SMS'
    },
    devis: {
      steps: [
        { kind: 'Déclencheur', title: 'Devis envoyé', text: 'Depuis votre logiciel de facturation ou un simple PDF.' },
        { kind: 'J + 3', title: 'Relance courtoise', text: 'Un email à votre nom, avec le devis en pièce jointe.' },
        { kind: 'J + 7', title: 'Proposition d’appel', text: 'Trois créneaux proposés, réservables en un clic.' },
        { kind: 'Aiguillage', fork: [
          { yes: true, tag: 'Accepté', title: 'Acompte et planning créés', text: 'Facture d’acompte envoyée, chantier ajouté à l’agenda.' },
          { yes: false, tag: 'Sans réponse', title: 'Tâche ajoutée à votre CRM', text: 'Vous savez qui rappeler, et quand.' }
        ] }
      ],
      result: 'Aucun devis oublié. Les relances partent toutes seules, avec votre ton.',
      tools: 'n8n · Facturation · CRM · Email'
    },
    rdv: {
      steps: [
        { kind: 'Déclencheur', title: 'Demande depuis le site ou Google Maps', text: 'Bouton « Prendre rendez-vous » sur votre fiche et votre site.' },
        { kind: 'Temps réel', title: 'Créneaux réellement libres', text: 'Synchronisés avec votre agenda, jamais de double réservation.' },
        { kind: 'Automatique', title: 'Confirmation et rappel la veille', text: 'Par SMS et email, avec un lien pour déplacer le rendez-vous.' },
        { kind: 'Après', title: 'Fiche client à jour', text: 'Historique des visites et coordonnées centralisés.' }
      ],
      result: 'Moins d’appels pendant le travail, moins de rendez-vous oubliés.',
      tools: 'Google Agenda · SMS · Site web'
    },
    leads: {
      steps: [
        { kind: 'Déclencheur', title: 'Formulaire, email ou appel manqué', text: 'Toutes les demandes arrivent au même endroit.' },
        { kind: 'Analyse', title: 'Qualification automatique', text: 'Besoin, budget et urgence extraits du message.' },
        { kind: 'CRM', title: 'Fiche prospect créée', text: 'Avec la source : Google, site, bouche-à-oreille.' },
        { kind: 'Aiguillage', fork: [
          { yes: true, tag: 'Prospect chaud', title: 'Notification sur votre téléphone', text: 'Vous rappelez dans l’heure.' },
          { yes: false, tag: 'Prospect froid', title: 'Suivi par email', text: 'Une séquence courte et utile, sans harcèlement.' }
        ] }
      ],
      result: 'Chaque demande est traitée, et vous savez d’où viennent vos clients.',
      tools: 'n8n · HubSpot ou Pipedrive · IA de tri'
    }
  };

  var flowStage = $('[data-flow-stage]');
  var flowTrack = $('[data-flow-track]');
  var flowBody = $('[data-flow-body]');
  var flowRail = $('[data-flow-rail]');
  var flowFill = $('[data-flow-fill]');
  var flowPulse = $('[data-flow-pulse]');
  var flowResult = $('[data-flow-result]');
  var flowTools = $('[data-flow-tools]');
  var flowTimer = null;
  var flowIndex = 0;
  var flowVisible = false;
  var railGeo = null;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  function renderFlow(key) {
    var f = FLOWS[key];
    var html = '';
    f.steps.forEach(function (s, i) {
      var num = (i + 1 < 10 ? '0' : '') + (i + 1);
      html += '<li class="flow__node' + (s.fork ? ' flow__node--fork' : '') + '">';
      html += '<span class="flow__dot">' + num + '</span>';
      html += '<p class="flow__kind">' + esc(s.kind) + '</p>';
      if (s.fork) {
        html += '<div class="flow__branches">';
        s.fork.forEach(function (b) {
          html += '<div class="flow__branch' + (b.yes ? ' flow__branch--yes' : '') + '">' +
            '<span class="flow__branch-tag">' + esc(b.tag) + '</span>' +
            '<p class="flow__title">' + esc(b.title) + '</p>' +
            '<p class="flow__text">' + esc(b.text) + '</p></div>';
        });
        html += '</div>';
      } else {
        html += '<p class="flow__title">' + esc(s.title) + '</p>';
        html += '<p class="flow__text">' + esc(s.text) + '</p>';
      }
      html += '</li>';
    });
    flowTrack.innerHTML = html;
    flowResult.textContent = f.result;
    flowTools.textContent = f.tools;
    measureRail();
    flowIndex = reduced ? f.steps.length - 1 : 0;
    paintFlow(true);
  }

  function measureRail() {
    var dots = $$('.flow__dot', flowTrack);
    if (dots.length < 2) return;
    var br = flowBody.getBoundingClientRect();
    var centers = dots.map(function (d) {
      var r = d.getBoundingClientRect();
      return { x: r.left - br.left + r.width / 2, y: r.top - br.top + r.height / 2 };
    });
    var first = centers[0], last = centers[centers.length - 1];
    var vertical = Math.abs(last.x - first.x) < 4;
    flowRail.classList.toggle('is-vertical', vertical);
    if (vertical) {
      flowRail.style.left = first.x + 'px';
      flowRail.style.top = first.y + 'px';
      flowRail.style.width = '1px';
      flowRail.style.height = (last.y - first.y) + 'px';
    } else {
      flowRail.style.left = first.x + 'px';
      flowRail.style.top = first.y + 'px';
      flowRail.style.width = (last.x - first.x) + 'px';
      flowRail.style.height = '1px';
    }
    railGeo = { vertical: vertical, centers: centers, len: vertical ? last.y - first.y : last.x - first.x };
  }

  function paintFlow(instant) {
    if (!railGeo) return;
    var nodes = $$('.flow__node', flowTrack);
    nodes.forEach(function (n, i) {
      n.classList.toggle('is-lit', i <= flowIndex);
      n.classList.toggle('is-current', i === flowIndex);
    });
    var c = railGeo.centers[flowIndex], o = railGeo.centers[0];
    var dist = railGeo.vertical ? c.y - o.y : c.x - o.x;
    var ratio = railGeo.len ? dist / railGeo.len : 0;
    if (instant) { flowFill.style.transition = 'none'; flowPulse.style.transition = 'none'; }
    flowFill.style.transform = railGeo.vertical ? 'scaleY(' + ratio + ')' : 'scaleX(' + ratio + ')';
    flowPulse.style.transform = railGeo.vertical ? 'translateY(' + dist + 'px)' : 'translateX(' + dist + 'px)';
    if (instant) {
      void flowFill.offsetWidth;
      flowFill.style.transition = ''; flowPulse.style.transition = '';
    }
  }

  function tickFlow() {
    clearTimeout(flowTimer);
    if (reduced || !flowVisible) return;
    var count = $$('.flow__node', flowTrack).length;
    var atEnd = flowIndex >= count - 1;
    flowTimer = setTimeout(function () {
      flowIndex = atEnd ? 0 : flowIndex + 1;
      paintFlow(atEnd);
      tickFlow();
    }, atEnd ? 3200 : 1700);
  }

  var flowList = $('[data-tabs="flows"]');
  if (flowList && flowTrack) {
    renderFlow('avis');
    tablist(flowList, function (tab) {
      flowStage.setAttribute('aria-labelledby', tab.id);
      flowStage.classList.add('is-swapping');
      setTimeout(function () {
        renderFlow(tab.getAttribute('data-flow'));
        flowStage.classList.remove('is-swapping');
        tickFlow();
      }, reduced ? 0 : 280);
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        flowVisible = entries[0].isIntersecting;
        if (flowVisible) { measureRail(); paintFlow(true); tickFlow(); } else clearTimeout(flowTimer);
      }, { threshold: 0.25 }).observe(flowStage);
    } else { flowVisible = true; tickFlow(); }

    var rt;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () { measureRail(); paintFlow(true); }, 120);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureRail(); paintFlow(true); });
  }

  /* ---------- Carte : avant / après ---------- */
  var map = $('[data-map]');
  if (map) {
    var serp = $('[data-serp]', map);
    var status = $('[data-map-status]', map);
    var youMeta = $('[data-you-meta]', map);
    var STATES = {
      before: {
        order: ['a', 'b', 'c', 'you'],
        ranks: { a: 1, b: 2, c: 3, you: 7 },
        meta: '3,9 ★ (7) · fiche incomplète',
        text: 'Fiche incomplète, peu d’avis : vous êtes 7e, hors des trois premiers résultats.'
      },
      after: {
        order: ['you', 'a', 'c', 'b'],
        ranks: { you: 1, a: 2, c: 3, b: 4 },
        meta: '4,8 ★ (126) · 0,6 km · ouvert',
        text: 'Fiche complète, avis réguliers, site rapide : vous entrez dans les trois premiers, en tête.'
      }
    };

    function applyMap(key, animate) {
      var st = STATES[key];
      var items = {};
      $$('.serp__item', serp).forEach(function (li) { items[li.getAttribute('data-id')] = li; });
      var first = {};
      if (animate && !reduced) {
        Object.keys(items).forEach(function (k) { first[k] = items[k].getBoundingClientRect().top; });
      }
      var old = $('.serp__divider', serp);
      if (old) old.remove();
      st.order.forEach(function (id, i) {
        var li = items[id];
        serp.appendChild(li);
        li.querySelector('[data-rank]').textContent = st.ranks[id];
        li.classList.toggle('is-out', i > 2);
        if (i === 2) {
          var d = document.createElement('li');
          d.className = 'serp__divider';
          d.setAttribute('aria-hidden', 'true');
          d.textContent = 'Hors du pack local';
          li.after(d);
        }
      });
      youMeta.textContent = st.meta;
      status.textContent = st.text;
      map.setAttribute('data-state', key);
      $$('[data-map-state]', map).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-map-state') === key)); });

      if (animate && !reduced) {
        Object.keys(items).forEach(function (k) {
          var li = items[k];
          var dy = first[k] - li.getBoundingClientRect().top;
          if (!dy) return;
          li.animate(
            [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'translateY(0)' }],
            { duration: 700, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          );
        });
      }
    }

    applyMap('before', false);
    $$('[data-map-state]', map).forEach(function (b) {
      b.addEventListener('click', function () { applyMap(b.getAttribute('data-map-state'), true); });
    });
  }

  /* ---------- Formulaire de devis ---------- */
  var form = $('[data-form]');
  if (form) {
    var statusEl = $('[data-form-status]', form);
    var submit = $('[data-submit]', form);
    var needGroup = $('[data-need-group]', form).closest('fieldset');

    function setError(input, errId, msg) {
      var err = document.getElementById(errId);
      if (msg) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', errId);
        err.textContent = msg;
      } else {
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
        err.textContent = '';
      }
      return !msg;
    }

    function validate() {
      var ok = true, firstBad = null;
      var name = form.elements.name, email = form.elements.email;

      if (!setError(name, 'f-name-err', name.value.trim().length < 2 ? 'Indiquez votre nom pour que nous puissions vous répondre.' : '')) { ok = false; firstBad = firstBad || name; }

      var ev = email.value.trim();
      var emailMsg = !ev ? 'Indiquez votre email.' : (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ev) ? 'Cet email semble incomplet, par exemple : nom@entreprise.fr' : '');
      if (!setError(email, 'f-email-err', emailMsg)) { ok = false; firstBad = firstBad || email; }

      var needs = $$('input[name="need"]:checked', form);
      var needErr = document.getElementById('f-need-err');
      if (!needs.length) {
        needGroup.setAttribute('aria-invalid', 'true');
        needGroup.setAttribute('aria-describedby', 'f-need-err');
        needErr.textContent = 'Choisissez au moins un besoin, même approximatif.';
        ok = false; firstBad = firstBad || $('input[name="need"]', form);
      } else {
        needGroup.removeAttribute('aria-invalid');
        needGroup.removeAttribute('aria-describedby');
        needErr.textContent = '';
      }

      if (firstBad) firstBad.focus();
      return ok;
    }

    // efface l'erreur dès que le champ est corrigé
    form.addEventListener('input', function (e) {
      var t = e.target;
      if (t.getAttribute('aria-invalid') === 'true' && t.value.trim().length > 1) {
        var errId = t.getAttribute('aria-describedby');
        if (errId) setError(t, errId, '');
      }
      if (t.name === 'need' && $$('input[name="need"]:checked', form).length) {
        needGroup.removeAttribute('aria-invalid');
        document.getElementById('f-need-err').textContent = '';
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      statusEl.className = 'form__status';
      statusEl.textContent = '';
      if (!validate()) return;

      var data = {
        name: form.elements.name.value.trim(),
        company: form.elements.company.value.trim(),
        email: form.elements.email.value.trim(),
        phone: form.elements.phone.value.trim(),
        needs: $$('input[name="need"]:checked', form).map(function (i) { return i.value; }),
        budget: (form.querySelector('input[name="budget"]:checked') || {}).value || '',
        message: form.elements.message.value.trim(),
        page: location.href,
        sentAt: new Date().toISOString()
      };

      submit.setAttribute('aria-busy', 'true');
      submit.querySelector('span').textContent = 'Envoi en cours…';

      var send = FORM_ENDPOINT
        ? fetch(FORM_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); })
        : new Promise(function (res) { console.info('[Aatlase] Demande de devis (simulation, FORM_ENDPOINT vide) :', data); setTimeout(res, 700); });

      send.then(function () {
        form.reset();
        statusEl.className = 'form__status is-ok';
        statusEl.textContent = 'Merci ' + data.name.split(' ')[0] + ', votre demande est bien arrivée. Nous vous répondons personnellement pour fixer un appel.';
      }).catch(function () {
        statusEl.className = 'form__status is-err';
        statusEl.textContent = 'L’envoi a échoué. Vérifiez votre connexion puis réessayez : votre message est conservé.';
      }).then(function () {
        submit.removeAttribute('aria-busy');
        submit.querySelector('span').textContent = 'Demander mon devis gratuit';
      });
    });

    /* Les CTA de section pré-cochent le besoin correspondant */
    $$('[data-prefill]').forEach(function (link) {
      link.addEventListener('click', function () {
        var val = link.getAttribute('data-prefill');
        $$('input[name="need"]', form).forEach(function (i) {
          if (i.value === val) i.checked = true;
        });
        needGroup.removeAttribute('aria-invalid');
        needGroup.removeAttribute('aria-describedby');
        document.getElementById('f-need-err').textContent = '';
      });
    });
  }

  /* ---------- Barre d'action mobile ----------
     Visible après le hero, masquée quand le formulaire ou le pied de page est à l'écran. */
  var mcta = $('[data-mcta]');
  var heroEl = $('[data-hero]');
  if (mcta && heroEl && 'IntersectionObserver' in window) {
    var seen = { hero: true, quote: false, footer: false };
    function paintMcta() { mcta.classList.toggle('is-shown', !seen.hero && !seen.quote && !seen.footer); }
    var mObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { seen[en.target.getAttribute('data-mcta-key')] = en.isIntersecting; });
      paintMcta();
    }, { threshold: 0 });
    [[heroEl, 'hero'], [$('#devis'), 'quote'], [$('.footer'), 'footer']].forEach(function (p) {
      if (!p[0]) return;
      p[0].setAttribute('data-mcta-key', p[1]);
      mObs.observe(p[0]);
    });
  }
})();
