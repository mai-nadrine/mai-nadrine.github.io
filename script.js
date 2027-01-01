/* ==========================================================================
   Mai Nadrine — portfolio
   Progressive enhancement. Nothing on the page depends on this file:
   without it the page is complete and static — no cursor glow, the CSS
   --header-height fallback and native scrolling all still work, and every
   link stays a plain anchor.

   1. Page-wide cursor glow (one fixed, soft-light layer)
   2. Sticky header height sync (--header-height)
   3. Nav focus reveal in the horizontally scrolling phone nav strip
   4. Ambient hero motion & pause control
   5. Scroll reveals (IntersectionObserver, never hides without JS/support)
   ========================================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  /* Runs handler when a media query starts or stops matching. Older Safari
     only offers the deprecated addListener. */
  function onMediaChange(query, handler) {
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', handler);
    } else if (typeof query.addListener === 'function') {
      query.addListener(handler);
    }
  }

  /* ------------------------------------------------------------------------
     1. Page-wide cursor glow
     ------------------------------------------------------------------------
     A single fixed layer (.cursor-glow) covers the whole viewport with
     pointer-events: none and mix-blend-mode: soft-light, so the glow has no
     section edges. While a fine, hovering pointer is over the page the glow
     eases toward it; when the pointer leaves the window the layer fades out,
     and the next entry starts fresh at the new pointer position.

     Active only for a fine, hovering pointer, when reduced motion is not
     requested, and when the browser supports soft-light blending. Touch
     pointers are ignored, and the layer is hidden in CSS for touch-only
     devices and reduced motion. Without JS it simply never appears.
     ------------------------------------------------------------------------ */
  var GLOW_EASE = 0.16;        // share of the remaining distance per frame
  var GLOW_SETTLE_PX = 0.25;   // within this many pixels = arrived

  var cursorGlow = (function () {
    var layer = document.querySelector('.cursor-glow');
    var supportsSoftLight = !!(
      window.CSS &&
      typeof window.CSS.supports === 'function' &&
      window.CSS.supports('mix-blend-mode', 'soft-light')
    );
    var attached = false;
    var visible = false;       // layer is faded in and tracking the pointer
    var frame = 0;
    var current = { x: 0, y: 0 };
    var target = { x: 0, y: 0 };

    function paint() {
      layer.style.setProperty('--glow-x', current.x.toFixed(1) + 'px');
      layer.style.setProperty('--glow-y', current.y.toFixed(1) + 'px');
    }

    function tick() {
      frame = 0;
      var dx = target.x - current.x;
      var dy = target.y - current.y;

      if (Math.abs(dx) < GLOW_SETTLE_PX && Math.abs(dy) < GLOW_SETTLE_PX) {
        current.x = target.x;
        current.y = target.y;
        paint();
        return;
      }

      current.x += dx * GLOW_EASE;
      current.y += dy * GLOW_EASE;
      paint();
      frame = window.requestAnimationFrame(tick);
    }

    function schedule() {
      if (!frame) {
        frame = window.requestAnimationFrame(tick);
      }
    }

    function hide() {
      if (!visible) {
        return;
      }
      visible = false;
      layer.classList.remove('is-active');
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
    }

    function onPointerMove(event) {
      if (event.pointerType === 'touch') {
        return;
      }
      if (!visible) {
        // Start exactly at the pointer instead of sliding in from an old spot.
        visible = true;
        current.x = target.x = event.clientX;
        current.y = target.y = event.clientY;
        paint();
        layer.classList.add('is-active');
        return;
      }
      target.x = event.clientX;
      target.y = event.clientY;
      schedule();
    }

    function onPointerOut(event) {
      // relatedTarget is null only when the pointer leaves the window.
      if (event.pointerType !== 'touch' && !event.relatedTarget) {
        hide();
      }
    }

    function onBlur() {
      hide();
    }

    function enable() {
      if (attached || !layer || !supportsSoftLight) {
        return;
      }
      attached = true;
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerdown', onPointerMove, { passive: true });
      document.addEventListener('pointerout', onPointerOut, { passive: true });
      window.addEventListener('blur', onBlur);
    }

    function disable() {
      if (attached) {
        attached = false;
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerdown', onPointerMove);
        document.removeEventListener('pointerout', onPointerOut);
        window.removeEventListener('blur', onBlur);
      }
      hide();
      if (layer) {
        layer.classList.remove('is-active');
        layer.style.removeProperty('--glow-x');
        layer.style.removeProperty('--glow-y');
      }
    }

    return { enable: enable, disable: disable };
  })();

  function syncGlow() {
    if (finePointer.matches && !reduceMotion.matches) {
      cursorGlow.enable();
    } else {
      cursorGlow.disable();
    }
  }

  /* ------------------------------------------------------------------------
     2. Sticky header height sync
     ------------------------------------------------------------------------
     Writes the measured bar height (border included) into --header-height so
     scroll-padding-top and the hero's viewport-height calculation match the
     real header exactly. ResizeObserver also covers height changes caused by
     media queries or font swaps; the CSS fallback covers JS being off.
     ------------------------------------------------------------------------ */
  var header = document.querySelector('.site-header');
  var lastHeaderHeight = 0;

  function syncHeaderHeight() {
    if (!header) {
      return;
    }
    var height = Math.round(header.getBoundingClientRect().height * 100) / 100;
    if (height > 0 && height !== lastHeaderHeight) {
      lastHeaderHeight = height;
      root.style.setProperty('--header-height', height + 'px');
    }
  }

  /* ------------------------------------------------------------------------
     3. Nav focus reveal
     ------------------------------------------------------------------------
     On phones the nav is a horizontal scroll strip. Chrome scrolls a focused
     link into view only as far as its centre, which can leave an item
     half-clipped. After the browser's own scroll, nudge the strip so the
     focused link sits fully inside it. No-op when the strip does not overflow.
     ------------------------------------------------------------------------ */
  var navList = document.querySelector('.site-nav__list');

  function revealNavLink(link) {
    if (!navList || !link) {
      return;
    }
    window.requestAnimationFrame(function () {
      if (navList.scrollWidth <= navList.clientWidth + 1) {
        return;
      }
      var listRect = navList.getBoundingClientRect();
      var linkRect = link.getBoundingClientRect();
      var margin = 6;
      if (linkRect.left < listRect.left + margin) {
        navList.scrollLeft -= (listRect.left + margin) - linkRect.left;
      } else if (linkRect.right > listRect.right - margin) {
        navList.scrollLeft += linkRect.right - (listRect.right - margin);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Wire everything up
     ------------------------------------------------------------------------ */
  onMediaChange(reduceMotion, syncGlow);
  onMediaChange(finePointer, syncGlow);
  syncGlow();

  if (header) {
    syncHeaderHeight();
    window.addEventListener('resize', syncHeaderHeight, { passive: true });
    window.addEventListener('orientationchange', syncHeaderHeight, { passive: true });
    if ('ResizeObserver' in window) {
      new ResizeObserver(syncHeaderHeight).observe(header);
    }
    if (document.fonts) {
      if (document.fonts.ready && typeof document.fonts.ready.then === 'function') {
        document.fonts.ready.then(syncHeaderHeight, function () {});
      }
      if (typeof document.fonts.addEventListener === 'function') {
        document.fonts.addEventListener('loadingdone', syncHeaderHeight);
      }
    }
    onMediaChange(window.matchMedia('(max-width: 30em)'), syncHeaderHeight);
  }

  if (navList) {
    navList.addEventListener('focusin', function (event) {
      var source = event.target;
      var link = source && source.closest ? source.closest('a') : null;
      if (link && navList.contains(link)) {
        revealNavLink(link);
      }
    });
  }

  /* ------------------------------------------------------------------------
     4. Ambient hero motion & pause control
     ------------------------------------------------------------------------ */
  var motionToggle = document.querySelector('.motion-toggle');
  var motionLabel = motionToggle ? motionToggle.querySelector('.motion-toggle__label') : null;
  var isMotionPaused = false;

  function updateMotionToggle() {
    if (!motionToggle) {
      return;
    }
    var label = isMotionPaused ? 'Resume motion' : 'Pause motion';
    motionToggle.setAttribute('aria-label', label);
    if (motionLabel) {
      motionLabel.textContent = label;
    }
  }

  function syncAmbientMotion() {
    if (reduceMotion.matches) {
      root.classList.remove('motion-enabled');
      root.classList.remove('motion-paused');
      if (motionToggle) {
        motionToggle.hidden = true;
      }
      return;
    }

    root.classList.add('motion-enabled');
    root.classList.toggle('motion-paused', isMotionPaused);
    if (motionToggle) {
      updateMotionToggle();
      motionToggle.hidden = false;
    }
  }

  if (motionToggle) {
    motionToggle.addEventListener('click', function () {
      isMotionPaused = !isMotionPaused;
      root.classList.toggle('motion-paused', isMotionPaused);
      updateMotionToggle();
    });
  }

  onMediaChange(reduceMotion, syncAmbientMotion);
  syncAmbientMotion();

  /* ------------------------------------------------------------------------
     5. Scroll reveals
     ------------------------------------------------------------------------ */
  var revealObserver = null;
  var revealTargets = [];

  function collectRevealTargets() {
    var items = [];
    var groups = [
      document.querySelectorAll('.section__title'),
      document.querySelectorAll('.project-card'),
      document.querySelectorAll('.skill-group'),
      document.querySelectorAll('.timeline__item'),
      document.querySelectorAll('.contact__copy')
    ];

    groups.forEach(function (nodeList, groupIndex) {
      Array.prototype.forEach.call(nodeList, function (el, index) {
        // Stagger sibling cards/groups/items gently; section titles appear immediately.
        var delay = groupIndex === 0 ? 0 : Math.min(index * 70, 210);
        items.push({ el: el, delay: delay });
      });
    });
    return items;
  }

  function revealElement(el) {
    el.classList.remove('reveal-pending');
    el.classList.add('is-revealed');
  }

  function revealAllImmediately() {
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }
    revealTargets.forEach(function (item) {
      item.el.style.removeProperty('--reveal-delay');
      revealElement(item.el);
    });
  }

  function setupReveals() {
    if (reduceMotion.matches || !('IntersectionObserver' in window)) {
      revealAllImmediately();
      return;
    }
    if (revealObserver) {
      return;
    }

    revealTargets = collectRevealTargets();
    if (!revealTargets.length) {
      return;
    }

    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          revealElement(entry.target);
          if (revealObserver) {
            revealObserver.unobserve(entry.target);
          }
        }
      });
    }, {
      threshold: 0.08,
      rootMargin: '0px 0px -24px 0px'
    });

    var viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    revealTargets.forEach(function (item) {
      var rect = item.el.getBoundingClientRect();
      // Never hide elements already in or above the viewport on load.
      if (rect.top < viewportHeight * 0.96) {
        revealElement(item.el);
        return;
      }
      if (item.delay > 0) {
        item.el.style.setProperty('--reveal-delay', item.delay + 'ms');
      }
      item.el.classList.add('reveal-pending');
      revealObserver.observe(item.el);
    });
  }

  onMediaChange(reduceMotion, function () {
    if (reduceMotion.matches) {
      revealAllImmediately();
    } else {
      setupReveals();
    }
  });
  setupReveals();
})();
