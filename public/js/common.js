/**
 * Safe DOM element builder. Never assigns innerHTML so strict CSP & Trusted Types remain intact.
 * @param {string} tag
 * @param {Record<string, unknown>} [attrs]
 * @param {Array<Node | string | null | undefined | false>} [children]
 * @returns {HTMLElement}
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'className') {
      node.className = String(value);
    } else if (key === 'textContent') {
      node.textContent = String(value);
    } else if (key === 'dataset' && typeof value === 'object') {
      for (const [dKey, dVal] of Object.entries(value)) {
        if (dVal !== undefined && dVal !== null) {
          node.dataset[dKey] = String(dVal);
        }
      }
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'value' && 'value' in node) {
      node.value = String(value);
    } else if (key === 'checked' && 'checked' in node) {
      node.checked = Boolean(value);
    } else if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }

  for (const child of children) {
    if (child === undefined || child === null || child === false) continue;
    if (child instanceof Node) {
      node.appendChild(child);
    } else {
      node.appendChild(document.createTextNode(String(child)));
    }
  }
  return node;
}

/**
 * Formats a YYYY-MM-DD date string for readable display.
 * @param {string} dateStr
 * @param {string} [todayStr]
 * @returns {string}
 */
export function formatCalendarDate(dateStr, todayStr = '') {
  if (!dateStr) return 'Open until filled';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  const formatted = parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  if (todayStr && dateStr === todayStr) {
    return `Today • ${formatted}`;
  }
  return formatted;
}

/**
 * Formats an ISO timestamp cleanly for display.
 * @param {string} isoStr
 * @returns {string}
 */
export function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Extracts a 2-letter monogram from a company name.
 * @param {string} name
 * @returns {string}
 */
export function getCompanyInitials(name) {
  const words = String(name || '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'RC';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

let politeRegion = null;

/**
 * Announces status updates through a single centralized polite live region.
 * @param {string} message
 */
export function announcePolite(message) {
  if (!politeRegion) {
    politeRegion = document.createElement('div');
    politeRegion.setAttribute('aria-live', 'polite');
    politeRegion.setAttribute('aria-atomic', 'true');
    politeRegion.className = 'visually-hidden';
    document.body.appendChild(politeRegion);
  }
  politeRegion.textContent = '';
  setTimeout(() => {
    politeRegion.textContent = message;
  }, 50);
}

let toastTimer = null;

/**
 * Shows a non-blocking status toast and announces it politely.
 * @param {string} message
 */
export function showToast(message) {
  let toast = document.getElementById('global-toast');
  if (!toast) {
    toast = el('div', {
      id: 'global-toast',
      className: 'toast-popover',
      role: 'status',
    });
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 4200);
  announcePolite(message);
}

/**
 * Performs a JSON API request with CSRF header if provided.
 * @param {string} url
 * @param {{ method?: string, body?: unknown, csrfToken?: string }} [opts]
 */
export async function apiRequest(url, opts = {}) {
  const headers = {};
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (opts.csrfToken) {
    headers['X-CSRF-Token'] = opts.csrfToken;
  }

  const res = await fetch(url, {
    method: opts.method || 'GET',
    headers,
    credentials: 'same-origin',
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.field = data.field;
    throw err;
  }
  return data;
}

/**
 * Enables closedby="any" light-dismiss and declarative command invoker fallbacks
 * for browsers lacking native support.
 * @param {ParentNode} [root]
 */
export function initDialogEnhancements(root = document) {
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    for (const dialog of root.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) {
          dialog.close('');
        }
      });
    }
  }

  // Ensure stale returnValue never leaks across modal sessions while letting
  // synchronous close handlers read dialog.returnValue first
  for (const dialog of root.querySelectorAll('dialog')) {
    dialog.addEventListener('close', () => {
      queueMicrotask(() => {
        dialog.returnValue = '';
      });
    });
  }

  // Fallback for declarative command="show-modal" / "close" / "request-close"
  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('button[command][commandfor]');
      if (!btn) return;
      const target = document.getElementById(btn.getAttribute('commandfor'));
      if (!(target instanceof HTMLDialogElement)) return;
      const cmd = btn.getAttribute('command');
      if (cmd === 'show-modal' && !target.open) {
        target.showModal();
      } else if (cmd === 'close' && target.open) {
        target.close(btn.value || '');
      } else if (cmd === 'request-close' && target.open) {
        if (typeof target.requestClose === 'function') {
          target.requestClose(btn.value || '');
        } else {
          const cancelEvt = new Event('cancel', { cancelable: true });
          target.dispatchEvent(cancelEvt);
          if (!cancelEvt.defaultPrevented) {
            target.close(btn.value || '');
          }
        }
      }
    });
  }
}

/**
 * Synchronizes aria-invalid and aria-describedby error references with CSS :user-invalid
 * (plus WeakMap fallback where :user-invalid is unsupported) per Modern Web Guidance.
 * @param {ParentNode} [root]
 */
export function initFormValidationAria(root = document) {
  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
  const dirtyState = new WeakMap();
  const flagged = new WeakSet();
  const announced = new WeakSet();
  let announceTimer;
  let announcedField;

  const linkError = (input, shown) => {
    const errorId = input.dataset?.error;
    if (!errorId) return;
    const ids = (input.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) {
      input.setAttribute('aria-describedby', ids.join(' '));
    } else {
      input.removeAttribute('aria-describedby');
    }
  };

  const announceFieldError = (input) => {
    const errorId = input.dataset?.error;
    if (!errorId) return;
    const errorEl = document.getElementById(errorId);
    if (!errorEl) return;
    const labelText = input.labels?.[0]?.textContent?.trim() || '';
    const prefix = labelText ? `${labelText}: ` : '';
    clearTimeout(announceTimer);
    announcedField = input;
    announceTimer = setTimeout(() => {
      announcePolite(`${prefix}${errorEl.textContent.trim()}`);
    }, 400);
  };

  const syncAria = (control, shouldAnnounce = false) => {
    if (!control.matches?.('input, select, textarea')) return;

    let isInvalid = false;
    if (supportsUserInvalid) {
      isInvalid = control.matches(':user-invalid');
    } else {
      isInvalid = control.classList.contains('user-invalid-fallback');
    }

    if (isInvalid) {
      if (shouldAnnounce && !announced.has(control)) {
        announceFieldError(control);
        announced.add(control);
      }
      control.setAttribute('aria-invalid', 'true');
      linkError(control, true);
      flagged.add(control);
    } else if (flagged.has(control) || control.getAttribute('aria-invalid') !== 'true') {
      control.setAttribute('aria-invalid', 'false');
      linkError(control, false);
      flagged.delete(control);
      announced.delete(control);
      if (announcedField === control) {
        clearTimeout(announceTimer);
      }
    }
  };

  root.querySelectorAll('input, select, textarea').forEach((control) => {
    if (!control.hasAttribute('aria-invalid')) {
      control.setAttribute('aria-invalid', 'false');
    }
  });

  const updateFallback = (control) => {
    if (supportsUserInvalid || !control.checkValidity) return;
    const isValid = control.validity.valid;
    control.classList.toggle('user-invalid-fallback', !isValid);
    control.classList.toggle('user-valid-fallback', isValid);
  };

  root.addEventListener(
    'blur',
    (e) => {
      const control = e.target;
      if (!control.matches?.('input, select, textarea')) return;
      if (!supportsUserInvalid) {
        const state = dirtyState.get(control) || { hasInteracted: false, hasBlurred: false };
        state.hasBlurred = true;
        dirtyState.set(control, state);
        if (state.hasInteracted) updateFallback(control);
      }
      syncAria(control, true);
    },
    true
  );

  root.addEventListener('input', (e) => {
    const control = e.target;
    if (!control.matches?.('input, select, textarea')) return;
    if (!supportsUserInvalid) {
      const state = dirtyState.get(control) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(control, state);
      if (state.hasBlurred) updateFallback(control);
    }
    if (control.hasAttribute('aria-invalid')) {
      syncAria(control, false);
    }
  });

  root.addEventListener(
    'change',
    (e) => {
      const control = e.target;
      if (!control.matches?.('input, select, textarea')) return;
      if (!supportsUserInvalid) {
        const state = dirtyState.get(control) || { hasInteracted: false, hasBlurred: false };
        state.hasInteracted = true;
        dirtyState.set(control, state);
        if (state.hasBlurred) updateFallback(control);
      }
      syncAria(control, true);
    },
    true
  );

  root.addEventListener(
    'invalid',
    (e) => {
      const control = e.target;
      if (!supportsUserInvalid) {
        dirtyState.set(control, { hasInteracted: true, hasBlurred: true });
        updateFallback(control);
      }
      announced.add(control);
      syncAria(control, false);
    },
    true
  );

  root.addEventListener(
    'reset',
    (e) => {
      const form = e.target;
      if (!form?.elements) return;
      setTimeout(() => {
        for (const control of form.elements) {
          dirtyState.delete(control);
          control.classList?.remove('user-invalid-fallback', 'user-valid-fallback');
          if (control.matches?.('input, select, textarea')) {
            control.setAttribute('aria-invalid', 'false');
            linkError(control, false);
            flagged.delete(control);
            announced.delete(control);
          }
        }
      });
    },
    true
  );
}

/**
 * Wires Show/Hide password toggle buttons with aria-pressed updates.
 * @param {ParentNode} [root]
 */
export function initPasswordToggles(root = document) {
  for (const btn of root.querySelectorAll('[data-password-toggle]')) {
    const targetId = btn.getAttribute('data-password-toggle');
    const input = document.getElementById(targetId);
    if (!input) continue;

    btn.addEventListener('click', () => {
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(reveal));
      btn.textContent = reveal ? 'Hide' : 'Show';
      btn.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
    });
  }
}

/**
 * Applies the selected theme ('light dark', 'light', or 'dark') to meta[name="color-scheme"].
 * @param {string} scheme
 */
export function applyColorScheme(scheme) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta) return;
  const normalized = scheme === 'light' || scheme === 'dark' ? scheme : 'light dark';
  meta.setAttribute('content', normalized);
}

/**
 * Binds a tri-state appearance selector inside a settings surface or preferences modal.
 * @param {HTMLSelectElement | null} selectEl
 */
export function initThemePreferenceControl(selectEl) {
  if (!selectEl) return;

  const readStored = () => {
    try {
      const stored = localStorage.getItem('color-scheme');
      return stored === 'light' || stored === 'dark' ? stored : 'light dark';
    } catch {
      return 'light dark';
    }
  };

  const syncSelectLabel = () => {
    const osDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const systemOpt = selectEl.querySelector('option[value="light dark"]');
    if (systemOpt) {
      systemOpt.textContent = `System (Currently ${osDark ? 'dark' : 'light'})`;
    }
    selectEl.value = readStored();
  };

  syncSelectLabel();

  selectEl.addEventListener('change', () => {
    const val = selectEl.value;
    try {
      if (val === 'light' || val === 'dark') {
        localStorage.setItem('color-scheme', val);
      } else {
        localStorage.removeItem('color-scheme');
      }
    } catch {
      // Ignore storage failures
    }
    applyColorScheme(val);
    announcePolite(
      val === 'light dark'
        ? 'Appearance set to follow system theme.'
        : `Appearance set to ${val} theme.`
    );
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') {
      applyColorScheme(e.newValue || 'light dark');
      syncSelectLabel();
    }
  });

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', syncSelectLabel);
}
