import {
  el,
  formatCalendarDate,
  formatDateTime,
  getCompanyInitials,
  announcePolite,
  showToast,
  apiRequest,
  initDialogEnhancements,
  initFormValidationAria,
  initThemePreferenceControl,
} from './common.js';
import { initResponsiveNavbar } from './navbar.js';

const state = {
  staticMode: false,
  today: '',
  settings: {},
  stats: {},
  sectors: [],
  vacancies: [],
  directImages: [],
  githubConfig: {
    owner: 'indukurunaveenreddy',
    repo: 'rozee-consultancy',
    branch: 'main',
  },
  pendingGithub: {
    images: [],
    vacancies: [],
    deletedImageIds: new Set(),
    deletedVacancyIds: new Set(),
  },
  githubPollTimer: null,
  viewMode: 'cards',
  filters: {
    q: '',
    sector: 'All',
    workMode: 'All',
    dateScope: 'all',
    sort: 'latest',
  },
  activeVacancy: null,
  manageMode: false,
  editorDirty: false,
  pendingDelete: null,
  editorPhotoFile: null,
  editorPhotoBase64: '',
  editorHasExistingPhoto: false,
  editorRemovePhoto: false,
  editorExistingFiles: [],
  editorRemoveFileIds: new Set(),
  editorNewFiles: [],
  directUploadFiles: [],
};

const refs = {
  headerBrandName: document.getElementById('header-brand-name'),
  headerBrandSub: document.getElementById('header-brand-sub'),
  dispatchDateText: document.getElementById('dispatch-date-text'),
  mainHeading: document.getElementById('main-heading'),
  heroSubtitle: document.getElementById('hero-subtitle'),
  statTodayCount: document.getElementById('stat-today-count'),
  statTodaySeats: document.getElementById('stat-today-seats'),
  statOpenSeats: document.getElementById('stat-open-seats'),
  statActiveListings: document.getElementById('stat-active-listings'),
  statCompaniesCount: document.getElementById('stat-companies-count'),
  statSectorsCount: document.getElementById('stat-sectors-count'),
  statLastUpdated: document.getElementById('stat-last-updated'),
  resultsSummary: document.getElementById('results-summary'),
  filterForm: document.getElementById('filter-form'),
  filterQ: document.getElementById('filter-q'),
  filterSector: document.getElementById('filter-sector'),
  filterWorkMode: document.getElementById('filter-work-mode'),
  filterDateScope: document.getElementById('filter-date-scope'),
  filterSort: document.getElementById('filter-sort'),
  resetFiltersBtn: document.getElementById('reset-filters-btn'),
  emptyResetBtn: document.getElementById('empty-reset-btn'),
  emptyUploadBtn: document.getElementById('empty-upload-btn'),
  emptyUploadImageBtn: document.getElementById('empty-upload-image-btn'),
  emptyStateHeading: document.getElementById('empty-state-heading'),
  emptyStateDesc: document.getElementById('empty-state-desc'),
  emptyContactLink: document.getElementById('empty-contact-link'),
  openUploadImageBtn: document.getElementById('open-upload-image-btn'),
  openUploadVacancyBtn: document.getElementById('open-upload-vacancy-btn'),
  openGithubSyncBtn: document.getElementById('open-github-sync-btn'),
  toggleManageModeBtn: document.getElementById('toggle-manage-mode-btn'),
  githubPublishStatus: document.getElementById('github-publish-status'),
  directImagesBoard: document.getElementById('direct-images-board'),
  directImagesGrid: document.getElementById('direct-images-grid'),
  quickSectorPills: document.getElementById('quick-sector-pills'),
  viewCardsBtn: document.getElementById('view-cards-btn'),
  viewTableBtn: document.getElementById('view-table-btn'),
  cardsRegion: document.getElementById('vacancy-cards-region'),
  tableRegion: document.getElementById('vacancy-table-region'),
  tableBody: document.getElementById('vacancy-table-body'),
  emptyState: document.getElementById('empty-vacancies-state'),
  aboutSummary: document.getElementById('about-summary'),
  deskAdminName: document.getElementById('desk-admin-name'),
  deskEmailLink: document.getElementById('desk-email-link'),
  deskPhoneLink: document.getElementById('desk-phone-link'),
  deskWhatsappLink: document.getElementById('desk-whatsapp-link'),
  deskAddress: document.getElementById('desk-address'),
  deskHours: document.getElementById('desk-hours'),
  footerBrandName: document.getElementById('footer-brand-name'),
  footerTagline: document.getElementById('footer-tagline'),
  footerWhatsappLink: document.getElementById('footer-whatsapp-link'),
  detailDialog: document.getElementById('vacancy-detail-dialog'),
  detailCompanyLine: document.getElementById('detail-company-line'),
  detailDialogTitle: document.getElementById('detail-dialog-title'),
  detailDialogBody: document.getElementById('detail-dialog-body'),
  detailWhatsappLink: document.getElementById('detail-whatsapp-link'),
  detailApplyBtn: document.getElementById('detail-apply-btn'),
  applyDialog: document.getElementById('apply-dialog'),
  applyTargetLabel: document.getElementById('apply-target-label'),
  applyVacancyId: document.getElementById('apply-vacancy-id'),
  applyForm: document.getElementById('vacancy-apply-form'),
  applyFormBanner: document.getElementById('apply-form-banner'),
  applySubmitBtn: document.getElementById('apply-submit-btn'),
  applyResumeFile: document.getElementById('apply-resume-file'),
  applyFileSelected: document.getElementById('apply-file-selected'),
  applyFileName: document.getElementById('apply-file-name'),
  applyFileClear: document.getElementById('apply-file-clear'),
  generalForm: document.getElementById('general-inquiry-form'),
  generalFormBanner: document.getElementById('general-form-banner'),
  genResumeFile: document.getElementById('gen-resume-file'),
  genFileSelected: document.getElementById('gen-file-selected'),
  genFileName: document.getElementById('gen-file-name'),
  genFileClear: document.getElementById('gen-file-clear'),
  themeSelect: document.getElementById('theme-preference-select'),
  editorDialog: document.getElementById('vacancy-editor-dialog'),
  editorTitle: document.getElementById('editor-dialog-title'),
  editorForm: document.getElementById('vacancy-editor-form'),
  editorBanner: document.getElementById('editor-banner'),
  editorSyncNotice: document.getElementById('editor-sync-notice'),
  editorSyncText: document.getElementById('editor-sync-text'),
  editorConnectSyncBtn: document.getElementById('editor-connect-sync-btn'),
  editorSaveBtn: document.getElementById('editor-save-btn'),
  editorCancelBtn: document.getElementById('editor-cancel-btn'),
  editorDiscardBtn: document.getElementById('editor-discard-btn'),
  editorCloseX: document.getElementById('editor-close-x'),
  editorDirtyMsg: document.getElementById('editor-dirty-msg'),
  editPhotoFile: document.getElementById('edit-photo-file'),
  editPhotoPreview: document.getElementById('edit-photo-preview'),
  editPhotoImg: document.getElementById('edit-photo-img'),
  editPhotoName: document.getElementById('edit-photo-name'),
  editPhotoClear: document.getElementById('edit-photo-clear'),
  editCompanyFiles: document.getElementById('edit-company-files'),
  editFilesList: document.getElementById('edit-files-list'),
  editDescription: document.getElementById('edit-description'),
  editDescReq: document.getElementById('edit-desc-req'),
  deleteDialog: document.getElementById('delete-confirm-dialog'),
  deleteDialogTitle: document.getElementById('delete-dialog-title'),
  deleteDialogDesc: document.getElementById('delete-dialog-desc'),
  confirmDeleteBtn: document.getElementById('confirm-delete-btn'),
  directImageDialog: document.getElementById('direct-image-dialog'),
  directImageForm: document.getElementById('direct-image-form'),
  directImageBanner: document.getElementById('direct-image-banner'),
  directSyncNotice: document.getElementById('direct-sync-notice'),
  directSyncText: document.getElementById('direct-sync-text'),
  directConnectSyncBtn: document.getElementById('direct-connect-sync-btn'),
  directImageFiles: document.getElementById('direct-image-files'),
  directImagePreviews: document.getElementById('direct-image-previews'),
  directImageSaveBtn: document.getElementById('direct-image-save-btn'),
  githubSyncDialog: document.getElementById('github-sync-dialog'),
  githubSyncForm: document.getElementById('github-sync-form'),
  githubSyncBanner: document.getElementById('github-sync-banner'),
  githubSyncClearBtn: document.getElementById('github-sync-clear-btn'),
  githubSyncSaveBtn: document.getElementById('github-sync-save-btn'),
  lightboxDialog: document.getElementById('image-lightbox-dialog'),
  lightboxTitle: document.getElementById('lightbox-title'),
  lightboxCaption: document.getElementById('lightbox-caption'),
  lightboxImg: document.getElementById('lightbox-img'),
  lightboxRawLink: document.getElementById('lightbox-raw-link'),
  lightboxDownloadLink: document.getElementById('lightbox-download-link'),
  lightboxWhatsappLink: document.getElementById('lightbox-whatsapp-link'),
};

const MAX_RESUME_FILE_BYTES = 5 * 1024 * 1024;
const MAX_VACANCY_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_VACANCY_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_RESUME_EXT_RE = /\.(pdf|doc|docx)$/i;
const ALLOWED_PHOTO_EXT_RE = /\.(png|jpe?g|webp)$/i;
const ALLOWED_COMPANY_FILE_EXT_RE = /\.(pdf|docx?|xlsx?|csv|txt)$/i;

const STATIC_DB_NAME = 'rozeeStaticPortal';
let staticDbPromise = null;

function getLocalTodayDate() {
  return new Date().toLocaleDateString('en-CA');
}

function openStaticDb() {
  if (!('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (!staticDbPromise) {
    staticDbPromise = new Promise((resolve) => {
      const req = indexedDB.open(STATIC_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('direct_images')) {
          db.createObjectStore('direct_images', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('vacancies')) {
          db.createObjectStore('vacancies', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  }
  return staticDbPromise;
}

async function readStaticStore(storeName) {
  const db = await openStaticDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => resolve([]);
  });
}

async function putStaticItem(storeName, item) {
  const db = await openStaticDb();
  if (!db) return;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new Error('Could not save item locally in this browser.'));
  });
}

async function deleteStaticItem(storeName, id) {
  const db = await openStaticDb();
  if (!db) return;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new Error('Could not remove local item.'));
  });
}

function getDirectImageUrl(img) {
  return img.data_url || img.image_url || `./api/public/images/${img.id}`;
}

function getVacancyPhotoUrl(v) {
  return v.photo_data_url || v.photo_url || `./api/public/vacancies/${v.id}/photo`;
}

function getVacancyFileUrl(vacancyId, f) {
  return f.data_url || f.file_url || `./api/public/vacancies/${vacancyId}/files/${f.id}`;
}

const GITHUB_SYNC_STORAGE_KEY = 'rozee_github_sync';

function safeFileExt(name, fallback = '.bin') {
  const m = String(name || '')
    .toLowerCase()
    .match(/\.[a-z0-9]{1,8}$/);
  return m ? m[0] : fallback;
}

function getGithubSyncConfig() {
  const base = state.githubConfig || {
    owner: 'indukurunaveenreddy',
    repo: 'rozee-consultancy',
    branch: 'main',
  };
  try {
    const raw = localStorage.getItem(GITHUB_SYNC_STORAGE_KEY);
    if (!raw) return { ...base, token: '' };
    const saved = JSON.parse(raw);
    return {
      owner: String(saved.owner || base.owner).trim(),
      repo: String(saved.repo || base.repo).trim(),
      branch: String(saved.branch || base.branch).trim() || 'main',
      token: String(saved.token || '').trim(),
    };
  } catch {
    return { ...base, token: '' };
  }
}

function saveGithubSyncConfig(cfg) {
  localStorage.setItem(GITHUB_SYNC_STORAGE_KEY, JSON.stringify(cfg));
}

function clearGithubSyncConfig() {
  localStorage.removeItem(GITHUB_SYNC_STORAGE_KEY);
}

function updateGithubSyncUI() {
  if (!state.staticMode) {
    refs.openGithubSyncBtn.hidden = true;
    refs.directSyncNotice.hidden = true;
    refs.editorSyncNotice.hidden = true;
    return;
  }

  const cfg = getGithubSyncConfig();
  const connected = Boolean(cfg.token && cfg.owner && cfg.repo);

  refs.openGithubSyncBtn.hidden = false;
  refs.openGithubSyncBtn.textContent = connected
    ? 'Public Sync: Connected'
    : 'Setup Public Sync';

  const msg = connected
    ? `Connected to GitHub (${cfg.owner}/${cfg.repo}). Uploads publish live for every visitor (~30–60s build).`
    : 'Connect your GitHub Token once so uploads publish publicly to everyone (otherwise saved in this browser only).';
  const btnLabel = connected ? 'Change' : 'Setup Public Sync';

  refs.directSyncText.textContent = msg;
  refs.directConnectSyncBtn.textContent = btnLabel;
  refs.directSyncNotice.hidden = false;

  refs.editorSyncText.textContent = msg;
  refs.editorConnectSyncBtn.textContent = btnLabel;
  refs.editorSyncNotice.hidden = false;
}

async function ghApiRequest(cfg, endpoint, opts = {}) {
  const headers = {
    Authorization: `Bearer ${cfg.token}`,
    Accept: opts.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
  };
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const url = `https://api.github.com${endpoint}`;
  const res = await fetch(url, {
    method: opts.method || 'GET',
    headers,
    cache: 'no-store',
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (opts.raw) {
    if (!res.ok) {
      const err = new Error(`GitHub request failed (${res.status}).`);
      err.status = res.status;
      throw err;
    }
    return res.text();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `GitHub API error (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function repoPathToRelativeDataUrl(repoPath) {
  return repoPath.startsWith('public/') ? `./${repoPath.slice('public/'.length)}` : repoPath;
}

function relativeDataUrlToRepoPath(relUrl) {
  if (!relUrl || typeof relUrl !== 'string' || !relUrl.startsWith('./data/uploads/')) {
    return null;
  }
  return `public/${relUrl.slice(2)}`;
}

async function commitSiteUpdate(commitMessage, updaterFn) {
  const cfg = getGithubSyncConfig();
  if (!cfg.token || !cfg.owner || !cfg.repo) {
    throw new Error('Connect a GitHub token first in Setup Public Sync.');
  }
  const repoPrefix = `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
  const refData = await ghApiRequest(
    cfg,
    `${repoPrefix}/git/ref/heads/${encodeURIComponent(cfg.branch)}`
  );
  const latestCommitSha = refData.object.sha;
  const commitData = await ghApiRequest(cfg, `${repoPrefix}/git/commits/${latestCommitSha}`);
  const baseTreeSha = commitData.tree.sha;

  let overview = {};
  try {
    const rawOverview = await ghApiRequest(
      cfg,
      `${repoPrefix}/contents/public/data/site-overview.json?ref=${encodeURIComponent(cfg.branch)}`,
      { raw: true }
    );
    overview = JSON.parse(rawOverview || '{}');
  } catch (err) {
    if (err.status !== 404) throw err;
  }

  if (!Array.isArray(overview.directImages)) overview.directImages = [];
  if (!Array.isArray(overview.vacancies)) overview.vacancies = [];
  if (!overview.settings) overview.settings = state.settings;
  if (!overview.githubSync) {
    overview.githubSync = { owner: cfg.owner, repo: cfg.repo, branch: cfg.branch };
  }

  const treeEntries = [];
  const deletePaths = new Set();

  async function uploadBlob(repoPath, base64Data) {
    const blob = await ghApiRequest(cfg, `${repoPrefix}/git/blobs`, {
      method: 'POST',
      body: { content: base64Data, encoding: 'base64' },
    });
    treeEntries.push({
      path: repoPath,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    });
  }

  await updaterFn(overview, { uploadBlob, deletePaths });

  for (const p of deletePaths) {
    treeEntries.push({ path: p, mode: '100644', type: 'blob', sha: null });
  }

  treeEntries.push({
    path: 'public/data/site-overview.json',
    mode: '100644',
    type: 'blob',
    content: `${JSON.stringify(overview, null, 2)}\n`,
  });

  const newTree = await ghApiRequest(cfg, `${repoPrefix}/git/trees`, {
    method: 'POST',
    body: { base_tree: baseTreeSha, tree: treeEntries },
  });

  const newCommit = await ghApiRequest(cfg, `${repoPrefix}/git/commits`, {
    method: 'POST',
    body: {
      message: commitMessage,
      tree: newTree.sha,
      parents: [latestCommitSha],
    },
  });

  await ghApiRequest(
    cfg,
    `${repoPrefix}/git/refs/heads/${encodeURIComponent(cfg.branch)}`,
    {
      method: 'PATCH',
      body: { sha: newCommit.sha },
    }
  );

  return { cfg, commitSha: newCommit.sha, overview };
}

function startGithubDeployMonitor(cfg, commitSha) {
  clearInterval(state.githubPollTimer);
  refs.githubPublishStatus.className = 'form-banner is-success';
  refs.githubPublishStatus.textContent =
    'Committed to GitHub! Rebuilding GitHub Pages so everyone sees this update (~30–60s)...';
  refs.githubPublishStatus.hidden = false;

  let attempts = 0;
  state.githubPollTimer = setInterval(async () => {
    attempts += 1;
    try {
      const repoPrefix = `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
      const runs = await ghApiRequest(
        cfg,
        `${repoPrefix}/actions/runs?head_sha=${encodeURIComponent(commitSha)}&per_page=5`
      );
      const run = Array.isArray(runs.workflow_runs) ? runs.workflow_runs[0] : null;
      if (run && run.status === 'completed') {
        clearInterval(state.githubPollTimer);
        state.githubPollTimer = null;
        if (run.conclusion === 'success') {
          state.pendingGithub.images = [];
          state.pendingGithub.vacancies = [];
          state.pendingGithub.deletedImageIds.clear();
          state.pendingGithub.deletedVacancyIds.clear();
          await fetchVacancies();
          refs.githubPublishStatus.className = 'form-banner is-success';
          refs.githubPublishStatus.textContent =
            'Live on GitHub Pages! Uploaded items are now visible to everyone opening the website.';
          showToast('Live on GitHub Pages for everyone!');
        } else {
          refs.githubPublishStatus.className = 'form-banner is-error';
          refs.githubPublishStatus.textContent = `GitHub Pages deployment finished with status: ${run.conclusion}.`;
        }
        return;
      }
    } catch {
      clearInterval(state.githubPollTimer);
      state.githubPollTimer = null;
      refs.githubPublishStatus.className = 'form-banner is-success';
      refs.githubPublishStatus.textContent =
        'Committed to GitHub! GitHub Pages rebuilds in ~30–60 seconds; refresh the page shortly to confirm live CDN output.';
      return;
    }

    if (attempts >= 20) {
      clearInterval(state.githubPollTimer);
      state.githubPollTimer = null;
      refs.githubPublishStatus.textContent =
        'GitHub Pages build is taking longer than expected — refresh in a moment to view the updated CDN content.';
    }
  }, 5000);
}

function filterVacanciesLocally(allRows, todayStr) {
  const weekAgoStr = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA');
  const q = state.filters.q.trim().toLowerCase();
  const filtered = allRows.filter((row) => {
    if (state.filters.sector && state.filters.sector !== 'All' && row.company_sector !== state.filters.sector) {
      return false;
    }
    if (state.filters.workMode && state.filters.workMode !== 'All' && row.work_mode !== state.filters.workMode) {
      return false;
    }
    if (state.filters.dateScope === 'today' && row.verified_date !== todayStr) {
      return false;
    }
    if (state.filters.dateScope === 'week' && row.verified_date < weekAgoStr) {
      return false;
    }
    if (q) {
      const hay = [
        row.company_name,
        row.company_sector,
        row.role_title,
        row.location,
        row.skills,
        row.qualification,
        row.experience_range,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (state.filters.sort === 'seats') {
    filtered.sort((a, b) => b.vacancies_count - a.vacancies_count);
  } else if (state.filters.sort === 'company') {
    filtered.sort((a, b) => a.company_name.localeCompare(b.company_name));
  } else if (state.filters.sort === 'urgent') {
    filtered.sort((a, b) => {
      const scoreA = a.status === 'Urgent' ? 0 : 1;
      const scoreB = b.status === 'Urgent' ? 0 : 1;
      if (scoreA !== scoreB) return scoreA - scoreB;
      return (b.verified_date || '').localeCompare(a.verified_date || '');
    });
  } else {
    filtered.sort((a, b) => (b.verified_date || '').localeCompare(a.verified_date || ''));
  }
  return filtered;
}

function getWhatsAppDigits() {
  const raw = String(
    state.settings.whatsapp_number || state.settings.contact_phone || '7799442170'
  );
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits || '917799442170';
}

function buildWhatsAppLink(messageText = '') {
  const digits = getWhatsAppDigits();
  if (!messageText) return `https://wa.me/${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(messageText)}`;
}

function renderConsultancySettings() {
  const s = state.settings;
  const name = s.consultancy_name || 'Rozee Consultancy';
  document.title = `${name} | Daily Company Vacancies & Recruitment Desk`;

  refs.headerBrandName.textContent = name;
  refs.headerBrandSub.textContent = s.tagline || 'Daily Hiring Desk';
  refs.heroSubtitle.textContent =
    s.hero_subtitle ||
    'Fresh corporate openings updated every day by our recruitment desk.';

  refs.aboutSummary.textContent = s.about_summary || '';
  const adminTitle = s.admin_title ? ` (${s.admin_title})` : '';
  refs.deskAdminName.textContent = `${s.admin_display_name || 'Consultancy Admin'}${adminTitle}`;

  const email = s.contact_email || 'admin@rozeeconsultancy.local';
  refs.deskEmailLink.textContent = email;
  refs.deskEmailLink.setAttribute('href', `mailto:${email}`);

  const phone = s.contact_phone || '7799442170';
  refs.deskPhoneLink.textContent = phone;
  refs.deskPhoneLink.setAttribute('href', `tel:${phone.replace(/\s+/g, '')}`);

  const waDisplay = s.whatsapp_number || phone;
  const waHref = buildWhatsAppLink(`Hello ${name}, I would like to inquire about current openings.`);
  refs.deskWhatsappLink.textContent = `${waDisplay} — Chat on WhatsApp`;
  refs.deskWhatsappLink.setAttribute('href', waHref);
  refs.footerWhatsappLink.setAttribute('href', waHref);

  refs.deskAddress.textContent = s.office_address || '—';
  refs.deskHours.textContent = s.office_hours || 'Mon – Sat';

  refs.footerBrandName.textContent = name;
  refs.footerTagline.textContent = s.tagline || 'Daily Verified Company Vacancies';
}

function renderMetrics() {
  const st = state.stats;
  const formattedToday = formatCalendarDate(state.today);
  refs.dispatchDateText.textContent = `Daily Vacancy Dispatch • ${formattedToday}`;

  refs.statTodayCount.textContent = String(st.updatedTodayCount ?? 0);
  refs.statTodaySeats.textContent = `${st.updatedTodaySeats ?? 0} seats verified today`;
  refs.statOpenSeats.textContent = String(st.totalOpenSeats ?? 0);
  refs.statActiveListings.textContent = `${st.activeListings ?? 0} active job mandates`;
  refs.statCompaniesCount.textContent = String(st.activeCompanies ?? 0);
  refs.statSectorsCount.textContent = String(st.sectorsCount ?? 0);
  refs.statLastUpdated.textContent = st.lastUpdatedAt
    ? `Synced ${formatDateTime(st.lastUpdatedAt)}`
    : 'Synced daily';
}

function renderSectorControls() {
  const current = state.filters.sector;
  const options = [el('option', { value: 'All', textContent: 'All Industries' })];
  for (const sec of state.sectors) {
    options.push(el('option', { value: sec, textContent: sec }));
  }
  refs.filterSector.replaceChildren(...options);
  refs.filterSector.value = state.sectors.includes(current) ? current : 'All';

  const pillItems = ['All', ...state.sectors.slice(0, 6)];
  const pills = pillItems.map((sec) => {
    const label = sec === 'All' ? 'All Industries' : sec;
    const isPressed = (state.filters.sector || 'All') === sec;
    return el('button', {
      type: 'button',
      className: 'pill-btn',
      'aria-pressed': String(isPressed),
      textContent: label,
      onClick: () => {
        state.filters.sector = sec;
        refs.filterSector.value = sec;
        fetchVacancies();
      },
    });
  });

  // Add convenient "Updated Today" quick pill
  const todayActive = state.filters.dateScope === 'today';
  pills.push(
    el('button', {
      type: 'button',
      className: 'pill-btn',
      'aria-pressed': String(todayActive),
      textContent: 'Updated Today Only',
      onClick: () => {
        state.filters.dateScope = todayActive ? 'all' : 'today';
        refs.filterDateScope.value = state.filters.dateScope;
        fetchVacancies();
      },
    })
  );

  refs.quickSectorPills.replaceChildren(...pills);
}

function buildVacancyCard(v) {
  const isToday = v.verified_date === state.today;
  const isUrgent = v.status === 'Urgent';

  const cardClasses = ['vacancy-card'];
  if (isUrgent) cardClasses.push('is-urgent');
  else if (isToday) cardClasses.push('is-today');

  const badges = [];
  if (isToday) {
    badges.push(el('span', { className: 'badge badge-brand', textContent: '✓ Updated Today' }));
  }
  if (isUrgent) {
    badges.push(el('span', { className: 'badge badge-urgent', textContent: '★ Urgent Hiring' }));
  }
  badges.push(el('span', { className: 'badge badge-neutral', textContent: `${v.work_mode} • ${v.employment_type}` }));

  const skillNodes = (v.skills || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4)
    .map((skill) => el('span', { className: 'skill-chip', textContent: skill }));

  const fileNodes = (v.files || []).map((f) => {
    const sizeKb = Math.max(1, Math.round((Number(f.size_bytes) || 0) / 1024));
    return el('a', {
      className: 'vacancy-file-link',
      href: getVacancyFileUrl(v.id, f),
      download: f.original_name,
      textContent: `📄 ${f.original_name} (${sizeKb} KB)`,
    });
  });

  return el('article', { className: cardClasses.join(' ') }, [
    el('div', {}, [
      el('div', { className: 'card-top' }, [
        el('div', { className: 'company-identity' }, [
          el('div', {
            className: 'company-avatar',
            'aria-hidden': 'true',
            textContent: getCompanyInitials(v.company_name),
          }),
          el('div', { className: 'company-meta' }, [
            el('div', { className: 'company-name', textContent: v.company_name }),
            el('div', { className: 'company-sector', textContent: v.company_sector }),
          ]),
        ]),
        el('span', {
          className: 'badge badge-success seat-badge tabular',
          textContent: `${v.vacancies_count} ${v.vacancies_count === 1 ? 'Vacancy' : 'Vacancies'}`,
        }),
      ]),

      el('h3', {
        className: 'card-role',
        style: 'margin-block-start: 0.9rem; margin-block-end: 0.6rem;',
        textContent: v.role_title,
      }),

      v.has_photo
        ? el('div', { className: 'vacancy-photo-wrap' }, [
            el('button', {
              type: 'button',
              className: 'vacancy-photo-btn',
              'aria-label': `Enlarge image for ${v.company_name} — ${v.role_title}`,
              onClick: () =>
                openLightbox({
                  src: getVacancyPhotoUrl(v),
                  title: `${v.company_name} — ${v.role_title}`,
                  caption: `${v.vacancies_count} vacancies • ${v.location}`,
                  downloadName: v.photo_filename || `vacancy-${v.id}.png`,
                }),
            }, [
              el('img', {
                src: getVacancyPhotoUrl(v),
                alt: `${v.company_name} — ${v.role_title} vacancy notice`,
                loading: 'lazy',
              }),
            ]),
          ])
        : null,

      el('div', { className: 'card-badges', style: 'margin-block-end: 0.85rem;' }, badges),

      el('dl', { className: 'card-specs', style: 'margin-block-end: 0.8rem;' }, [
        el('div', {}, [
          el('dt', { textContent: 'Location' }),
          el('dd', { textContent: v.location }),
        ]),
        el('div', {}, [
          el('dt', { textContent: 'Experience' }),
          el('dd', { textContent: v.experience_range }),
        ]),
        el('div', {}, [
          el('dt', { textContent: 'Package / CTC' }),
          el('dd', { textContent: v.salary_range }),
        ]),
        el('div', {}, [
          el('dt', { textContent: 'Deadline' }),
          el('dd', { textContent: v.deadline_date ? formatCalendarDate(v.deadline_date) : 'Rolling' }),
        ]),
      ]),

      el('p', { className: 'card-summary', textContent: v.description }),

      skillNodes.length > 0
        ? el('div', { className: 'skills-row', style: 'margin-block-start: 0.7rem;' }, skillNodes)
        : null,

      fileNodes.length > 0
        ? el('div', { className: 'vacancy-files-list', 'aria-label': 'Company files' }, fileNodes)
        : null,
    ]),

    el('div', { className: 'card-footer' }, [
      el('span', {
        className: 'card-updated tabular',
        textContent: `Verified: ${formatCalendarDate(v.verified_date, state.today)}`,
      }),
      el('div', { className: 'card-actions' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          'aria-label': `View details for ${v.role_title} at ${v.company_name}`,
          textContent: 'Details',
          onClick: () => openDetailModal(v),
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          'aria-label': `Apply for ${v.role_title} at ${v.company_name}`,
          textContent: 'Apply',
          onClick: () => openApplyModal(v),
        }),
      ]),
    ]),

    state.manageMode
      ? el('div', { className: 'manage-actions-bar' }, [
          v.verified_date !== state.today
            ? el('button', {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                textContent: 'Verify Today',
                onClick: () => verifyVacancyToday(v),
              })
            : null,
          el('button', {
            type: 'button',
            className: 'btn btn-secondary btn-sm',
            textContent: 'Edit',
            onClick: () => openEditorModal(v),
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            style: 'color:var(--danger);',
            textContent: 'Remove',
            onClick: () => openDeleteConfirm(v),
          }),
        ])
      : null,
  ]);
}

function buildVacancyRow(v) {
  const isToday = v.verified_date === state.today;
  return el('tr', {}, [
    el('th', { scope: 'row' }, [
      el('div', { textContent: v.company_name }),
      el('div', {
        style: 'font-size:0.82rem; font-weight:500; color:var(--ink-muted);',
        textContent: v.company_sector,
      }),
    ]),
    el('td', { 'data-label': 'Job Role' }, [
      el('div', { style: 'font-weight:600;', textContent: v.role_title }),
      el('div', { style: 'display:flex; gap:0.35rem; flex-wrap:wrap; margin-block-start:0.25rem;' }, [
        v.status === 'Urgent'
          ? el('span', { className: 'badge badge-urgent', textContent: '★ Urgent' })
          : null,
        v.has_photo
          ? el('span', { className: 'badge badge-brand', textContent: 'Photo Attached' })
          : null,
        v.files?.length > 0
          ? el('span', {
              className: 'badge badge-neutral',
              textContent: `${v.files.length} ${v.files.length === 1 ? 'File' : 'Files'}`,
            })
          : null,
      ]),
    ]),
    el('td', { 'data-label': 'Vacancies', className: 'tabular' }, [
      el('strong', { textContent: String(v.vacancies_count) }),
      ` (${v.work_mode})`,
    ]),
    el('td', { 'data-label': 'Location', textContent: v.location }),
    el('td', { 'data-label': 'Experience & Salary' }, [
      el('div', { textContent: v.experience_range }),
      el('div', { style: 'color:var(--ink-muted); font-size:0.85rem;', textContent: v.salary_range }),
    ]),
    el('td', { 'data-label': 'Verified Date', className: 'tabular' }, [
      isToday
        ? el('span', { className: 'badge badge-brand', textContent: `✓ ${formatCalendarDate(v.verified_date, state.today)}` })
        : formatCalendarDate(v.verified_date, state.today),
    ]),
    el('td', { 'data-label': 'Action' }, [
      el('div', { className: 'card-actions' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: 'Details',
          onClick: () => openDetailModal(v),
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          textContent: 'Apply',
          onClick: () => openApplyModal(v),
        }),
        state.manageMode
          ? el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              textContent: 'Edit',
              onClick: () => openEditorModal(v),
            })
          : null,
        state.manageMode
          ? el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              style: 'color:var(--danger);',
              textContent: 'Remove',
              onClick: () => openDeleteConfirm(v),
            })
          : null,
      ]),
    ]),
  ]);
}

function openLightbox({ src, title, caption = '', downloadName = 'vacancy-image' }) {
  refs.lightboxTitle.textContent = title || 'Vacancy Image';
  refs.lightboxCaption.textContent = caption;
  refs.lightboxCaption.hidden = !caption;
  refs.lightboxImg.src = src;
  refs.lightboxImg.alt = title || 'Vacancy poster';
  const isData = src.startsWith('data:');
  refs.lightboxRawLink.hidden = isData;
  if (!isData) {
    refs.lightboxRawLink.setAttribute('href', src);
  }
  refs.lightboxDownloadLink.setAttribute('href', src);
  refs.lightboxDownloadLink.setAttribute('download', downloadName);
  const fullUrl = isData
    ? window.location.href
    : new URL(src, window.location.href).toString();
  refs.lightboxWhatsappLink.setAttribute(
    'href',
    buildWhatsAppLink(
      `Hello, I am inquiring regarding the vacancy flyer "${title || 'Vacancy Image'}" (${fullUrl}).`
    )
  );
  refs.lightboxDialog.showModal();
}

function renderDirectImages() {
  const images = state.directImages || [];
  if (images.length === 0) {
    refs.directImagesBoard.hidden = true;
    refs.directImagesGrid.replaceChildren();
    return;
  }

  refs.directImagesBoard.hidden = false;
  const cards = images.map((img, idx) => {
    const imgUrl = getDirectImageUrl(img);
    const displayTitle =
      img.title || img.original_name.replace(/\.[^.]+$/, '') || 'Daily Vacancy Image';
    const isDataUrl = imgUrl.startsWith('data:');
    const shareUrl = isDataUrl
      ? window.location.href
      : new URL(imgUrl, window.location.href).toString();

    const imgAttrs = {
      src: imgUrl,
      alt: img.caption ? `${displayTitle} — ${img.caption}` : displayTitle,
    };
    if (idx === 0) {
      imgAttrs.fetchpriority = 'high';
    } else {
      imgAttrs.loading = 'lazy';
    }

    return el('article', { className: 'direct-image-card' }, [
      el('div', {}, [
        el(
          'button',
          {
            type: 'button',
            className: 'direct-image-frame',
            'aria-label': `View full-size image: ${displayTitle}`,
            onClick: () =>
              openLightbox({
                src: imgUrl,
                title: displayTitle,
                caption: img.caption || `Published ${formatCalendarDate(img.posted_date, state.today)}`,
                downloadName: img.original_name || `image-${img.id}.png`,
              }),
          },
          [el('img', imgAttrs)]
        ),
        el('div', { style: 'margin-block-start:0.65rem;' }, [
          el('div', { className: 'direct-image-title', textContent: displayTitle }),
          img.localOnly
            ? el('span', {
                className: 'badge badge-neutral',
                style: 'margin-block-start:0.25rem;',
                textContent: 'Browser Preview Only',
              })
            : null,
          img.caption
            ? el('p', { className: 'direct-image-caption', textContent: img.caption })
            : null,
          el('div', {
            className: 'card-updated tabular',
            style: 'margin-block-start:0.25rem;',
            textContent: `Published: ${formatCalendarDate(img.posted_date, state.today)}`,
          }),
        ]),
      ]),
      el('div', { className: 'direct-image-actions' }, [
        isDataUrl
          ? el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              textContent: 'View Full Size',
              onClick: () =>
                openLightbox({
                  src: imgUrl,
                  title: displayTitle,
                  caption: img.caption || '',
                  downloadName: img.original_name || `image-${img.id}.png`,
                }),
            })
          : el('a', {
              className: 'btn btn-secondary btn-sm',
              href: imgUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              textContent: 'Open Image',
            }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: 'Copy Link',
          onClick: async () => {
            try {
              await navigator.clipboard.writeText(shareUrl);
              showToast('Link copied to clipboard.');
            } catch {
              openLightbox({
                src: imgUrl,
                title: displayTitle,
                caption: img.caption || '',
                downloadName: img.original_name || `image-${img.id}.png`,
              });
            }
          },
        }),
        el('a', {
          className: 'btn btn-whatsapp btn-sm',
          href: buildWhatsAppLink(
            `Hello, I am interested in this vacancy image (${displayTitle}): ${shareUrl}`
          ),
          target: '_blank',
          rel: 'noopener noreferrer',
          textContent: 'WhatsApp',
        }),
        state.manageMode
          ? el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              style: 'color:var(--danger);',
              textContent: 'Remove',
              onClick: () => openDeleteImageConfirm(img),
            })
          : null,
      ]),
    ]);
  });

  refs.directImagesGrid.replaceChildren(...cards);
}

function renderVacancies() {
  renderDirectImages();
  const list = state.vacancies;
  const hasActiveListings = (state.stats.activeListings ?? 0) > 0;
  const hasDirectImages = (state.directImages?.length ?? 0) > 0;
  refs.toggleManageModeBtn.hidden = !(hasActiveListings || hasDirectImages);

  const totalSeats = list.reduce((sum, v) => sum + (Number(v.vacancies_count) || 0), 0);

  refs.resultsSummary.textContent =
    list.length === 0 && hasDirectImages
      ? `${state.directImages.length} direct ${state.directImages.length === 1 ? 'image' : 'images'} live`
      : list.length === 0
      ? '0 matching company listings'
      : `Showing ${list.length} ${list.length === 1 ? 'listing' : 'listings'} (${totalSeats} open seats)`;

  if (list.length === 0) {
    refs.cardsRegion.hidden = true;
    refs.tableRegion.hidden = true;
    refs.emptyStateHeading.textContent = hasActiveListings
      ? 'No matching company vacancies found'
      : hasDirectImages
      ? 'Add detailed company rows below (optional)'
      : 'No company vacancies uploaded yet';
    refs.emptyStateDesc.textContent = hasActiveListings
      ? 'Try clearing a filter or upload a new company opening.'
      : hasDirectImages
      ? 'Your direct vacancy images above are live for everyone opening this site. Add structured company details or let candidates share resumes via WhatsApp.'
      : 'Upload direct vacancy images visible to everyone on the website, post company directory details, or share your resume via WhatsApp.';
    refs.emptyResetBtn.hidden = !hasActiveListings;
    refs.emptyUploadImageBtn.hidden = hasActiveListings || hasDirectImages;
    refs.emptyUploadBtn.hidden = hasActiveListings;
    refs.emptyContactLink.hidden = hasActiveListings;
    refs.emptyState.hidden = false;
    return;
  }

  refs.emptyState.hidden = true;
  if (state.viewMode === 'cards') {
    refs.cardsRegion.hidden = false;
    refs.tableRegion.hidden = true;
    refs.cardsRegion.replaceChildren(...list.map(buildVacancyCard));
  } else {
    refs.cardsRegion.hidden = true;
    refs.tableRegion.hidden = false;
    refs.tableBody.replaceChildren(...list.map(buildVacancyRow));
  }
}

function openDetailModal(v) {
  state.activeVacancy = v;
  refs.detailCompanyLine.textContent = `${v.company_name} • ${v.company_sector}`;
  refs.detailDialogTitle.textContent = v.role_title;

  const isToday = v.verified_date === state.today;
  const badges = [
    el('span', {
      className: isToday ? 'badge badge-brand' : 'badge badge-neutral',
      textContent: `Verified: ${formatCalendarDate(v.verified_date, state.today)}`,
    }),
    v.status === 'Urgent'
      ? el('span', { className: 'badge badge-urgent', textContent: '★ Urgent Requirement' })
      : null,
    el('span', { className: 'badge badge-success tabular', textContent: `${v.vacancies_count} Open Vacancies` }),
  ].filter(Boolean);

  const skillNodes = (v.skills || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => el('span', { className: 'skill-chip', textContent: s }));

  const children = [
    el('div', { className: 'card-badges' }, badges),
    v.has_photo
      ? el('div', { className: 'detail-photo-wrap' }, [
          el('img', {
            src: getVacancyPhotoUrl(v),
            alt: `${v.company_name} — ${v.role_title} vacancy poster`,
          }),
        ])
      : null,
    el('dl', { className: 'detail-meta-grid' }, [
      el('div', {}, [el('dt', { textContent: 'Location' }), el('dd', { textContent: v.location })]),
      el('div', {}, [el('dt', { textContent: 'Work Mode' }), el('dd', { textContent: `${v.work_mode} (${v.employment_type})` })]),
      el('div', {}, [el('dt', { textContent: 'Experience' }), el('dd', { textContent: v.experience_range })]),
      el('div', {}, [el('dt', { textContent: 'Salary / CTC' }), el('dd', { textContent: v.salary_range })]),
      el('div', {}, [el('dt', { textContent: 'Qualification' }), el('dd', { textContent: v.qualification || 'Relevant degree / experience' })]),
      el('div', {}, [el('dt', { textContent: 'Deadline' }), el('dd', { textContent: v.deadline_date ? formatCalendarDate(v.deadline_date) : 'Open until filled' })]),
    ]),
  ];

  if (v.company_summary) {
    children.push(
      el('div', { className: 'detail-section' }, [
        el('h2', { textContent: 'About Hiring Company' }),
        el('p', { textContent: v.company_summary }),
        v.company_website
          ? el('p', { style: 'margin-block-start:0.4rem;' }, [
              el('a', {
                href: v.company_website,
                target: '_blank',
                rel: 'noopener noreferrer',
                textContent: v.company_website,
              }),
            ])
          : null,
      ])
    );
  }

  children.push(
    el('div', { className: 'detail-section' }, [
      el('h2', { textContent: 'Role Overview & Responsibilities' }),
      el('p', { textContent: v.description }),
    ])
  );

  if (skillNodes.length > 0) {
    children.push(
      el('div', { className: 'detail-section' }, [
        el('h2', { textContent: 'Required Skills' }),
        el('div', { className: 'skills-row' }, skillNodes),
      ])
    );
  }

  if (v.files && v.files.length > 0) {
    children.push(
      el('div', { className: 'detail-section' }, [
        el('h2', { textContent: 'Company Directory Documents & Files' }),
        el(
          'div',
          { className: 'detail-files-list' },
          v.files.map((f) => {
            const sizeKb = Math.max(1, Math.round((Number(f.size_bytes) || 0) / 1024));
            return el('a', {
              className: 'btn btn-secondary btn-sm',
              href: getVacancyFileUrl(v.id, f),
              download: f.original_name,
              textContent: `Download ${f.original_name} (${sizeKb} KB)`,
            });
          })
        ),
      ])
    );
  }

  if (v.apply_instructions) {
    children.push(
      el('div', { className: 'detail-section' }, [
        el('h2', { textContent: 'Consultancy & Interview Instructions' }),
        el('p', { textContent: v.apply_instructions }),
      ])
    );
  }

  refs.detailDialogBody.replaceChildren(...children);
  refs.detailWhatsappLink.setAttribute(
    'href',
    buildWhatsAppLink(
      `Hello ${state.settings.consultancy_name || 'Rozee Consultancy'}, I am interested in "${v.role_title}" at ${v.company_name} (${v.location}).`
    )
  );
  refs.detailDialog.showModal();
}

function resetFileSelection(inputEl, rowEl, nameEl) {
  inputEl.value = '';
  inputEl.setCustomValidity('');
  rowEl.hidden = true;
  nameEl.textContent = '';
}

function openApplyModal(v) {
  state.activeVacancy = v;
  refs.applyVacancyId.value = String(v.id);
  refs.applyTargetLabel.textContent = `${v.company_name} — ${v.role_title} (${v.vacancies_count} openings)`;
  refs.applyFormBanner.hidden = true;
  refs.applyForm.reset();
  resetFileSelection(refs.applyResumeFile, refs.applyFileSelected, refs.applyFileName);
  refs.applyVacancyId.value = String(v.id);
  refs.applyDialog.showModal();
}

function resetDirtyGuard() {
  state.editorDirty = false;
  refs.editorDirtyMsg.dataset.visible = 'false';
  refs.editorDiscardBtn.hidden = true;
}

function showDirtyGuard() {
  refs.editorDirtyMsg.dataset.visible = 'true';
  refs.editorDiscardBtn.hidden = false;
  refs.editorDiscardBtn.focus();
  announcePolite('Unsaved changes in vacancy upload form. Activate Discard Changes to close without saving.');
}

function syncEditorDescriptionRequirement() {
  const hasPhoto = Boolean(
    state.editorPhotoFile ||
      (state.editorHasExistingPhoto && !state.editorRemovePhoto)
  );
  const remainingExisting = state.editorExistingFiles.filter(
    (f) => !state.editorRemoveFileIds.has(f.id)
  );
  const hasFiles = remainingExisting.length > 0 || state.editorNewFiles.length > 0;
  if (hasPhoto || hasFiles) {
    refs.editDescription.removeAttribute('required');
    refs.editDescription.removeAttribute('minlength');
    refs.editDescReq.hidden = true;
    refs.editDescription.setCustomValidity('');
  } else {
    refs.editDescription.setAttribute('required', '');
    refs.editDescription.setAttribute('minlength', '10');
    refs.editDescReq.hidden = false;
  }
}

function clearEditorPhoto() {
  refs.editPhotoFile.value = '';
  refs.editPhotoFile.setCustomValidity('');
  state.editorPhotoFile = null;
  state.editorPhotoBase64 = '';
  refs.editPhotoPreview.hidden = true;
  refs.editPhotoImg.src = 'data:,';
  refs.editPhotoName.textContent = '';
  syncEditorDescriptionRequirement();
}

function renderEditorFilesList(vacancyId) {
  const remainingExisting = state.editorExistingFiles.filter(
    (f) => !state.editorRemoveFileIds.has(f.id)
  );
  const items = [];

  for (const ef of remainingExisting) {
    const sizeKb = Math.max(1, Math.round((Number(ef.size_bytes) || 0) / 1024));
    items.push(
      el('div', { className: 'editor-file-item' }, [
        el('a', {
          href: getVacancyFileUrl(vacancyId, ef),
          download: ef.original_name,
          textContent: `Saved: ${ef.original_name} (${sizeKb} KB)`,
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: 'Remove',
          onClick: () => {
            state.editorRemoveFileIds.add(ef.id);
            state.editorDirty = true;
            renderEditorFilesList(vacancyId);
            syncEditorDescriptionRequirement();
          },
        }),
      ])
    );
  }

  state.editorNewFiles.forEach((nf, idx) => {
    const sizeKb = Math.max(1, Math.round((nf.size || 0) / 1024));
    items.push(
      el('div', { className: 'editor-file-item' }, [
        el('span', { textContent: `Queued: ${nf.name} (${sizeKb} KB)` }),
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: 'Remove',
          onClick: () => {
            state.editorNewFiles.splice(idx, 1);
            state.editorDirty = true;
            renderEditorFilesList(vacancyId);
            syncEditorDescriptionRequirement();
          },
        }),
      ])
    );
  });

  if (items.length === 0) {
    refs.editFilesList.hidden = true;
    refs.editFilesList.replaceChildren();
  } else {
    refs.editFilesList.replaceChildren(...items);
    refs.editFilesList.hidden = false;
  }
}

function clearEditorFiles() {
  refs.editCompanyFiles.value = '';
  refs.editCompanyFiles.setCustomValidity('');
  state.editorExistingFiles = [];
  state.editorRemoveFileIds = new Set();
  state.editorNewFiles = [];
  refs.editFilesList.hidden = true;
  refs.editFilesList.replaceChildren();
  syncEditorDescriptionRequirement();
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function openGithubSyncModal() {
  const cfg = getGithubSyncConfig();
  refs.githubSyncBanner.hidden = true;
  refs.githubSyncForm.elements.owner.value = cfg.owner || 'indukurunaveenreddy';
  refs.githubSyncForm.elements.repo.value = cfg.repo || 'rozee-consultancy';
  refs.githubSyncForm.elements.branch.value = cfg.branch || 'main';
  refs.githubSyncForm.elements.token.value = cfg.token || '';
  refs.githubSyncClearBtn.hidden = !cfg.token;
  refs.githubSyncDialog.showModal();
}

function openEditorModal(vacancy = null) {
  updateGithubSyncUI();
  refs.editorForm.reset();
  refs.editorBanner.hidden = true;
  resetDirtyGuard();
  state.editorHasExistingPhoto = false;
  state.editorRemovePhoto = false;
  clearEditorPhoto();
  clearEditorFiles();

  const elements = refs.editorForm.elements;
  if (!vacancy) {
    refs.editorTitle.textContent = 'Upload Daily Company Vacancy';
    refs.editorSaveBtn.textContent = 'Publish Vacancy';
    elements.id.value = '';
    elements.vacancies_count.value = '1';
    elements.work_mode.value = 'On-site';
    elements.employment_type.value = 'Full-time';
    elements.status.value = 'Active';
    elements.verified_date.value = state.today || new Date().toLocaleDateString('en-CA');
    elements.is_featured.checked = false;
  } else {
    refs.editorTitle.textContent = `Edit: ${vacancy.company_name}`;
    refs.editorSaveBtn.textContent = 'Save Changes';
    elements.id.value = String(vacancy.id);
    elements.company_name.value = vacancy.company_name;
    elements.company_sector.value = vacancy.company_sector;
    elements.role_title.value = vacancy.role_title;
    elements.vacancies_count.value = String(vacancy.vacancies_count);
    elements.location.value = vacancy.location;
    elements.work_mode.value = vacancy.work_mode;
    elements.employment_type.value = vacancy.employment_type;
    elements.experience_range.value = vacancy.experience_range;
    elements.salary_range.value = vacancy.salary_range;
    elements.status.value = vacancy.status;
    elements.verified_date.value = vacancy.verified_date || state.today;
    elements.deadline_date.value = vacancy.deadline_date || '';
    elements.qualification.value = vacancy.qualification || '';
    elements.company_website.value = vacancy.company_website || '';
    elements.skills.value = vacancy.skills || '';
    elements.company_summary.value = vacancy.company_summary || '';
    elements.description.value = vacancy.description || '';
    elements.apply_instructions.value = vacancy.apply_instructions || '';
    elements.is_featured.checked = Boolean(vacancy.is_featured);

    if (vacancy.has_photo) {
      state.editorHasExistingPhoto = true;
      const baseSrc = getVacancyPhotoUrl(vacancy);
      refs.editPhotoImg.src = baseSrc.startsWith('data:')
        ? baseSrc
        : `${baseSrc}?v=${encodeURIComponent(vacancy.updated_at || '')}`;
      refs.editPhotoName.textContent = `Current: ${vacancy.photo_filename || 'Uploaded photo'}`;
      refs.editPhotoPreview.hidden = false;
    }

    if (Array.isArray(vacancy.files) && vacancy.files.length > 0) {
      state.editorExistingFiles = [...vacancy.files];
      renderEditorFilesList(vacancy.id);
    }
  }

  syncEditorDescriptionRequirement();
  refs.editorDialog.showModal();
}

function openDeleteConfirm(v) {
  state.pendingDelete = { kind: 'vacancy', id: v.id, item: v };
  refs.deleteDialogTitle.textContent = 'Remove Company Vacancy?';
  refs.confirmDeleteBtn.textContent = 'Remove Vacancy';
  refs.deleteDialogDesc.textContent = `This will remove "${v.role_title}" at ${v.company_name} (${v.vacancies_count} openings) from the Company Directory.`;
  refs.deleteDialog.showModal();
}

function openDeleteImageConfirm(img) {
  state.pendingDelete = { kind: 'image', id: img.id, item: img };
  const label = img.title || img.original_name || 'this direct image';
  refs.deleteDialogTitle.textContent = 'Remove Direct Website Image?';
  refs.confirmDeleteBtn.textContent = 'Remove Image';
  refs.deleteDialogDesc.textContent = `This will permanently remove "${label}" from the public homepage image board.`;
  refs.deleteDialog.showModal();
}

function renderDirectUploadPreviews() {
  if (state.directUploadFiles.length === 0) {
    refs.directImageFiles.required = true;
    refs.directImagePreviews.hidden = true;
    refs.directImagePreviews.replaceChildren();
    return;
  }
  refs.directImageFiles.required = false;
  const tiles = state.directUploadFiles.map((item, idx) => {
    const sizeKb = Math.max(1, Math.round((item.size || 0) / 1024));
    return el('div', { className: 'direct-preview-tile' }, [
      el('img', { src: item.dataUrl, alt: item.name }),
      el('span', { textContent: `${item.name} (${sizeKb} KB)` }),
      el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        textContent: 'Remove',
        onClick: () => {
          state.directUploadFiles.splice(idx, 1);
          renderDirectUploadPreviews();
        },
      }),
    ]);
  });
  refs.directImagePreviews.replaceChildren(...tiles);
  refs.directImagePreviews.hidden = false;
}

function openDirectImageModal() {
  updateGithubSyncUI();
  refs.directImageForm.reset();
  refs.directImageBanner.hidden = true;
  refs.directImageFiles.setCustomValidity('');
  state.directUploadFiles = [];
  renderDirectUploadPreviews();
  refs.directImageDialog.showModal();
}

async function verifyVacancyToday(v) {
  try {
    if (state.staticMode) {
      const todayStr = state.today || getLocalTodayDate();
      const cfg = getGithubSyncConfig();
      if (!v.localOnly && cfg.token) {
        const res = await commitSiteUpdate(
          `Verify ${v.company_name} for ${todayStr}`,
          async (overview) => {
            const idx = overview.vacancies.findIndex((row) => String(row.id) === String(v.id));
            if (idx >= 0) {
              overview.vacancies[idx].verified_date = todayStr;
              overview.vacancies[idx].updated_at = new Date().toISOString();
            }
          }
        );
        startGithubDeployMonitor(res.cfg, res.commitSha);
        showToast(`Verified ${v.company_name} on GitHub Pages.`);
        await fetchVacancies();
        return;
      }
      await putStaticItem('vacancies', {
        ...v,
        verified_date: todayStr,
        updated_at: new Date().toISOString(),
      });
      showToast(`Verified ${v.company_name} (${v.role_title}) in this browser.`);
      await fetchVacancies();
      return;
    }
    await apiRequest(`./api/public/vacancies/${v.id}/verify`, {
      method: 'PATCH',
      body: {},
    });
    showToast(`Verified ${v.company_name} (${v.role_title}) for today.`);
    await fetchVacancies();
  } catch (err) {
    showToast(err.message);
  }
}

async function loadStaticOverview() {
  const res = await fetch(`./data/site-overview.json?t=${Date.now()}`, { cache: 'no-store' });
  const snapshot = res.ok ? await res.json() : {};
  if (snapshot.githubSync && snapshot.githubSync.owner && snapshot.githubSync.repo) {
    state.githubConfig = snapshot.githubSync;
  }
  const todayStr = getLocalTodayDate();
  const [localImages, localVacancies] = await Promise.all([
    readStaticStore('direct_images'),
    readStaticStore('vacancies'),
  ]);

  const baseVacancies = (Array.isArray(snapshot.vacancies) ? snapshot.vacancies : []).filter(
    (v) => !state.pendingGithub.deletedVacancyIds.has(String(v.id))
  );
  const baseVacIds = new Set(baseVacancies.map((v) => String(v.id)));
  state.pendingGithub.vacancies = state.pendingGithub.vacancies.filter(
    (v) => !baseVacIds.has(String(v.id))
  );
  const allVacancies = [
    ...state.pendingGithub.vacancies,
    ...localVacancies.map((v) => ({ ...v, localOnly: true })),
    ...baseVacancies,
  ];

  const baseImages = (Array.isArray(snapshot.directImages) ? snapshot.directImages : []).filter(
    (img) => !state.pendingGithub.deletedImageIds.has(String(img.id))
  );
  const baseImgIds = new Set(baseImages.map((img) => String(img.id)));
  state.pendingGithub.images = state.pendingGithub.images.filter(
    (img) => !baseImgIds.has(String(img.id))
  );
  const allImages = [
    ...state.pendingGithub.images,
    ...localImages.map((img) => ({ ...img, localOnly: true })),
    ...baseImages,
  ].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

  const companies = new Set();
  const sectors = new Set();
  let totalOpenSeats = 0;
  let updatedTodayCount = 0;
  let updatedTodaySeats = 0;
  for (const row of allVacancies) {
    companies.add(String(row.company_name || '').toLowerCase());
    if (row.company_sector) sectors.add(row.company_sector);
    const seats = Number(row.vacancies_count) || 0;
    totalOpenSeats += seats;
    if (row.verified_date === todayStr) {
      updatedTodayCount += 1;
      updatedTodaySeats += seats;
    }
  }

  state.today = todayStr;
  state.settings = snapshot.settings || state.settings;
  state.stats = {
    activeListings: allVacancies.length,
    activeCompanies: companies.size,
    totalOpenSeats,
    updatedTodayCount,
    updatedTodaySeats,
    sectorsCount: sectors.size,
    directImagesCount: allImages.length,
    lastUpdatedAt: new Date().toISOString(),
  };
  state.sectors = Array.from(sectors).sort((a, b) => a.localeCompare(b));
  state.vacancies = filterVacanciesLocally(allVacancies, todayStr);
  state.directImages = allImages;

  updateGithubSyncUI();
  renderConsultancySettings();
  renderMetrics();
  renderSectorControls();
  renderVacancies();
}

async function fetchVacancies() {
  const params = new URLSearchParams();
  if (state.filters.q) params.set('q', state.filters.q);
  if (state.filters.sector && state.filters.sector !== 'All') {
    params.set('sector', state.filters.sector);
  }
  if (state.filters.workMode && state.filters.workMode !== 'All') {
    params.set('workMode', state.filters.workMode);
  }
  if (state.filters.dateScope && state.filters.dateScope !== 'all') {
    params.set('dateScope', state.filters.dateScope);
  }
  if (state.filters.sort) params.set('sort', state.filters.sort);

  if (state.staticMode) {
    try {
      await loadStaticOverview();
    } catch (err) {
      showToast(err.message || 'Could not load site directory.');
    }
    return;
  }

  try {
    const data = await apiRequest(`./api/public/overview?${params.toString()}`);
    state.today = data.today;
    state.settings = data.settings;
    state.stats = data.stats;
    state.sectors = data.sectors;
    state.vacancies = data.vacancies;
    state.directImages = data.directImages || [];

    renderConsultancySettings();
    renderMetrics();
    renderSectorControls();
    renderVacancies();
    updateGithubSyncUI();
  } catch (err) {
    if (err.status === 404 || err.status === 405 || err instanceof SyntaxError) {
      state.staticMode = true;
      await loadStaticOverview().catch((e) => showToast(e.message));
      return;
    }
    showToast(err.message || 'Could not load daily vacancies.');
  }
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error('Could not read the selected resume file.'));
    reader.readAsDataURL(file);
  });
}

function buildCandidateWhatsAppMessage(payload, targetLabel, fileName) {
  const brand = state.settings.consultancy_name || 'Rozee Consultancy';
  const lines = [
    `Hello ${brand},`,
    targetLabel ? `Applying for: ${targetLabel}` : 'Candidate Profile Submission',
    `Name: ${payload.candidate_name}`,
    `Phone: ${payload.candidate_phone}`,
    `Email: ${payload.candidate_email}`,
  ];
  if (payload.candidate_city) lines.push(`City: ${payload.candidate_city}`);
  if (payload.experience_years) lines.push(`Experience: ${payload.experience_years}`);
  if (payload.current_role) lines.push(`Role: ${payload.current_role}`);
  if (payload.skills) lines.push(`Skills: ${payload.skills}`);
  if (payload.resume_url) lines.push(`LinkedIn URL: ${payload.resume_url}`);
  if (fileName) lines.push(`Resume File: ${fileName}`);
  if (payload.message) lines.push(`Message: ${payload.message}`);
  return lines.join('\n');
}

function validateFileInput(inputEl, rowEl, nameEl) {
  const file = inputEl.files?.[0] || null;
  if (!file) {
    inputEl.setCustomValidity('');
    rowEl.hidden = true;
    nameEl.textContent = '';
    return null;
  }
  if (!ALLOWED_RESUME_EXT_RE.test(file.name) || file.size === 0 || file.size > MAX_RESUME_FILE_BYTES) {
    inputEl.setCustomValidity('Please select a PDF, DOC, or DOCX file under 5 MB.');
    rowEl.hidden = true;
    nameEl.textContent = '';
    return null;
  }
  inputEl.setCustomValidity('');
  const sizeKb = Math.max(1, Math.round(file.size / 1024));
  nameEl.textContent = `Selected: ${file.name} (${sizeKb} KB)`;
  rowEl.hidden = false;
  return file;
}

async function submitCandidateForm(formEl, bannerEl, submitBtn, fileUI, targetLabel = '') {
  bannerEl.hidden = true;
  bannerEl.className = 'form-banner';
  bannerEl.replaceChildren();

  validateFileInput(fileUI.input, fileUI.row, fileUI.nameEl);

  if (!formEl.checkValidity()) {
    const firstInvalid = formEl.querySelector(':invalid');
    formEl.querySelectorAll('input, select, textarea').forEach((ctrl) => {
      if (!ctrl.checkValidity()) {
        ctrl.dispatchEvent(new Event('invalid', { bubbles: false }));
      }
    });
    if (firstInvalid) firstInvalid.focus();
    bannerEl.className = 'form-banner is-error';
    bannerEl.textContent = 'Please fix the highlighted fields before submitting.';
    bannerEl.hidden = false;
    announcePolite('Form has validation errors. Focus moved to the first invalid field.');
    return;
  }

  const fd = new FormData(formEl);
  const payload = {
    website_hp: fd.get('website_hp') || '',
    candidate_name: fd.get('candidate_name') || '',
    candidate_phone: fd.get('candidate_phone') || '',
    candidate_email: fd.get('candidate_email') || '',
    candidate_city: fd.get('candidate_city') || '',
    experience_years: fd.get('experience_years') || '',
    current_role: fd.get('current_role') || '',
    skills: fd.get('skills') || '',
    resume_url: fd.get('resume_url') || '',
    message: fd.get('message') || '',
  };
  const vacancyId = fd.get('vacancy_id');
  if (vacancyId) payload.vacancy_id = vacancyId;

  const selectedFile = fileUI.input.files?.[0] || null;
  const originalLabel = submitBtn.textContent;
  submitBtn.disabled = true;
  submitBtn.textContent = 'Preparing & Saving...';

  try {
    let result;
    if (state.staticMode) {
      result = {
        vacancyLabel: targetLabel || 'General Candidate Registration',
        message: 'Your details are prepared for direct WhatsApp sharing.',
      };
    } else {
      if (selectedFile) {
        const dataBase64 = await readFileAsBase64(selectedFile);
        payload.resume_file = {
          name: selectedFile.name,
          type: selectedFile.type,
          dataBase64,
        };
      }

      result = await apiRequest('./api/public/applications', {
        method: 'POST',
        body: payload,
      });
    }

    const waText = buildCandidateWhatsAppMessage(
      payload,
      result.vacancyLabel || targetLabel,
      selectedFile ? selectedFile.name : ''
    );
    const waUrl = buildWhatsAppLink(waText);

    // Attempt direct WhatsApp launch while keeping accessible action buttons visible
    window.open(waUrl, '_blank', 'noopener,noreferrer');

    formEl.reset();
    resetFileSelection(fileUI.input, fileUI.row, fileUI.nameEl);
    if (vacancyId && refs.applyVacancyId) {
      refs.applyVacancyId.value = String(vacancyId);
    }

    const actionButtons = [
      el('a', {
        href: waUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'btn btn-whatsapp btn-sm',
        textContent: 'Open WhatsApp Chat',
      }),
    ];

    if (selectedFile && navigator.canShare?.({ files: [selectedFile] })) {
      actionButtons.push(
        el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: `Share PDF File (${selectedFile.name})`,
          onClick: async () => {
            try {
              await navigator.share({
                title: `${payload.candidate_name} — Resume`,
                text: waText,
                files: [selectedFile],
              });
            } catch {
              // User cancelled native share sheet
            }
          },
        })
      );
    }

    const msgLine = selectedFile
      ? `${result.message} WhatsApp chat opened with your details — please attach "${selectedFile.name}" in the chat if needed.`
      : `${result.message} WhatsApp chat opened with your details.`;

    bannerEl.className = 'form-banner is-success';
    bannerEl.replaceChildren(
      el('p', { textContent: msgLine }),
      el('div', { className: 'banner-actions' }, actionButtons)
    );
    bannerEl.hidden = false;
    showToast('Details saved and ready to share on WhatsApp.');
  } catch (err) {
    bannerEl.className = 'form-banner is-error';
    bannerEl.textContent = err.message || 'Submission failed. Please try again.';
    bannerEl.hidden = false;
    if (err.field) {
      const target = formEl.querySelector(`[name="${err.field}"]`);
      if (target) target.focus();
    }
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = originalLabel;
  }
}

function resetAllFilters() {
  state.filters = {
    q: '',
    sector: 'All',
    workMode: 'All',
    dateScope: 'all',
    sort: 'latest',
  };
  refs.filterQ.value = '';
  refs.filterSector.value = 'All';
  refs.filterWorkMode.value = 'All';
  refs.filterDateScope.value = 'all';
  refs.filterSort.value = 'latest';
  fetchVacancies();
}

function bindEvents() {
  refs.filterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    state.filters.q = refs.filterQ.value.trim();
    state.filters.sector = refs.filterSector.value;
    state.filters.workMode = refs.filterWorkMode.value;
    state.filters.dateScope = refs.filterDateScope.value;
    fetchVacancies();
  });

  // Live keyword debounce for snappy filtering
  let searchTimer = null;
  refs.filterQ.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.filters.q = refs.filterQ.value.trim();
      fetchVacancies();
    }, 240);
  });

  refs.filterSector.addEventListener('change', () => {
    state.filters.sector = refs.filterSector.value;
    fetchVacancies();
  });

  refs.filterWorkMode.addEventListener('change', () => {
    state.filters.workMode = refs.filterWorkMode.value;
    fetchVacancies();
  });

  refs.filterDateScope.addEventListener('change', () => {
    state.filters.dateScope = refs.filterDateScope.value;
    fetchVacancies();
  });

  refs.filterSort.addEventListener('change', () => {
    state.filters.sort = refs.filterSort.value;
    fetchVacancies();
  });

  refs.resetFiltersBtn.addEventListener('click', resetAllFilters);
  refs.emptyResetBtn.addEventListener('click', resetAllFilters);
  refs.openUploadImageBtn.addEventListener('click', openDirectImageModal);
  refs.emptyUploadImageBtn.addEventListener('click', openDirectImageModal);
  refs.openUploadVacancyBtn.addEventListener('click', () => openEditorModal(null));
  refs.emptyUploadBtn.addEventListener('click', () => openEditorModal(null));
  refs.openGithubSyncBtn.addEventListener('click', openGithubSyncModal);
  refs.directConnectSyncBtn.addEventListener('click', openGithubSyncModal);
  refs.editorConnectSyncBtn.addEventListener('click', openGithubSyncModal);

  refs.githubSyncClearBtn.addEventListener('click', () => {
    clearGithubSyncConfig();
    refs.githubSyncForm.elements.token.value = '';
    refs.githubSyncClearBtn.hidden = true;
    refs.githubSyncBanner.className = 'form-banner is-success';
    refs.githubSyncBanner.textContent = 'GitHub token removed from this browser.';
    refs.githubSyncBanner.hidden = false;
    updateGithubSyncUI();
  });

  refs.githubSyncForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    refs.githubSyncBanner.hidden = true;
    if (!refs.githubSyncForm.checkValidity()) {
      refs.githubSyncForm.querySelectorAll('input').forEach((c) => {
        if (!c.checkValidity()) c.dispatchEvent(new Event('invalid', { bubbles: false }));
      });
      refs.githubSyncForm.querySelector(':invalid')?.focus();
      return;
    }

    const fd = new FormData(refs.githubSyncForm);
    const nextCfg = {
      owner: String(fd.get('owner') || '').trim(),
      repo: String(fd.get('repo') || '').trim(),
      branch: String(fd.get('branch') || 'main').trim() || 'main',
      token: String(fd.get('token') || '').trim(),
    };

    refs.githubSyncSaveBtn.disabled = true;
    const prevLabel = refs.githubSyncSaveBtn.textContent;
    refs.githubSyncSaveBtn.textContent = 'Verifying...';

    try {
      const repoInfo = await ghApiRequest(
        nextCfg,
        `/repos/${encodeURIComponent(nextCfg.owner)}/${encodeURIComponent(nextCfg.repo)}`
      );
      if (!repoInfo.permissions?.push) {
        throw new Error(
          'Token does not have Contents write permission on this repository.'
        );
      }
      saveGithubSyncConfig(nextCfg);
      updateGithubSyncUI();
      refs.githubSyncDialog.close();
      showToast(`Connected to GitHub (${nextCfg.owner}/${nextCfg.repo}).`);
    } catch (err) {
      refs.githubSyncBanner.className = 'form-banner is-error';
      refs.githubSyncBanner.textContent =
        err.message || 'Could not verify GitHub token for this repository.';
      refs.githubSyncBanner.hidden = false;
    } finally {
      refs.githubSyncSaveBtn.disabled = false;
      refs.githubSyncSaveBtn.textContent = prevLabel;
    }
  });

  refs.toggleManageModeBtn.addEventListener('click', () => {
    state.manageMode = !state.manageMode;
    refs.toggleManageModeBtn.setAttribute('aria-pressed', String(state.manageMode));
    refs.toggleManageModeBtn.textContent = state.manageMode
      ? 'Done Managing'
      : 'Manage Updates';
    renderVacancies();
  });

  // Vacancy upload editor dirty tracking & close guard
  refs.editorForm.addEventListener('input', () => {
    state.editorDirty = true;
  });
  refs.editorForm.addEventListener('change', () => {
    state.editorDirty = true;
  });

  const attemptEditorClose = () => {
    if (state.editorDirty) {
      showDirtyGuard();
      return;
    }
    refs.editorDialog.close();
  };

  refs.editorCancelBtn.addEventListener('click', attemptEditorClose);
  refs.editorCloseX.addEventListener('click', attemptEditorClose);
  refs.editorDialog.addEventListener('cancel', (e) => {
    if (state.editorDirty) {
      e.preventDefault();
      showDirtyGuard();
    }
  });
  refs.editorDiscardBtn.addEventListener('click', () => {
    resetDirtyGuard();
    refs.editorDialog.close();
  });

  refs.editPhotoFile.addEventListener('change', async () => {
    const file = refs.editPhotoFile.files?.[0] || null;
    if (!file) {
      if (!state.editorHasExistingPhoto || state.editorRemovePhoto) {
        clearEditorPhoto();
      }
      return;
    }

    if (
      !ALLOWED_PHOTO_EXT_RE.test(file.name) ||
      file.size === 0 ||
      file.size > MAX_VACANCY_PHOTO_BYTES
    ) {
      refs.editPhotoFile.setCustomValidity(
        'Please select a PNG, JPG, or WEBP image under 5 MB.'
      );
      state.editorPhotoFile = null;
      state.editorPhotoBase64 = '';
      refs.editPhotoPreview.hidden = true;
      syncEditorDescriptionRequirement();
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      refs.editPhotoFile.setCustomValidity('');
      state.editorPhotoFile = file;
      state.editorPhotoBase64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      state.editorRemovePhoto = false;
      state.editorDirty = true;
      const sizeKb = Math.max(1, Math.round(file.size / 1024));
      refs.editPhotoImg.src = dataUrl;
      refs.editPhotoName.textContent = `Selected: ${file.name} (${sizeKb} KB)`;
      refs.editPhotoPreview.hidden = false;
      syncEditorDescriptionRequirement();
    } catch (err) {
      refs.editPhotoFile.setCustomValidity(err.message);
    }
  });

  refs.editPhotoClear.addEventListener('click', () => {
    state.editorRemovePhoto = true;
    state.editorDirty = true;
    clearEditorPhoto();
    refs.editPhotoFile.focus();
  });

  refs.editCompanyFiles.addEventListener('change', async () => {
    const picked = Array.from(refs.editCompanyFiles.files || []);
    if (picked.length === 0) return;

    if (state.editorNewFiles.length + picked.length > 5) {
      refs.editCompanyFiles.setCustomValidity('Upload up to 5 company files at once.');
      return;
    }

    for (const file of picked) {
      if (
        !ALLOWED_COMPANY_FILE_EXT_RE.test(file.name) ||
        file.size === 0 ||
        file.size > MAX_VACANCY_FILE_BYTES
      ) {
        refs.editCompanyFiles.setCustomValidity(
          'Company files must be PDF, DOC, DOCX, XLS, XLSX, CSV, or TXT under 5 MB.'
        );
        return;
      }
    }

    try {
      for (const file of picked) {
        const dataUrl = await readFileAsDataUrl(file);
        state.editorNewFiles.push({
          name: file.name,
          type: file.type,
          size: file.size,
          dataBase64: dataUrl.slice(dataUrl.indexOf(',') + 1),
        });
      }
      refs.editCompanyFiles.setCustomValidity('');
      refs.editCompanyFiles.value = '';
      state.editorDirty = true;
      renderEditorFilesList(refs.editorForm.elements.id.value);
      syncEditorDescriptionRequirement();
    } catch (err) {
      refs.editCompanyFiles.setCustomValidity(err.message);
    }
  });

  refs.editorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    refs.editorBanner.hidden = true;
    syncEditorDescriptionRequirement();

    if (!refs.editorForm.checkValidity()) {
      refs.editorForm.querySelectorAll('input, select, textarea').forEach((c) => {
        if (!c.checkValidity()) c.dispatchEvent(new Event('invalid', { bubbles: false }));
      });
      refs.editorForm.querySelector(':invalid')?.focus();
      refs.editorBanner.className = 'form-banner is-error';
      refs.editorBanner.textContent = 'Please complete all required company and vacancy fields.';
      refs.editorBanner.hidden = false;
      return;
    }

    const fd = new FormData(refs.editorForm);
    const idVal = fd.get('id');
    const payload = {
      company_name: fd.get('company_name'),
      company_sector: fd.get('company_sector'),
      company_summary: fd.get('company_summary'),
      company_website: fd.get('company_website'),
      role_title: fd.get('role_title'),
      vacancies_count: Number(fd.get('vacancies_count')),
      location: fd.get('location'),
      work_mode: fd.get('work_mode'),
      employment_type: fd.get('employment_type'),
      experience_range: fd.get('experience_range'),
      salary_range: fd.get('salary_range'),
      qualification: fd.get('qualification'),
      skills: fd.get('skills'),
      description: fd.get('description'),
      apply_instructions: fd.get('apply_instructions'),
      status: fd.get('status'),
      verified_date: fd.get('verified_date'),
      deadline_date: fd.get('deadline_date'),
      is_featured: refs.editorForm.elements.is_featured.checked,
      remove_photo: state.editorRemovePhoto,
      remove_file_ids: Array.from(state.editorRemoveFileIds),
    };

    if (state.editorPhotoFile && state.editorPhotoBase64) {
      payload.photo_file = {
        name: state.editorPhotoFile.name,
        type: state.editorPhotoFile.type,
        dataBase64: state.editorPhotoBase64,
      };
    }

    if (state.editorNewFiles.length > 0) {
      payload.company_files = state.editorNewFiles.map((nf) => ({
        name: nf.name,
        type: nf.type,
        dataBase64: nf.dataBase64,
      }));
    }

    refs.editorSaveBtn.disabled = true;
    const prevBtnText = refs.editorSaveBtn.textContent;
    refs.editorSaveBtn.textContent = 'Uploading...';

    try {
      if (state.staticMode) {
        const ghCfg = getGithubSyncConfig();
        const existingItem = idVal
          ? (state.vacancies || []).find((v) => String(v.id) === String(idVal))
          : null;
        if (ghCfg.token && !existingItem?.localOnly) {
          const vacId = String(idVal || `vac-${Date.now()}`);
          const nowIso = new Date().toISOString();
          let pendingRecord = null;
          const commitRes = await commitSiteUpdate(
            `${idVal ? 'Update' : 'Publish'} vacancy: ${payload.company_name}`,
            async (overview, { uploadBlob, deletePaths }) => {
              const curIdx = overview.vacancies.findIndex((v) => String(v.id) === vacId);
              const cur = curIdx >= 0 ? overview.vacancies[curIdx] : null;
              let photoUrl = cur && !state.editorRemovePhoto ? cur.photo_url || '' : '';
              let photoFilename = cur && !state.editorRemovePhoto ? cur.photo_filename || '' : '';
              if (state.editorRemovePhoto && cur?.photo_url) {
                const oldP = relativeDataUrlToRepoPath(cur.photo_url);
                if (oldP) deletePaths.add(oldP);
              }
              if (state.editorPhotoFile && state.editorPhotoBase64) {
                if (cur?.photo_url) {
                  const oldP = relativeDataUrlToRepoPath(cur.photo_url);
                  if (oldP) deletePaths.add(oldP);
                }
                const pExt = safeFileExt(state.editorPhotoFile.name, '.png');
                const repoPhotoPath = `public/data/uploads/vacancies/${vacId}-${Date.now()}${pExt}`;
                await uploadBlob(repoPhotoPath, state.editorPhotoBase64);
                photoUrl = repoPathToRelativeDataUrl(repoPhotoPath);
                photoFilename = state.editorPhotoFile.name;
              }
              const keptFiles = [];
              for (const f of cur?.files || []) {
                if (state.editorRemoveFileIds.has(f.id)) {
                  const oldFp = relativeDataUrlToRepoPath(f.file_url);
                  if (oldFp) deletePaths.add(oldFp);
                } else {
                  keptFiles.push(f);
                }
              }
              for (let i = 0; i < state.editorNewFiles.length; i += 1) {
                const nf = state.editorNewFiles[i];
                const fExt = safeFileExt(nf.name, '.pdf');
                const fId = `vf-${Date.now()}-${i}`;
                const repoFilePath = `public/data/uploads/files/${fId}${fExt}`;
                await uploadBlob(repoFilePath, nf.dataBase64);
                keptFiles.push({
                  id: fId,
                  original_name: nf.name,
                  mime_type: nf.type,
                  size_bytes: nf.size || 0,
                  file_url: repoPathToRelativeDataUrl(repoFilePath),
                });
              }
              const desc =
                String(payload.description || '').trim() ||
                (photoUrl || keptFiles.length > 0
                  ? 'See attached company image and files for details.'
                  : '');
              const saved = {
                ...payload,
                id: vacId,
                description: desc,
                has_photo: photoUrl ? 1 : 0,
                photo_filename: photoFilename,
                photo_url: photoUrl,
                files: keptFiles,
                updated_at: nowIso,
              };
              if (curIdx >= 0) {
                overview.vacancies[curIdx] = saved;
              } else {
                overview.vacancies.unshift(saved);
              }
              pendingRecord = {
                ...saved,
                photo_data_url:
                  state.editorPhotoFile && state.editorPhotoBase64
                    ? refs.editPhotoImg.src
                    : existingItem?.photo_data_url || '',
              };
            }
          );
          state.pendingGithub.vacancies = [
            pendingRecord,
            ...state.pendingGithub.vacancies.filter((v) => String(v.id) !== vacId),
          ];
          startGithubDeployMonitor(commitRes.cfg, commitRes.commitSha);
          showToast(
            `Committed ${payload.company_name} to GitHub! Public for everyone in ~30–60s.`
          );
        } else {
          const localId = idVal || `local-${Date.now()}`;
          const existingLocal = existingItem;
          let photoDataUrl =
            existingLocal && !state.editorRemovePhoto ? existingLocal.photo_data_url || '' : '';
          let photoFilename =
            existingLocal && !state.editorRemovePhoto ? existingLocal.photo_filename || '' : '';
          if (state.editorPhotoFile && state.editorPhotoBase64) {
            photoDataUrl = refs.editPhotoImg.src;
            photoFilename = state.editorPhotoFile.name;
          }
          const keptExisting = state.editorExistingFiles.filter(
            (f) => !state.editorRemoveFileIds.has(f.id)
          );
          const newLocalFiles = state.editorNewFiles.map((nf, idx) => ({
            id: `file-${Date.now()}-${idx}`,
            original_name: nf.name,
            mime_type: nf.type,
            size_bytes: nf.size || 0,
            data_url: `data:${nf.type || 'application/octet-stream'};base64,${nf.dataBase64}`,
          }));
          const allFiles = [...keptExisting, ...newLocalFiles];
          const desc =
            String(payload.description || '').trim() ||
            (photoDataUrl || allFiles.length > 0
              ? 'See attached company image and files for details.'
              : '');
          await putStaticItem('vacancies', {
            ...payload,
            id: localId,
            description: desc,
            has_photo: photoDataUrl ? 1 : 0,
            photo_filename: photoFilename,
            photo_data_url: photoDataUrl,
            files: allFiles,
            updated_at: new Date().toISOString(),
          });
          showToast(
            'Saved in this browser only — connect GitHub token in Setup Public Sync so everyone sees it.'
          );
        }
      } else if (idVal) {
        await apiRequest(`./api/public/vacancies/${idVal}`, {
          method: 'PUT',
          body: payload,
        });
        showToast(`Updated ${payload.company_name} — ${payload.role_title}.`);
      } else {
        await apiRequest('./api/public/vacancies', {
          method: 'POST',
          body: payload,
        });
        showToast(`Published ${payload.vacancies_count} openings at ${payload.company_name}.`);
      }
      resetDirtyGuard();
      refs.editorDialog.close();
      await fetchVacancies();
    } catch (err) {
      refs.editorBanner.className = 'form-banner is-error';
      refs.editorBanner.textContent = err.message || 'Could not save vacancy.';
      refs.editorBanner.hidden = false;
      if (err.field && refs.editorForm.elements[err.field]) {
        refs.editorForm.elements[err.field].focus();
      }
    } finally {
      refs.editorSaveBtn.disabled = false;
      refs.editorSaveBtn.textContent = prevBtnText;
    }
  });

  refs.directImageFiles.addEventListener('change', async () => {
    const picked = Array.from(refs.directImageFiles.files || []);
    if (picked.length === 0) return;

    if (state.directUploadFiles.length + picked.length > 5) {
      refs.directImageFiles.setCustomValidity('Upload up to 5 direct images at once.');
      return;
    }

    for (const file of picked) {
      if (
        !ALLOWED_PHOTO_EXT_RE.test(file.name) ||
        file.size === 0 ||
        file.size > MAX_VACANCY_PHOTO_BYTES
      ) {
        refs.directImageFiles.setCustomValidity(
          'Images must be valid PNG, JPG, or WEBP files under 5 MB.'
        );
        return;
      }
    }

    try {
      for (const file of picked) {
        const dataUrl = await readFileAsDataUrl(file);
        state.directUploadFiles.push({
          name: file.name,
          type: file.type,
          size: file.size,
          dataUrl,
          dataBase64: dataUrl.slice(dataUrl.indexOf(',') + 1),
        });
      }
      refs.directImageFiles.setCustomValidity('');
      refs.directImageFiles.value = '';
      renderDirectUploadPreviews();
    } catch (err) {
      refs.directImageFiles.setCustomValidity(err.message);
    }
  });

  refs.directImageForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    refs.directImageBanner.hidden = true;

    if (state.directUploadFiles.length === 0) {
      refs.directImageFiles.setCustomValidity(
        'Please select at least one PNG, JPG, or WEBP image.'
      );
      refs.directImageFiles.dispatchEvent(new Event('invalid', { bubbles: false }));
      refs.directImageFiles.focus();
      refs.directImageBanner.className = 'form-banner is-error';
      refs.directImageBanner.textContent = 'Select 1 to 5 images to publish on the website.';
      refs.directImageBanner.hidden = false;
      return;
    }

    refs.directImageSaveBtn.disabled = true;
    const prevText = refs.directImageSaveBtn.textContent;
    refs.directImageSaveBtn.textContent = 'Publishing...';

    try {
      const fd = new FormData(refs.directImageForm);
      if (state.staticMode) {
        const now = new Date().toISOString();
        const todayStr = state.today || getLocalTodayDate();
        const count = state.directUploadFiles.length;
        const ghCfg = getGithubSyncConfig();
        if (ghCfg.token) {
          const titleStr = String(fd.get('title') || '').trim();
          const captionStr = String(fd.get('caption') || '').trim();
          const pendingNew = [];
          const commitRes = await commitSiteUpdate(
            `Publish ${count} direct vacancy image(s)`,
            async (overview, { uploadBlob }) => {
              for (let i = 0; i < count; i += 1) {
                const item = state.directUploadFiles[i];
                const imgId = `img-${Date.now()}-${i}`;
                const ext = safeFileExt(item.name, '.png');
                const repoPath = `public/data/uploads/images/${imgId}${ext}`;
                await uploadBlob(repoPath, item.dataBase64);
                const record = {
                  id: imgId,
                  title: titleStr,
                  caption: captionStr,
                  original_name: item.name,
                  mime_type: item.type,
                  size_bytes: item.size || 0,
                  posted_date: todayStr,
                  created_at: now,
                  image_url: repoPathToRelativeDataUrl(repoPath),
                };
                overview.directImages.unshift(record);
                pendingNew.push({ ...record, data_url: item.dataUrl });
              }
            }
          );
          state.pendingGithub.images = [...pendingNew, ...state.pendingGithub.images];
          state.directUploadFiles = [];
          refs.directImageDialog.close();
          startGithubDeployMonitor(commitRes.cfg, commitRes.commitSha);
          showToast(`Committed ${count} image(s) to GitHub — live for everyone in ~30–60s.`);
          await fetchVacancies();
          return;
        }
        for (let i = 0; i < count; i += 1) {
          const item = state.directUploadFiles[i];
          await putStaticItem('direct_images', {
            id: `img-${Date.now()}-${i}`,
            title: String(fd.get('title') || '').trim(),
            caption: String(fd.get('caption') || '').trim(),
            original_name: item.name,
            mime_type: item.type,
            size_bytes: item.size || 0,
            posted_date: todayStr,
            created_at: now,
            data_url: item.dataUrl,
          });
        }
        state.directUploadFiles = [];
        refs.directImageDialog.close();
        showToast(
          `Saved ${count} image(s) in this browser only — setup GitHub Token so everyone sees uploads.`
        );
        await fetchVacancies();
        return;
      }

      const res = await apiRequest('./api/public/images', {
        method: 'POST',
        body: {
          title: fd.get('title') || '',
          caption: fd.get('caption') || '',
          images: state.directUploadFiles.map((f) => ({
            name: f.name,
            type: f.type,
            dataBase64: f.dataBase64,
          })),
        },
      });
      state.directUploadFiles = [];
      refs.directImageDialog.close();
      showToast(`Published ${res.images?.length || 1} direct image(s) live on the website.`);
      await fetchVacancies();
    } catch (err) {
      refs.directImageBanner.className = 'form-banner is-error';
      refs.directImageBanner.textContent = err.message || 'Could not upload direct images.';
      refs.directImageBanner.hidden = false;
    } finally {
      refs.directImageSaveBtn.disabled = false;
      refs.directImageSaveBtn.textContent = prevText;
    }
  });

  refs.deleteDialog.addEventListener('close', async () => {
    const action = refs.deleteDialog.returnValue;
    refs.deleteDialog.returnValue = '';
    const pending = state.pendingDelete;
    state.pendingDelete = null;

    if (action === 'delete' && pending) {
      try {
        if (state.staticMode) {
          const cfg = getGithubSyncConfig();
          if (!pending.item?.localOnly && cfg.token) {
            const targetId = String(pending.id);
            const commitRes = await commitSiteUpdate(
              `Remove ${pending.kind === 'image' ? 'direct image' : 'vacancy'} ${targetId}`,
              async (overview, { deletePaths }) => {
                if (pending.kind === 'image') {
                  const found = overview.directImages.find((x) => String(x.id) === targetId);
                  if (found?.image_url) {
                    const p = relativeDataUrlToRepoPath(found.image_url);
                    if (p) deletePaths.add(p);
                  }
                  overview.directImages = overview.directImages.filter(
                    (x) => String(x.id) !== targetId
                  );
                } else {
                  const found = overview.vacancies.find((x) => String(x.id) === targetId);
                  if (found?.photo_url) {
                    const p = relativeDataUrlToRepoPath(found.photo_url);
                    if (p) deletePaths.add(p);
                  }
                  for (const f of found?.files || []) {
                    const fp = relativeDataUrlToRepoPath(f.file_url);
                    if (fp) deletePaths.add(fp);
                  }
                  overview.vacancies = overview.vacancies.filter(
                    (x) => String(x.id) !== targetId
                  );
                }
              }
            );
            if (pending.kind === 'image') {
              state.pendingGithub.deletedImageIds.add(targetId);
              state.pendingGithub.images = state.pendingGithub.images.filter(
                (x) => String(x.id) !== targetId
              );
            } else {
              state.pendingGithub.deletedVacancyIds.add(targetId);
              state.pendingGithub.vacancies = state.pendingGithub.vacancies.filter(
                (x) => String(x.id) !== targetId
              );
            }
            startGithubDeployMonitor(commitRes.cfg, commitRes.commitSha);
            showToast('Removal committed to GitHub — live update in ~30–60s.');
          } else {
            await deleteStaticItem(
              pending.kind === 'image' ? 'direct_images' : 'vacancies',
              pending.id
            );
            showToast(
              pending.kind === 'image' ? 'Direct image removed.' : 'Company vacancy removed.'
            );
          }
        } else if (pending.kind === 'image') {
          await apiRequest(`./api/public/images/${pending.id}`, {
            method: 'DELETE',
          });
          showToast('Direct website image removed.');
        } else {
          await apiRequest(`./api/public/vacancies/${pending.id}`, {
            method: 'DELETE',
          });
          showToast('Company vacancy removed.');
        }
        await fetchVacancies();
      } catch (err) {
        showToast(err.message);
      }
    }
  });

  refs.viewCardsBtn.addEventListener('click', () => {
    state.viewMode = 'cards';
    refs.viewCardsBtn.setAttribute('aria-pressed', 'true');
    refs.viewTableBtn.setAttribute('aria-pressed', 'false');
    renderVacancies();
  });

  refs.viewTableBtn.addEventListener('click', () => {
    state.viewMode = 'table';
    refs.viewCardsBtn.setAttribute('aria-pressed', 'false');
    refs.viewTableBtn.setAttribute('aria-pressed', 'true');
    renderVacancies();
  });

  refs.detailApplyBtn.addEventListener('click', () => {
    const v = state.activeVacancy;
    refs.detailDialog.close();
    if (v) openApplyModal(v);
  });

  refs.genResumeFile.addEventListener('change', () => {
    validateFileInput(refs.genResumeFile, refs.genFileSelected, refs.genFileName);
  });
  refs.genFileClear.addEventListener('click', () => {
    resetFileSelection(refs.genResumeFile, refs.genFileSelected, refs.genFileName);
    refs.genResumeFile.focus();
  });

  refs.applyResumeFile.addEventListener('change', () => {
    validateFileInput(refs.applyResumeFile, refs.applyFileSelected, refs.applyFileName);
  });
  refs.applyFileClear.addEventListener('click', () => {
    resetFileSelection(refs.applyResumeFile, refs.applyFileSelected, refs.applyFileName);
    refs.applyResumeFile.focus();
  });

  refs.applyForm.addEventListener('submit', (e) => {
    e.preventDefault();
    submitCandidateForm(
      refs.applyForm,
      refs.applyFormBanner,
      refs.applySubmitBtn,
      {
        input: refs.applyResumeFile,
        row: refs.applyFileSelected,
        nameEl: refs.applyFileName,
      },
      refs.applyTargetLabel.textContent
    );
  });

  refs.generalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const submitBtn = refs.generalForm.querySelector('button[type="submit"]');
    submitCandidateForm(
      refs.generalForm,
      refs.generalFormBanner,
      submitBtn,
      {
        input: refs.genResumeFile,
        row: refs.genFileSelected,
        nameEl: refs.genFileName,
      }
    );
  });
}

function init() {
  initResponsiveNavbar();
  initDialogEnhancements();
  initFormValidationAria();
  initThemePreferenceControl(refs.themeSelect);
  bindEvents();
  fetchVacancies();
}

init();
