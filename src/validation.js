'use strict';

const path = require('node:path');
const { toLocalDateString } = require('./db');

const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const MAX_VACANCY_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_VACANCY_FILE_BYTES = 5 * 1024 * 1024;
const MAX_VACANCY_FILES_PER_REQUEST = 5;
const MAX_DIRECT_IMAGES_PER_REQUEST = 5;

const ALLOWED_VACANCY_DOC_TYPES = {
  '.pdf': {
    mime: 'application/pdf',
    checkMagic: (buf) => buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-',
  },
  '.doc': {
    mime: 'application/msword',
    checkMagic: (buf) =>
      buf.length >= 4 &&
      buf[0] === 0xd0 &&
      buf[1] === 0xcf &&
      buf[2] === 0x11 &&
      buf[3] === 0xe0,
  },
  '.docx': {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    checkMagic: (buf) => buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b,
  },
  '.xls': {
    mime: 'application/vnd.ms-excel',
    checkMagic: (buf) =>
      buf.length >= 4 &&
      buf[0] === 0xd0 &&
      buf[1] === 0xcf &&
      buf[2] === 0x11 &&
      buf[3] === 0xe0,
  },
  '.xlsx': {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    checkMagic: (buf) => buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b,
  },
  '.csv': {
    mime: 'text/csv',
    checkMagic: (buf) => !buf.includes(0),
  },
  '.txt': {
    mime: 'text/plain',
    checkMagic: (buf) => !buf.includes(0),
  },
};

const ALLOWED_VACANCY_PHOTO_TYPES = {
  '.png': {
    mime: 'image/png',
    checkMagic: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  },
  '.jpg': {
    mime: 'image/jpeg',
    checkMagic: (buf) =>
      buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  '.jpeg': {
    mime: 'image/jpeg',
    checkMagic: (buf) =>
      buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  '.webp': {
    mime: 'image/webp',
    checkMagic: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP',
  },
};

const ALLOWED_RESUME_TYPES = {
  '.pdf': {
    mime: 'application/pdf',
    checkMagic: (buf) => buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-',
  },
  '.doc': {
    mime: 'application/msword',
    checkMagic: (buf) =>
      buf.length >= 4 &&
      buf[0] === 0xd0 &&
      buf[1] === 0xcf &&
      buf[2] === 0x11 &&
      buf[3] === 0xe0,
  },
  '.docx': {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    checkMagic: (buf) => buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b,
  },
};

const VALID_WORK_MODES = new Set(['On-site', 'Hybrid', 'Remote']);
const VALID_EMPLOYMENT_TYPES = new Set([
  'Full-time',
  'Contract',
  'Part-time',
  'Internship',
]);
const VALID_VACANCY_STATUSES = new Set(['Active', 'Urgent', 'Paused', 'Closed']);
const VALID_APPLICATION_STATUSES = new Set([
  'New',
  'Shortlisted',
  'Interview',
  'Placed',
  'Archived',
]);

const EDITABLE_SETTING_KEYS = [
  'consultancy_name',
  'tagline',
  'hero_subtitle',
  'admin_display_name',
  'admin_title',
  'contact_email',
  'contact_phone',
  'whatsapp_number',
  'office_address',
  'office_hours',
  'about_summary',
];

/**
 * Normalizes a string input by trimming and bounding its length.
 * @param {unknown} value
 * @param {number} maxLen
 * @returns {string}
 */
function cleanText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

/**
 * Validates an optional HTTP/HTTPS URL to block unsafe schemes like javascript:.
 * @param {unknown} rawUrl
 * @returns {{ ok: boolean, value: string }}
 */
function sanitizeHttpUrl(rawUrl) {
  const str = cleanText(rawUrl, 500);
  if (!str) return { ok: true, value: '' };
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, value: '' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, value: '' };
  }
}

/**
 * Validates an email address format conservatively.
 * @param {unknown} value
 * @returns {boolean}
 */
function isValidEmail(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/**
 * Validates YYYY-MM-DD calendar date format.
 * @param {unknown} value
 * @returns {boolean}
 */
function isValidDateString(value) {
  if (typeof value !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

/**
 * Validates an optional uploaded vacancy photo payload ({ name, type, dataBase64 }).
 * Strictly permits PNG, JPEG, and WEBP images (never SVG) with magic-byte checks.
 * @param {unknown} rawPhoto
 * @returns {{ ok: true, file: null | { originalName: string, ext: string, mimeType: string, buffer: Buffer } } | { ok: false, error: string, field: string }}
 */
function validateVacancyPhoto(rawPhoto) {
  if (rawPhoto === undefined || rawPhoto === null) {
    return { ok: true, file: null };
  }
  if (typeof rawPhoto !== 'object' || Array.isArray(rawPhoto)) {
    return { ok: false, error: 'Invalid vacancy photo payload.', field: 'photo_file' };
  }

  const baseName = path
    .basename(cleanText(rawPhoto.name, 160))
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .trim();
  const ext = path.extname(baseName).toLowerCase();
  const spec = ALLOWED_VACANCY_PHOTO_TYPES[ext];
  if (!baseName || !spec) {
    return {
      ok: false,
      error: 'Please upload a PNG, JPG, or WEBP vacancy photo.',
      field: 'photo_file',
    };
  }

  if (typeof rawPhoto.dataBase64 !== 'string' || !rawPhoto.dataBase64.trim()) {
    return { ok: false, error: 'Uploaded photo appears empty.', field: 'photo_file' };
  }

  const cleanedB64 = rawPhoto.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
  const buffer = Buffer.from(cleanedB64, 'base64');
  if (!buffer.length || buffer.length > MAX_VACANCY_PHOTO_BYTES) {
    return {
      ok: false,
      error: 'Vacancy photo must be non-empty and under 5 MB.',
      field: 'photo_file',
    };
  }

  if (!spec.checkMagic(buffer)) {
    return {
      ok: false,
      error: `Image content does not match a valid ${ext.slice(1).toUpperCase()} file.`,
      field: 'photo_file',
    };
  }

  return {
    ok: true,
    file: {
      originalName: baseName,
      ext,
      mimeType: spec.mime,
      buffer,
    },
  };
}

/**
 * Validates optional uploaded company directory document files (up to 5 files, 5 MB each).
 * @param {unknown} rawFiles
 * @returns {{ ok: true, files: Array<{ originalName: string, ext: string, mimeType: string, buffer: Buffer }> } | { ok: false, error: string, field: string }}
 */
function validateVacancyFiles(rawFiles) {
  if (rawFiles === undefined || rawFiles === null) {
    return { ok: true, files: [] };
  }
  if (!Array.isArray(rawFiles)) {
    return { ok: false, error: 'Invalid company files payload.', field: 'company_files' };
  }
  if (rawFiles.length > MAX_VACANCY_FILES_PER_REQUEST) {
    return {
      ok: false,
      error: `Upload up to ${MAX_VACANCY_FILES_PER_REQUEST} company files per save.`,
      field: 'company_files',
    };
  }

  const parsed = [];
  for (const item of rawFiles) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: 'Invalid company file entry.', field: 'company_files' };
    }
    const baseName = path
      .basename(cleanText(item.name, 160))
      .replace(/[^a-zA-Z0-9._ -]/g, '_')
      .trim();
    const ext = path.extname(baseName).toLowerCase();
    const spec = ALLOWED_VACANCY_DOC_TYPES[ext];
    if (!baseName || !spec) {
      return {
        ok: false,
        error: 'Company files must be PDF, DOC, DOCX, XLS, XLSX, CSV, or TXT.',
        field: 'company_files',
      };
    }

    if (typeof item.dataBase64 !== 'string' || !item.dataBase64.trim()) {
      return {
        ok: false,
        error: `Company file "${baseName}" appears empty.`,
        field: 'company_files',
      };
    }

    const cleanedB64 = item.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const buffer = Buffer.from(cleanedB64, 'base64');
    if (!buffer.length || buffer.length > MAX_VACANCY_FILE_BYTES) {
      return {
        ok: false,
        error: `Company file "${baseName}" must be non-empty and under 5 MB.`,
        field: 'company_files',
      };
    }

    if (!spec.checkMagic(buffer)) {
      return {
        ok: false,
        error: `File "${baseName}" content does not match a valid ${ext.slice(1).toUpperCase()} document.`,
        field: 'company_files',
      };
    }

    parsed.push({
      originalName: baseName,
      ext,
      mimeType: spec.mime,
      buffer,
    });
  }

  return { ok: true, files: parsed };
}

/**
 * Validates and normalizes a vacancy payload from admin forms.
 * @param {Record<string, unknown>} body
 * @param {{ hasExistingPhoto?: boolean, existingFileCount?: number }} [options]
 * @returns {{ ok: true, data: Record<string, unknown> } | { ok: false, error: string, field?: string }}
 */
function validateVacancyPayload(body, options = {}) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request payload.' };
  }

  const company_name = cleanText(body.company_name, 140);
  if (company_name.length < 2) {
    return { ok: false, error: 'Company name must be at least 2 characters.', field: 'company_name' };
  }

  const company_sector = cleanText(body.company_sector, 80);
  if (!company_sector) {
    return { ok: false, error: 'Industry / sector is required.', field: 'company_sector' };
  }

  const role_title = cleanText(body.role_title, 160);
  if (role_title.length < 2) {
    return { ok: false, error: 'Job role / vacancy title is required.', field: 'role_title' };
  }

  const location = cleanText(body.location, 120);
  if (!location) {
    return { ok: false, error: 'City / work location is required.', field: 'location' };
  }

  const rawCount = Number(body.vacancies_count);
  if (!Number.isInteger(rawCount) || rawCount < 1 || rawCount > 5000) {
    return {
      ok: false,
      error: 'Number of vacancies must be a whole number between 1 and 5000.',
      field: 'vacancies_count',
    };
  }

  const work_mode = cleanText(body.work_mode || 'On-site', 40);
  if (!VALID_WORK_MODES.has(work_mode)) {
    return { ok: false, error: 'Invalid work mode selected.', field: 'work_mode' };
  }

  const employment_type = cleanText(body.employment_type || 'Full-time', 40);
  if (!VALID_EMPLOYMENT_TYPES.has(employment_type)) {
    return { ok: false, error: 'Invalid employment type selected.', field: 'employment_type' };
  }

  const status = cleanText(body.status || 'Active', 40);
  if (!VALID_VACANCY_STATUSES.has(status)) {
    return { ok: false, error: 'Invalid vacancy status selected.', field: 'status' };
  }

  const experience_range = cleanText(body.experience_range, 80);
  if (!experience_range) {
    return { ok: false, error: 'Experience range is required.', field: 'experience_range' };
  }

  const salary_range = cleanText(body.salary_range, 100);
  if (!salary_range) {
    return { ok: false, error: 'Salary / package range is required.', field: 'salary_range' };
  }

  const photoCheck = validateVacancyPhoto(body.photo_file);
  if (!photoCheck.ok) {
    return { ok: false, error: photoCheck.error, field: photoCheck.field };
  }

  const filesCheck = validateVacancyFiles(body.company_files);
  if (!filesCheck.ok) {
    return { ok: false, error: filesCheck.error, field: filesCheck.field };
  }

  const removeFileIds = Array.isArray(body.remove_file_ids)
    ? body.remove_file_ids
        .map((x) => Number(x))
        .filter((n) => Number.isInteger(n) && n > 0)
    : [];
  const removeSet = new Set(removeFileIds);
  const remainingExistingFiles = Math.max(
    0,
    (options.existingFileCount || 0) - removeSet.size
  );

  const removePhoto = Boolean(body.remove_photo);
  const hasPhoto = Boolean(
    photoCheck.file || (!removePhoto && options.hasExistingPhoto)
  );
  const hasFiles = Boolean(filesCheck.files.length > 0 || remainingExistingFiles > 0);

  let description = cleanText(body.description, 3000);
  if (!description && (hasPhoto || hasFiles)) {
    description = 'See attached company image and files for details.';
  } else if (description.length < 10) {
    return {
      ok: false,
      error: 'Role description must be at least 10 characters (or upload a company image/file).',
      field: 'description',
    };
  }

  const websiteCheck = sanitizeHttpUrl(body.company_website);
  if (!websiteCheck.ok) {
    return {
      ok: false,
      error: 'Company website must start with http:// or https://.',
      field: 'company_website',
    };
  }

  const verified_date = cleanText(body.verified_date, 20) || toLocalDateString();
  if (!isValidDateString(verified_date)) {
    return {
      ok: false,
      error: 'Verified update date must use YYYY-MM-DD format.',
      field: 'verified_date',
    };
  }

  const deadline_date = cleanText(body.deadline_date, 20);
  if (deadline_date && !isValidDateString(deadline_date)) {
    return {
      ok: false,
      error: 'Application deadline must use YYYY-MM-DD format.',
      field: 'deadline_date',
    };
  }

  const skills = cleanText(body.skills, 400)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20)
    .join(', ');

  return {
    ok: true,
    data: {
      company_name,
      company_sector,
      company_summary: cleanText(body.company_summary, 600),
      company_website: websiteCheck.value,
      role_title,
      vacancies_count: rawCount,
      location,
      work_mode,
      employment_type,
      experience_range,
      salary_range,
      qualification: cleanText(body.qualification, 250),
      skills,
      description,
      apply_instructions: cleanText(body.apply_instructions, 1000),
      hr_contact_internal: cleanText(body.hr_contact_internal, 300),
      status,
      is_featured: body.is_featured ? 1 : 0,
      deadline_date,
      verified_date,
      photo_file: photoCheck.file,
      remove_photo: removePhoto,
      company_files: filesCheck.files,
      remove_file_ids: Array.from(removeSet),
    },
  };
}

/**
 * Validates an optional uploaded resume file payload ({ name, type, dataBase64 }).
 * @param {unknown} rawFile
 * @returns {{ ok: true, file: null | { originalName: string, ext: string, mimeType: string, buffer: Buffer } } | { ok: false, error: string, field: string }}
 */
function validateResumeFile(rawFile) {
  if (rawFile === undefined || rawFile === null) {
    return { ok: true, file: null };
  }
  if (typeof rawFile !== 'object' || Array.isArray(rawFile)) {
    return { ok: false, error: 'Invalid resume file payload.', field: 'resume_file' };
  }

  const baseName = path
    .basename(cleanText(rawFile.name, 160))
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .trim();
  const ext = path.extname(baseName).toLowerCase();
  const spec = ALLOWED_RESUME_TYPES[ext];
  if (!baseName || !spec) {
    return {
      ok: false,
      error: 'Please upload a PDF, DOC, or DOCX resume file.',
      field: 'resume_file',
    };
  }

  if (typeof rawFile.dataBase64 !== 'string' || !rawFile.dataBase64.trim()) {
    return { ok: false, error: 'Uploaded resume file appears empty.', field: 'resume_file' };
  }

  // Strip optional data URI prefix if present
  const cleanedB64 = rawFile.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
  const buffer = Buffer.from(cleanedB64, 'base64');
  if (!buffer.length || buffer.length > MAX_RESUME_BYTES) {
    return {
      ok: false,
      error: 'Resume file must be non-empty and under 5 MB.',
      field: 'resume_file',
    };
  }

  if (!spec.checkMagic(buffer)) {
    return {
      ok: false,
      error: `File content does not match a valid ${ext.slice(1).toUpperCase()} document.`,
      field: 'resume_file',
    };
  }

  return {
    ok: true,
    file: {
      originalName: baseName,
      ext,
      mimeType: spec.mime,
      buffer,
    },
  };
}

/**
 * Validates candidate application / callback submission.
 * @param {Record<string, unknown>} body
 * @returns {{ ok: true, data: Record<string, unknown> } | { ok: false, error: string, field?: string }}
 */
function validateApplicationPayload(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request payload.' };
  }

  // Honeypot anti-spam trap
  if (typeof body.website_hp === 'string' && body.website_hp.trim() !== '') {
    return { ok: false, error: 'Unable to submit form.' };
  }

  const candidate_name = cleanText(body.candidate_name, 120);
  if (candidate_name.length < 2) {
    return { ok: false, error: 'Please enter your full name.', field: 'candidate_name' };
  }

  const candidate_email = cleanText(body.candidate_email, 254);
  if (!isValidEmail(candidate_email)) {
    return { ok: false, error: 'Please enter a valid email address.', field: 'candidate_email' };
  }

  const candidate_phone = cleanText(body.candidate_phone, 40);
  if (candidate_phone.replace(/[^\d+]/g, '').length < 7) {
    return { ok: false, error: 'Please enter a valid contact phone number.', field: 'candidate_phone' };
  }

  const resumeCheck = sanitizeHttpUrl(body.resume_url);
  if (!resumeCheck.ok) {
    return {
      ok: false,
      error: 'LinkedIn / Profile URL must start with http:// or https://.',
      field: 'resume_url',
    };
  }

  const fileCheck = validateResumeFile(body.resume_file);
  if (!fileCheck.ok) {
    return { ok: false, error: fileCheck.error, field: fileCheck.field };
  }

  let vacancy_id = null;
  if (body.vacancy_id !== undefined && body.vacancy_id !== null && body.vacancy_id !== '') {
    const parsedId = Number(body.vacancy_id);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return { ok: false, error: 'Invalid vacancy reference.' };
    }
    vacancy_id = parsedId;
  }

  return {
    ok: true,
    data: {
      vacancy_id,
      candidate_name,
      candidate_email,
      candidate_phone,
      candidate_city: cleanText(body.candidate_city, 100),
      experience_years: cleanText(body.experience_years, 50),
      current_role: cleanText(body.current_role, 120),
      skills: cleanText(body.skills, 300),
      resume_url: resumeCheck.value,
      resume_file: fileCheck.file,
      message: cleanText(body.message, 1500),
    },
  };
}

/**
 * Validates consultancy & admin contact profile settings update.
 * @param {Record<string, unknown>} body
 * @returns {{ ok: true, data: Record<string, string> } | { ok: false, error: string, field?: string }}
 */
function validateSettingsPayload(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid settings payload.' };
  }

  const data = {};
  for (const key of EDITABLE_SETTING_KEYS) {
    data[key] = cleanText(body[key], key === 'about_summary' || key === 'hero_subtitle' ? 1200 : 300);
  }

  if (data.consultancy_name.length < 2) {
    return {
      ok: false,
      error: 'Consultancy name must be at least 2 characters.',
      field: 'consultancy_name',
    };
  }

  if (data.contact_email && !isValidEmail(data.contact_email)) {
    return {
      ok: false,
      error: 'Contact email must be a valid email address.',
      field: 'contact_email',
    };
  }

  if (!data.admin_display_name) {
    return {
      ok: false,
      error: 'Admin / Lead Consultant name is required.',
      field: 'admin_display_name',
    };
  }

  return { ok: true, data };
}

/**
 * Validates one or more direct public image uploads with optional caption/title.
 * @param {Record<string, unknown>} body
 * @returns {{ ok: true, data: { title: string, caption: string, posted_date: string, images: Array<{ originalName: string, ext: string, mimeType: string, buffer: Buffer }> } } | { ok: false, error: string, field?: string }}
 */
function validateDirectImagesPayload(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid image upload payload.' };
  }

  const rawImages = body.images;
  if (!Array.isArray(rawImages) || rawImages.length === 0) {
    return {
      ok: false,
      error: 'Please choose at least one PNG, JPG, or WEBP image to publish.',
      field: 'images',
    };
  }
  if (rawImages.length > MAX_DIRECT_IMAGES_PER_REQUEST) {
    return {
      ok: false,
      error: `Upload up to ${MAX_DIRECT_IMAGES_PER_REQUEST} direct images at a time.`,
      field: 'images',
    };
  }

  const parsedImages = [];
  for (const item of rawImages) {
    const check = validateVacancyPhoto(item);
    if (!check.ok) {
      return { ok: false, error: check.error, field: 'images' };
    }
    if (!check.file) {
      return {
        ok: false,
        error: 'Each selected image must contain a valid PNG, JPG, or WEBP file.',
        field: 'images',
      };
    }
    parsedImages.push(check.file);
  }

  const posted_date = cleanText(body.posted_date, 20) || toLocalDateString();
  if (!isValidDateString(posted_date)) {
    return {
      ok: false,
      error: 'Posted date must use YYYY-MM-DD format.',
      field: 'posted_date',
    };
  }

  return {
    ok: true,
    data: {
      title: cleanText(body.title, 140),
      caption: cleanText(body.caption, 400),
      posted_date,
      images: parsedImages,
    },
  };
}

module.exports = {
  VALID_WORK_MODES,
  VALID_EMPLOYMENT_TYPES,
  VALID_VACANCY_STATUSES,
  VALID_APPLICATION_STATUSES,
  EDITABLE_SETTING_KEYS,
  cleanText,
  sanitizeHttpUrl,
  isValidEmail,
  isValidDateString,
  validateResumeFile,
  validateVacancyPhoto,
  validateVacancyFiles,
  validateDirectImagesPayload,
  validateVacancyPayload,
  validateApplicationPayload,
  validateSettingsPayload,
};
