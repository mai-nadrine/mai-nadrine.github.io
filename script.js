/* ==========================================================================
   Mai Nadrine — portfolio
   Stage 3: progressive enhancement. Nothing on the page depends on this file:
   without it the CSS rest-position glow, the CSS --header-height fallback and
   native scrolling all still work, and every link stays a plain anchor.

   1. Cursor glow for [data-glow] surfaces (hero + highlighted quote band)
   2. Sticky header height sync (--header-height)
   3. Nav focus reveal in the horizontally scrolling phone nav strip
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
     1. Cursor glow
     ------------------------------------------------------------------------
     Each [data-glow] surface declares its rest position in CSS (--glow-x and
     --glow-y). While a mouse or hovering pen is over the surface, the glow
     eases toward the pointer; when the pointer leaves it eases back, and the
     inline properties are removed so the CSS rest position applies again.
     Active only for a fine, hovering pointer when reduced motion is not
     requested. Touch pointers are always ignored. CSS paints everything.
     ------------------------------------------------------------------------ */
  var GLOW_EASE = 0.2;         // share of the remaining distance per frame
  var GLOW_SETTLE_PCT = 0.05;  // within this many percentage points = arrived
  var glowControllers = [];

  function clampPercent(value) {
    return Math.min(100, Math.max(0, value));
  }

  function setupGlow(el) {
    var rest = { x: 50, y: 50 };     // CSS rest position, in percent
    var current = { x: 50, y: 50 };  // position painted right now
    var target = { x: 50, y: 50 };   // where it is heading
    var frame = 0;
    var tracking = false;
    var attached = false;

    function readRest() {
      var styles = window.getComputedStyle(el);
      var x = parseFloat(styles.getPropertyValue('--glow-x'));
      var y = parseFloat(styles.getPropertyValue('--glow-y'));
      rest.x = isFinite(x) ? x : 50;
      rest.y = isFinite(y) ? y : 50;
    }

    function paint() {
      el.style.setProperty('--glow-x', current.x.toFixed(2) + '%');
      el.style.setProperty('--glow-y', current.y.toFixed(2) + '%');
    }

    function clearInline() {
      el.style.removeProperty('--glow-x');
      el.style.removeProperty('--glow-y');
    }

    function tick() {
      frame = 0;
      var dx = target.x - current.x;
      var dy = target.y - current.y;

      if (Math.abs(dx) < GLOW_SETTLE_PCT && Math.abs(dy) < GLOW_SETTLE_PCT) {
        current.x = target.x;
        current.y = target.y;
        if (tracking) {
          paint();          // settled under the pointer
        } else {
          clearInline();    // back at the CSS rest position
        }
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

    function onPointerMove(event) {
      if (event.pointerType === 'touch') {
        return;
      }
      var rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return;
      }
      tracking = true;
      target.x = clampPercent(((event.clientX - rect.left) / rect.width) * 100);
      target.y = clampPercent(((event.clientY - rect.top) / rect.height) * 100);
      schedule();
    }

    function onPointerLeave(event) {
      if (event.pointerType === 'touch' || !tracking) {
        return;
      }
      tracking = false;
      target.x = rest.x;
      target.y = rest.y;
      schedule();
    }

    function enable() {
      if (attached) {
        return;
      }
      attached = true;
      tracking = false;
      readRest();
      current.x = rest.x;
      current.y = rest.y;
      target.x = rest.x;
      target.y = rest.y;
      el.addEventListener('pointermove', onPointerMove, { passive: true });
      el.addEventListener('pointerleave', onPointerLeave, { passive: true });
      el.addEventListener('pointercancel', onPointerLeave, { passive: true });
    }

    function disable() {
      if (!attached) {
        return;
      }
      attached = false;
      tracking = false;
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerleave', onPointerLeave);
      el.removeEventListener('pointercancel', onPointerLeave);
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      current.x = rest.x;
      current.y = rest.y;
      target.x = rest.x;
      target.y = rest.y;
      clearInline();
    }

    glowControllers.push({ enable: enable, disable: disable });
  }

  function syncGlow() {
    var active = finePointer.matches && !reduceMotion.matches;
    glowControllers.forEach(function (controller) {
      if (active) {
        controller.enable();
      } else {
        controller.disable();
      }
    });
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
  Array.prototype.forEach.call(document.querySelectorAll('[data-glow]'), setupGlow);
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
})();
