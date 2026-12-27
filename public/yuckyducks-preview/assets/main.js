/* Yucky Ducks concept — interactions (d0xeddev build) */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- header frost on scroll ---------- */
  var header = document.querySelector('[data-header]');
  if (header) {
    var onScroll = function () {
      header.classList.toggle('scrolled', window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- mobile menu ---------- */
  var menuBtn = document.querySelector('[data-menu-button]');
  var nav = document.querySelector('[data-menu]');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        nav.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        nav.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.focus();
      }
    });
  }

  /* ---------- scroll reveals ---------- */
  var reveals = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  if (reduce || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0, rootMargin: '0px 0px -10% 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ---------- one-shot story beats ---------- */
  var beats = Array.prototype.slice.call(document.querySelectorAll('[data-beat]'));
  if (reduce || !('IntersectionObserver' in window)) {
    beats.forEach(function (el) { el.classList.add('played'); });
  } else {
    var bio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('played');
          bio.unobserve(en.target);
        }
      });
    }, { threshold: 0.35 });
    beats.forEach(function (el) { bio.observe(el); });
  }

  /* ---------- postcard ---------- */
  var card = document.querySelector('[data-postcard]');
  if (card) {
    var flipBtn = document.querySelector('[data-flip]');
    if (flipBtn) {
      flipBtn.addEventListener('click', function () {
        card.classList.toggle('flipped');
        flipBtn.textContent = card.classList.contains('flipped') ? 'Flip back' : 'Flip the card';
      });
    }

    var status = document.querySelector('[data-share-status]');
    var say = function (msg) {
      if (status) {
        status.textContent = msg;
        window.clearTimeout(say._t);
        say._t = window.setTimeout(function () { status.textContent = ''; }, 5000);
      }
    };

    var shareBtn = document.querySelector('[data-share]');
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        var url = window.location.href.split('#')[0] + '#postcard';
        var data = {
          title: 'Yucky Ducks — Saved you a seat',
          text: 'Saved you a seat. It was clean when I saved it.',
          url: url
        };
        if (navigator.share) {
          navigator.share(data).catch(function () { /* user closed it — fine */ });
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(data.text + ' ' + url).then(function () {
            say('Card copied — paste it to someone good. 🟦');
          }, function () { say('Could not copy — long-press the link instead.'); });
        } else {
          say('Copy this page link to pass the card on.');
        }
      });
    }

    var saveBtn = document.querySelector('[data-savepng]');
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        drawPostcard(function (url) {
          var a = document.createElement('a');
          a.href = url;
          a.download = 'yucky-ducks-postcard.png';
          document.body.appendChild(a);
          a.click();
          a.remove();
          say('Postcard saved — send it somewhere.');
        }, function () { say('Could not render the image here.'); });
      });
    }
  }

  /* ---------- postcard PNG render ---------- */
  function drawPostcard(done, fail) {
    var W = 1800, H = 1200;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    if (!ctx) { fail(); return; }

    var INK = '#0c1726', CREAM = '#f8f3e8', PAPER = '#fffdf8',
        BLUE = '#0b61f4', DEEP = '#0848b8', MUD = '#6b4a24', YELLOW = '#fff44f';

    function rr(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function fp(x, y, r, rot) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(r, r);
      ctx.fillStyle = MUD;
      ctx.beginPath(); ctx.ellipse(0, 14, 20, 11, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-14, -6, 6, 13, -0.4, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -10, 6, 14, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(14, -6, 6, 13, 0.4, 0, 7); ctx.fill();
      ctx.restore();
    }

    function render() {
      ctx.fillStyle = DEEP;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = PAPER;
      rr(60, 60, W - 120, H - 120, 44); ctx.fill();
      ctx.lineWidth = 14; ctx.strokeStyle = INK; ctx.stroke();

      /* string lights */
      ctx.strokeStyle = INK; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(110, 200);
      ctx.quadraticCurveTo(900, 320, 1690, 210); ctx.stroke();
      var lx = [260, 540, 820, 1100, 1380, 1600];
      for (var i = 0; i < lx.length; i++) {
        var t = (lx[i] - 110) / 1580;
        var ly = 200 + 4 * 60 * t * (1 - t) * 2.2;
        ctx.fillStyle = YELLOW; ctx.beginPath(); ctx.arc(lx[i], ly + 26, 20, 0, 7); ctx.fill();
        ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
      }

      /* chair */
      var cx = 620, cy = 470;
      ctx.lineWidth = 12; ctx.strokeStyle = INK;
      var rows = [CREAM, BLUE, CREAM];
      for (var r0 = 0; r0 < 3; r0++) {
        ctx.fillStyle = rows[r0];
        rr(cx, cy + r0 * 74, 560, 58, 20); ctx.fill(); ctx.stroke();
      }
      ctx.lineWidth = 16; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + 40, cy + 222); ctx.lineTo(cx - 10, cy + 560);
      ctx.moveTo(cx + 520, cy + 222); ctx.lineTo(cx + 570, cy + 560);
      ctx.moveTo(cx + 60, cy); ctx.lineTo(cx + 20, cy - 210);
      ctx.moveTo(cx + 500, cy); ctx.lineTo(cx + 540, cy - 210);
      ctx.stroke();
      ctx.fillStyle = BLUE; rr(cx + 6, cy - 268, 548, 78, 24); ctx.fill(); ctx.lineWidth = 12; ctx.stroke();

      /* towel on seat */
      ctx.fillStyle = CREAM; rr(cx + 120, cy - 96, 330, 74, 20); ctx.fill(); ctx.lineWidth = 9; ctx.stroke();
      ctx.fillStyle = BLUE; ctx.globalAlpha = 0.85; ctx.fillRect(cx + 124, cy - 70, 322, 22); ctx.globalAlpha = 1;
      fp(cx + 250, cy - 62, 0.8, -0.3); fp(cx + 330, cy - 56, 0.7, 0.4);

      /* footprints walking in */
      fp(230, 960, 1.4, -0.5); fp(360, 1030, 1.4, 0.3); fp(500, 970, 1.4, -0.2); fp(640, 1040, 1.4, 0.25);

      /* message */
      ctx.fillStyle = INK; ctx.textAlign = 'center';
      try { ctx.font = '110px Knewave, "Arial Black", sans-serif'; } catch (e) { ctx.font = 'bold 110px sans-serif'; }
      ctx.fillText('Saved you a seat.', 1320, 860);
      try { ctx.font = '44px "Playpen Sans Variable", "Comic Sans MS", cursive'; } catch (e) { ctx.font = '44px cursive'; }
      ctx.fillStyle = DEEP;
      ctx.fillText('It was clean when I saved it.', 1320, 940);
      try { ctx.font = '34px "Playpen Sans Variable", "Comic Sans MS", cursive'; } catch (e) { ctx.font = '34px cursive'; }
      ctx.fillStyle = INK; ctx.globalAlpha = 0.75;
      ctx.fillText('yuckyducks.com', 1320, 1010);
      ctx.globalAlpha = 1;

      done(canvas.toDataURL('image/png'));
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(render, render);
    } else {
      render();
    }
  }
})();
