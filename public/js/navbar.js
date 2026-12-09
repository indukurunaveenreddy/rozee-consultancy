/**
 * Responsive single-navigation controller per Modern Web Guidance `navbar` pattern.
 * Dynamically measures inline row width via ResizeObserver instead of hardcoded breakpoints.
 */
export function initResponsiveNavbar() {
  const header = document.querySelector('.site-header');
  const inner = header?.querySelector('.header-inner');
  const menu = header?.querySelector('.site-menu');
  const menuBtn = header?.querySelector('.menu-button');

  if (!header || !inner || !menu) return;

  const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
  let lastCollapsedWidth = 0;

  if (!supportsPopover && menuBtn) {
    menuBtn.addEventListener('click', () => {
      const open = menu.classList.toggle(':popover-open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
  }

  function updateLayout() {
    const wasWide = header.classList.contains('is-wide');
    const currentWidth = header.getBoundingClientRect().width;

    if (!wasWide && currentWidth <= lastCollapsedWidth && lastCollapsedWidth > 0) {
      return;
    }

    const wasOpen = supportsPopover
      ? menu.matches(':popover-open')
      : menu.classList.contains(':popover-open');

    header.classList.add('is-measuring');
    menu.removeAttribute('popover');
    header.classList.add('is-wide');

    const fitsInline = inner.scrollWidth <= inner.clientWidth + 1;

    if (fitsInline) {
      header.classList.add('is-wide');
      menu.removeAttribute('popover');
      menu.classList.remove(':popover-open');
      lastCollapsedWidth = 0;
    } else {
      header.classList.remove('is-wide');
      menu.setAttribute('popover', 'auto');
      lastCollapsedWidth = currentWidth;
      if (wasOpen) {
        if (supportsPopover) {
          try {
            menu.showPopover();
          } catch {
            // Ignore if already open
          }
        } else {
          menu.classList.add(':popover-open');
        }
      }
    }

    requestAnimationFrame(() => {
      header.classList.remove('is-measuring');
    });
  }

  const ro = new ResizeObserver(() => {
    updateLayout();
  });

  ro.observe(header);
  ro.observe(menu);

  // Close popover automatically when navigating to an in-page anchor
  menu.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link || header.classList.contains('is-wide')) return;
    if (supportsPopover && menu.matches(':popover-open')) {
      menu.hidePopover();
    } else {
      menu.classList.remove(':popover-open');
    }
  });

  updateLayout();
}
