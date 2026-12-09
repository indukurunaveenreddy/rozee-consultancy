'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');
const { getDefaultDataDir, getSettingsMap, logActivity, toLocalDateString } = require('./db');
const {
  VALID_VACANCY_STATUSES,
  cleanText,
  validateDirectImagesPayload,
  validateVacancyPayload,
  validateApplicationPayload,
} = require('./validation');

const PUBLIC_VACANCY_COLUMNS = `
  id, company_name, company_sector, company_summary, company_website,
  role_title, vacancies_count, location, work_mode, employment_type,
  experience_range, salary_range, qualification, skills,
  description, apply_instructions, status, is_featured,
  deadline_date, verified_date, photo_filename,
  CASE WHEN photo_stored_name != '' THEN 1 ELSE 0 END AS has_photo,
  created_at, updated_at
`;

const MAX_JSON_BODY_BYTES = 1024 * 256; // 256 KB
const MAX_UPLOAD_BODY_BYTES = 36 * 1024 * 1024; // Supports direct image batches or company image + files

/**
 * Validates Sec-Fetch-Site when present to block cross-site state changes.
 * @param {import('node:http').IncomingMessage} req
 * @returns {boolean}
 */
function isAllowedFetchSite(req) {
  const site = req.headers['sec-fetch-site'];
  if (!site) return true;
  return site === 'same-origin' || site === 'same-site' || site === 'none';
}

/**
 * Reads and parses a JSON request body with a strict byte ceiling.
 * @param {import('node:http').IncomingMessage} req
 * @param {number} [maxBytes]
 * @returns {Promise<Record<string, unknown>>}
 */
function readJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        const err = new Error('Payload too large.');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('JSON body must be an object.');
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch {
        const err = new Error('Malformed JSON request body.');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (err) => reject(err));
  });
}

/**
 * Sends a JSON response with explicit nosniff & no-store caching on API responses.
 * @param {import('node:http').ServerResponse} res
 * @param {number} statusCode
 * @param {unknown} payload
 * @param {Record<string, string | string[]>} [extraHeaders]
 */
function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value);
  }
  res.writeHead(statusCode);
  res.end(body);
}

/**
 * Escapes a single CSV field safely (RFC 4180 + formula-injection neutralization).
 * @param {unknown} value
 * @returns {string}
 */
function escapeCsvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Parses a positive integer ID from a URL path segment.
 * @param {string} rawId
 * @returns {number | null}
 */
function parseIdParam(rawId) {
  if (!/^\d+$/.test(rawId)) return null;
  const num = Number(rawId);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

/**
 * Attaches public file metadata arrays (`files: [...]`) to a list of vacancy rows.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {Array<Record<string, unknown>>} vacancies
 */
function attachVacancyFiles(db, vacancies) {
  if (!Array.isArray(vacancies) || vacancies.length === 0) return vacancies;
  const ids = vacancies.map((v) => v.id);
  const placeholders = ids.map(() => '?').join(', ');
  const fileRows = db
    .prepare(
      `SELECT id, vacancy_id, original_name, mime_type, size_bytes, created_at
       FROM vacancy_files
       WHERE vacancy_id IN (${placeholders})
       ORDER BY id ASC`
    )
    .all(...ids);

  const byVacancy = new Map();
  for (const f of fileRows) {
    if (!byVacancy.has(f.vacancy_id)) byVacancy.set(f.vacancy_id, []);
    byVacancy.get(f.vacancy_id).push({
      id: f.id,
      original_name: f.original_name,
      mime_type: f.mime_type,
      size_bytes: f.size_bytes,
      created_at: f.created_at,
    });
  }

  for (const v of vacancies) {
    v.files = byVacancy.get(v.id) || [];
  }
  return vacancies;
}

function removeStoredFile(dir, storedName) {
  if (!storedName) return;
  try {
    fs.unlinkSync(path.join(dir, path.basename(storedName)));
  } catch {
    // Ignore if already absent
  }
}

/**
 * Streams or sends a public stored image safely with open same-origin/cross-origin read policy.
 * @param {import('node:http').ServerResponse} res
 * @param {string} method
 * @param {string} dir
 * @param {string} storedName
 * @param {string} mimeType
 * @param {string} notFoundMessage
 */
function sendStoredImage(res, method, dir, storedName, mimeType, notFoundMessage) {
  if (!storedName) {
    sendJson(res, 404, { error: notFoundMessage });
    return;
  }
  const safeStored = path.basename(storedName);
  const fullFile = path.resolve(dir, safeStored);
  if (
    !fullFile.startsWith(path.resolve(dir) + path.sep) ||
    !fs.existsSync(fullFile)
  ) {
    sendJson(res, 404, { error: notFoundMessage });
    return;
  }
  const imgBuf = fs.readFileSync(fullFile);
  res.setHeader('Content-Type', mimeType || 'image/jpeg');
  res.setHeader('Content-Length', String(imgBuf.length));
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.writeHead(200);
  res.end(method === 'HEAD' ? undefined : imgBuf);
}

/**
 * Builds the API request handler bound to a SQLite database instance.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ resumesDir?: string, photosDir?: string, filesDir?: string, directImagesDir?: string }} [options]
 */
function createApiHandler(db, options = {}) {
  const defaultDataDir = getDefaultDataDir();
  const resumesDir =
    options.resumesDir || path.join(defaultDataDir, 'resumes');
  const photosDir =
    options.photosDir || path.join(defaultDataDir, 'vacancy-photos');
  const filesDir =
    options.filesDir || path.join(defaultDataDir, 'vacancy-files');
  const directImagesDir =
    options.directImagesDir || path.join(defaultDataDir, 'direct-images');

  return async function handleApiRequest(req, res) {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = parsedUrl.pathname;
    const method = (req.method || 'GET').toUpperCase();

    if (method !== 'GET' && method !== 'HEAD' && !isAllowedFetchSite(req)) {
      sendJson(res, 403, { error: 'Cross-site state-changing request blocked.' });
      return;
    }

    try {
      if (method === 'GET' && pathname === '/api/public/overview') {
        const todayStr = toLocalDateString();
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const weekAgoStr = toLocalDateString(weekAgo);

        const settings = getSettingsMap(db);
        const allOpenRows = db
          .prepare(
            `SELECT ${PUBLIC_VACANCY_COLUMNS}
             FROM vacancies
             WHERE status IN ('Active', 'Urgent')
             ORDER BY
               CASE WHEN status = 'Urgent' THEN 0 ELSE 1 END,
               verified_date DESC,
               is_featured DESC,
               updated_at DESC`
          )
          .all();

        const uniqueCompanies = new Set();
        const uniqueSectors = new Set();
        let totalOpenSeats = 0;
        let updatedTodayCount = 0;
        let updatedTodaySeats = 0;
        let lastUpdatedAt = '';

        for (const row of allOpenRows) {
          uniqueCompanies.add(row.company_name.toLowerCase());
          uniqueSectors.add(row.company_sector);
          totalOpenSeats += Number(row.vacancies_count) || 0;
          if (row.verified_date === todayStr) {
            updatedTodayCount += 1;
            updatedTodaySeats += Number(row.vacancies_count) || 0;
          }
          if (!lastUpdatedAt || row.updated_at > lastUpdatedAt) {
            lastUpdatedAt = row.updated_at;
          }
        }

        const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
        const sector = (parsedUrl.searchParams.get('sector') || '').trim();
        const workMode = (parsedUrl.searchParams.get('workMode') || '').trim();
        const dateScope = (parsedUrl.searchParams.get('dateScope') || 'all').trim();
        const sort = (parsedUrl.searchParams.get('sort') || 'latest').trim();

        const filtered = allOpenRows.filter((row) => {
          if (sector && sector !== 'All' && row.company_sector !== sector) {
            return false;
          }
          if (workMode && workMode !== 'All' && row.work_mode !== workMode) {
            return false;
          }
          if (dateScope === 'today' && row.verified_date !== todayStr) {
            return false;
          }
          if (dateScope === 'week' && row.verified_date < weekAgoStr) {
            return false;
          }
          if (q) {
            const haystack = [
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
            if (!haystack.includes(q)) return false;
          }
          return true;
        });

        if (sort === 'seats') {
          filtered.sort((a, b) => b.vacancies_count - a.vacancies_count);
        } else if (sort === 'company') {
          filtered.sort((a, b) => a.company_name.localeCompare(b.company_name));
        } else if (sort === 'urgent') {
          filtered.sort((a, b) => {
            const scoreA = a.status === 'Urgent' ? 0 : 1;
            const scoreB = b.status === 'Urgent' ? 0 : 1;
            if (scoreA !== scoreB) return scoreA - scoreB;
            return b.verified_date.localeCompare(a.verified_date);
          });
        } else {
          filtered.sort((a, b) => {
            if (a.verified_date !== b.verified_date) {
              return b.verified_date.localeCompare(a.verified_date);
            }
            if (a.status !== b.status) {
              return a.status === 'Urgent' ? -1 : 1;
            }
            if (a.is_featured !== b.is_featured) {
              return b.is_featured - a.is_featured;
            }
            return b.updated_at.localeCompare(a.updated_at);
          });
        }

        attachVacancyFiles(db, filtered);

        const directImages = db
          .prepare(
            `SELECT id, title, caption, original_name, mime_type, size_bytes, posted_date, created_at
             FROM direct_images
             ORDER BY posted_date DESC, id DESC`
          )
          .all();

        sendJson(res, 200, {
          today: todayStr,
          settings,
          stats: {
            activeListings: allOpenRows.length,
            activeCompanies: uniqueCompanies.size,
            totalOpenSeats,
            updatedTodayCount,
            updatedTodaySeats,
            sectorsCount: uniqueSectors.size,
            directImagesCount: directImages.length,
            lastUpdatedAt,
          },
          sectors: Array.from(uniqueSectors).sort((a, b) => a.localeCompare(b)),
          vacancies: filtered,
          directImages,
        });
        return;
      }

      if (method === 'POST' && pathname === '/api/public/images') {
        const body = await readJsonBody(req, MAX_UPLOAD_BODY_BYTES);
        const result = validateDirectImagesPayload(body);
        if (!result.ok) {
          sendJson(res, 400, { error: result.error, field: result.field });
          return;
        }

        fs.mkdirSync(directImagesDir, { recursive: true });
        const d = result.data;
        const now = new Date().toISOString();
        const insertImg = db.prepare(
          `INSERT INTO direct_images (
            title, caption, original_name, stored_name, mime_type, size_bytes, posted_date, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        );
        const selectImg = db.prepare(
          `SELECT id, title, caption, original_name, mime_type, size_bytes, posted_date, created_at
           FROM direct_images WHERE id = ?`
        );

        const createdImages = [];
        for (const img of d.images) {
          const storedName = `${crypto.randomUUID()}${img.ext}`;
          fs.writeFileSync(path.join(directImagesDir, storedName), img.buffer);
          const info = insertImg.run(
            d.title,
            d.caption,
            img.originalName,
            storedName,
            img.mimeType,
            img.buffer.length,
            d.posted_date,
            now
          );
          createdImages.push(selectImg.get(Number(info.lastInsertRowid)));
        }

        logActivity(
          db,
          'desk',
          'UPLOAD_DIRECT_IMAGES',
          `Uploaded ${createdImages.length} direct public image(s)`
        );

        sendJson(res, 201, { ok: true, images: createdImages });
        return;
      }

      const publicDirectImageMatch = pathname.match(/^\/api\/public\/images\/(\d+)$/);
      if (publicDirectImageMatch) {
        const id = parseIdParam(publicDirectImageMatch[1]);
        if (!id) {
          sendJson(res, 400, { error: 'Invalid image ID.' });
          return;
        }

        if (method === 'GET' || method === 'HEAD') {
          const row = db
            .prepare('SELECT stored_name, mime_type FROM direct_images WHERE id = ?')
            .get(id);
          sendStoredImage(
            res,
            method,
            directImagesDir,
            row?.stored_name || '',
            row?.mime_type || 'image/jpeg',
            'Direct image not found.'
          );
          return;
        }

        if (method === 'DELETE') {
          const existing = db
            .prepare('SELECT id, original_name, stored_name FROM direct_images WHERE id = ?')
            .get(id);
          if (!existing) {
            sendJson(res, 404, { error: 'Direct image not found.' });
            return;
          }
          db.prepare('DELETE FROM direct_images WHERE id = ?').run(id);
          removeStoredFile(directImagesDir, existing.stored_name);
          logActivity(
            db,
            'desk',
            'DELETE_DIRECT_IMAGE',
            `Removed direct image ${existing.original_name}`
          );
          sendJson(res, 200, { ok: true, deletedId: id });
          return;
        }
      }

      const publicPhotoMatch = pathname.match(
        /^\/api\/public\/vacancies\/(\d+)\/photo$/
      );
      if ((method === 'GET' || method === 'HEAD') && publicPhotoMatch) {
        const id = parseIdParam(publicPhotoMatch[1]);
        if (!id) {
          sendJson(res, 400, { error: 'Invalid vacancy ID.' });
          return;
        }
        const row = db
          .prepare(
            "SELECT photo_stored_name, photo_mime FROM vacancies WHERE id = ? AND status IN ('Active', 'Urgent')"
          )
          .get(id);
        sendStoredImage(
          res,
          method,
          photosDir,
          row?.photo_stored_name || '',
          row?.photo_mime || 'image/jpeg',
          'Vacancy photo not found.'
        );
        return;
      }

      const publicFileMatch = pathname.match(
        /^\/api\/public\/vacancies\/(\d+)\/files\/(\d+)$/
      );
      if (method === 'GET' && publicFileMatch) {
        const vacancyId = parseIdParam(publicFileMatch[1]);
        const fileId = parseIdParam(publicFileMatch[2]);
        if (!vacancyId || !fileId) {
          sendJson(res, 400, { error: 'Invalid vacancy or file ID.' });
          return;
        }
        const row = db
          .prepare(
            `SELECT vf.original_name, vf.stored_name, vf.mime_type
             FROM vacancy_files vf
             JOIN vacancies v ON v.id = vf.vacancy_id
             WHERE vf.id = ? AND vf.vacancy_id = ? AND v.status IN ('Active', 'Urgent')`
          )
          .get(fileId, vacancyId);
        if (!row) {
          sendJson(res, 404, { error: 'Company file not found.' });
          return;
        }
        const safeStored = path.basename(row.stored_name);
        const fullFile = path.resolve(filesDir, safeStored);
        if (
          !fullFile.startsWith(path.resolve(filesDir) + path.sep) ||
          !fs.existsSync(fullFile)
        ) {
          sendJson(res, 404, { error: 'Company file missing from storage.' });
          return;
        }
        const downloadName = (row.original_name || 'company-file').replace(
          /["\r\n\\]/g,
          '_'
        );
        const buf = fs.readFileSync(fullFile);
        res.setHeader('Content-Type', row.mime_type || 'application/octet-stream');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${downloadName}"`
        );
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', 'sandbox');
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        res.writeHead(200);
        res.end(buf);
        return;
      }

      if (method === 'POST' && pathname === '/api/public/vacancies') {
        const body = await readJsonBody(req, MAX_UPLOAD_BODY_BYTES);
        const result = validateVacancyPayload(body);
        if (!result.ok) {
          sendJson(res, 400, { error: result.error, field: result.field });
          return;
        }

        const d = result.data;
        let photoFilename = '';
        let photoStoredName = '';
        let photoMime = '';
        if (d.photo_file) {
          fs.mkdirSync(photosDir, { recursive: true });
          photoFilename = d.photo_file.originalName;
          photoMime = d.photo_file.mimeType;
          photoStoredName = `${crypto.randomUUID()}${d.photo_file.ext}`;
          fs.writeFileSync(
            path.join(photosDir, photoStoredName),
            d.photo_file.buffer
          );
        }

        const now = new Date().toISOString();
        const info = db
          .prepare(
            `INSERT INTO vacancies (
              company_name, company_sector, company_summary, company_website,
              role_title, vacancies_count, location, work_mode, employment_type,
              experience_range, salary_range, qualification, skills,
              description, apply_instructions, hr_contact_internal,
              status, is_featured, deadline_date, verified_date,
              photo_filename, photo_stored_name, photo_mime, created_at, updated_at
            ) VALUES (
              ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )`
          )
          .run(
            d.company_name,
            d.company_sector,
            d.company_summary,
            d.company_website,
            d.role_title,
            d.vacancies_count,
            d.location,
            d.work_mode,
            d.employment_type,
            d.experience_range,
            d.salary_range,
            d.qualification,
            d.skills,
            d.description,
            d.apply_instructions,
            d.hr_contact_internal,
            d.status,
            d.is_featured,
            d.deadline_date,
            d.verified_date,
            photoFilename,
            photoStoredName,
            photoMime,
            now,
            now
          );

        const createdId = Number(info.lastInsertRowid);
        if (d.company_files.length > 0) {
          fs.mkdirSync(filesDir, { recursive: true });
          const insertFile = db.prepare(
            `INSERT INTO vacancy_files (vacancy_id, original_name, stored_name, mime_type, size_bytes, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          );
          for (const f of d.company_files) {
            const stored = `${crypto.randomUUID()}${f.ext}`;
            fs.writeFileSync(path.join(filesDir, stored), f.buffer);
            insertFile.run(
              createdId,
              f.originalName,
              stored,
              f.mimeType,
              f.buffer.length,
              now
            );
          }
        }

        const created = db
          .prepare(`SELECT ${PUBLIC_VACANCY_COLUMNS} FROM vacancies WHERE id = ?`)
          .get(createdId);
        attachVacancyFiles(db, [created]);

        logActivity(
          db,
          'desk',
          'ADD_VACANCY',
          `Uploaded ${d.vacancies_count} vacancies at ${d.company_name} (${d.role_title})`
        );

        sendJson(res, 201, { ok: true, vacancy: created });
        return;
      }

      const verifyMatch = pathname.match(
        /^\/api\/public\/vacancies\/(\d+)\/verify$/
      );
      if (method === 'PATCH' && verifyMatch) {
        const id = parseIdParam(verifyMatch[1]);
        if (!id) {
          sendJson(res, 400, { error: 'Invalid vacancy ID.' });
          return;
        }
        const existing = db
          .prepare(`SELECT ${PUBLIC_VACANCY_COLUMNS} FROM vacancies WHERE id = ?`)
          .get(id);
        if (!existing) {
          sendJson(res, 404, { error: 'Vacancy not found.' });
          return;
        }

        const body = await readJsonBody(req);
        let nextCount = existing.vacancies_count;
        if (body.vacancies_count !== undefined) {
          const parsedCount = Number(body.vacancies_count);
          if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 5000) {
            sendJson(res, 400, {
              error: 'Vacancies count must be a whole number between 1 and 5000.',
            });
            return;
          }
          nextCount = parsedCount;
        }

        let nextStatus = existing.status;
        if (body.status !== undefined) {
          const s = cleanText(body.status, 40);
          if (!VALID_VACANCY_STATUSES.has(s)) {
            sendJson(res, 400, { error: 'Invalid vacancy status.' });
            return;
          }
          nextStatus = s;
        }

        const todayStr = toLocalDateString();
        const now = new Date().toISOString();
        db.prepare(
          `UPDATE vacancies
           SET vacancies_count = ?, status = ?, verified_date = ?, updated_at = ?
           WHERE id = ?`
        ).run(nextCount, nextStatus, todayStr, now, id);

        const updated = db
          .prepare(`SELECT ${PUBLIC_VACANCY_COLUMNS} FROM vacancies WHERE id = ?`)
          .get(id);
        attachVacancyFiles(db, [updated]);

        logActivity(
          db,
          'desk',
          'VERIFY_TODAY',
          `Verified ${updated.company_name} — ${updated.role_title} for ${todayStr}`
        );

        sendJson(res, 200, { ok: true, vacancy: updated });
        return;
      }

      const vacancyIdMatch = pathname.match(/^\/api\/public\/vacancies\/(\d+)$/);
      if (vacancyIdMatch) {
        const id = parseIdParam(vacancyIdMatch[1]);
        if (!id) {
          sendJson(res, 400, { error: 'Invalid vacancy ID.' });
          return;
        }

        if (method === 'PUT') {
          const existing = db
            .prepare(
              'SELECT id, photo_filename, photo_stored_name, photo_mime FROM vacancies WHERE id = ?'
            )
            .get(id);
          if (!existing) {
            sendJson(res, 404, { error: 'Vacancy not found.' });
            return;
          }

          const existingFiles = db
            .prepare('SELECT id, stored_name FROM vacancy_files WHERE vacancy_id = ?')
            .all(id);

          const body = await readJsonBody(req, MAX_UPLOAD_BODY_BYTES);
          const result = validateVacancyPayload(body, {
            hasExistingPhoto: Boolean(existing.photo_stored_name),
            existingFileCount: existingFiles.length,
          });
          if (!result.ok) {
            sendJson(res, 400, { error: result.error, field: result.field });
            return;
          }

          const d = result.data;
          let photoFilename = existing.photo_filename;
          let photoStoredName = existing.photo_stored_name;
          let photoMime = existing.photo_mime;

          if (d.photo_file) {
            removeStoredFile(photosDir, existing.photo_stored_name);
            fs.mkdirSync(photosDir, { recursive: true });
            photoFilename = d.photo_file.originalName;
            photoMime = d.photo_file.mimeType;
            photoStoredName = `${crypto.randomUUID()}${d.photo_file.ext}`;
            fs.writeFileSync(
              path.join(photosDir, photoStoredName),
              d.photo_file.buffer
            );
          } else if (d.remove_photo) {
            removeStoredFile(photosDir, existing.photo_stored_name);
            photoFilename = '';
            photoStoredName = '';
            photoMime = '';
          }

          const now = new Date().toISOString();

          if (d.remove_file_ids.length > 0) {
            const delStmt = db.prepare(
              'DELETE FROM vacancy_files WHERE id = ? AND vacancy_id = ?'
            );
            for (const ef of existingFiles) {
              if (d.remove_file_ids.includes(ef.id)) {
                delStmt.run(ef.id, id);
                removeStoredFile(filesDir, ef.stored_name);
              }
            }
          }

          if (d.company_files.length > 0) {
            fs.mkdirSync(filesDir, { recursive: true });
            const insertFile = db.prepare(
              `INSERT INTO vacancy_files (vacancy_id, original_name, stored_name, mime_type, size_bytes, created_at)
               VALUES (?, ?, ?, ?, ?, ?)`
            );
            for (const f of d.company_files) {
              const stored = `${crypto.randomUUID()}${f.ext}`;
              fs.writeFileSync(path.join(filesDir, stored), f.buffer);
              insertFile.run(
                id,
                f.originalName,
                stored,
                f.mimeType,
                f.buffer.length,
                now
              );
            }
          }

          db.prepare(
            `UPDATE vacancies SET
              company_name = ?, company_sector = ?, company_summary = ?, company_website = ?,
              role_title = ?, vacancies_count = ?, location = ?, work_mode = ?, employment_type = ?,
              experience_range = ?, salary_range = ?, qualification = ?, skills = ?,
              description = ?, apply_instructions = ?, hr_contact_internal = ?,
              status = ?, is_featured = ?, deadline_date = ?, verified_date = ?,
              photo_filename = ?, photo_stored_name = ?, photo_mime = ?, updated_at = ?
             WHERE id = ?`
          ).run(
            d.company_name,
            d.company_sector,
            d.company_summary,
            d.company_website,
            d.role_title,
            d.vacancies_count,
            d.location,
            d.work_mode,
            d.employment_type,
            d.experience_range,
            d.salary_range,
            d.qualification,
            d.skills,
            d.description,
            d.apply_instructions,
            d.hr_contact_internal,
            d.status,
            d.is_featured,
            d.deadline_date,
            d.verified_date,
            photoFilename,
            photoStoredName,
            photoMime,
            now,
            id
          );

          const updated = db
            .prepare(`SELECT ${PUBLIC_VACANCY_COLUMNS} FROM vacancies WHERE id = ?`)
            .get(id);
          attachVacancyFiles(db, [updated]);

          logActivity(
            db,
            'desk',
            'UPDATE_VACANCY',
            `Updated ${d.company_name} — ${d.role_title} (${d.vacancies_count} seats)`
          );

          sendJson(res, 200, { ok: true, vacancy: updated });
          return;
        }

        if (method === 'DELETE') {
          const existing = db
            .prepare(
              'SELECT id, company_name, role_title, photo_stored_name FROM vacancies WHERE id = ?'
            )
            .get(id);
          if (!existing) {
            sendJson(res, 404, { error: 'Vacancy not found.' });
            return;
          }

          const linkedFiles = db
            .prepare('SELECT stored_name FROM vacancy_files WHERE vacancy_id = ?')
            .all(id);

          db.prepare('DELETE FROM vacancies WHERE id = ?').run(id);
          removeStoredFile(photosDir, existing.photo_stored_name);
          for (const lf of linkedFiles) {
            removeStoredFile(filesDir, lf.stored_name);
          }

          logActivity(
            db,
            'desk',
            'DELETE_VACANCY',
            `Removed ${existing.company_name} — ${existing.role_title}`
          );

          sendJson(res, 200, { ok: true, deletedId: id });
          return;
        }
      }

      if (method === 'POST' && pathname === '/api/public/applications') {
        const body = await readJsonBody(req, MAX_UPLOAD_BODY_BYTES);
        const result = validateApplicationPayload(body);
        if (!result.ok) {
          sendJson(res, 400, { error: result.error, field: result.field });
          return;
        }

        const data = result.data;
        let vacancyLabel = 'General Candidate Registration';
        if (data.vacancy_id !== null) {
          const vacancy = db
            .prepare(
              'SELECT id, company_name, role_title, status FROM vacancies WHERE id = ?'
            )
            .get(data.vacancy_id);
          if (!vacancy || !['Active', 'Urgent'].includes(vacancy.status)) {
            sendJson(res, 404, {
              error: 'Selected vacancy is no longer open for applications.',
            });
            return;
          }
          vacancyLabel = `${vacancy.company_name} — ${vacancy.role_title}`;
        }

        let resumeFilename = '';
        let resumeStoredName = '';
        let resumeMime = '';
        if (data.resume_file) {
          fs.mkdirSync(resumesDir, { recursive: true });
          resumeFilename = data.resume_file.originalName;
          resumeMime = data.resume_file.mimeType;
          resumeStoredName = `${crypto.randomUUID()}${data.resume_file.ext}`;
          fs.writeFileSync(
            path.join(resumesDir, resumeStoredName),
            data.resume_file.buffer
          );
        }

        const now = new Date().toISOString();
        const info = db
          .prepare(
            `INSERT INTO applications (
              vacancy_id, vacancy_label, candidate_name, candidate_email,
              candidate_phone, candidate_city, experience_years, current_role,
              skills, resume_url, resume_filename, resume_stored_name, resume_mime,
              message, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', ?, ?)`
          )
          .run(
            data.vacancy_id,
            vacancyLabel,
            data.candidate_name,
            data.candidate_email,
            data.candidate_phone,
            data.candidate_city,
            data.experience_years,
            data.current_role,
            data.skills,
            data.resume_url,
            resumeFilename,
            resumeStoredName,
            resumeMime,
            data.message,
            now,
            now
          );

        sendJson(res, 201, {
          ok: true,
          applicationId: Number(info.lastInsertRowid),
          vacancyLabel,
          resumeFilename,
          message:
            'Your profile has been received by our consultancy desk. We will reach out shortly.',
        });
        return;
      }

      sendJson(res, 404, { error: 'API endpoint not found.' });
    } catch (err) {
      const status = err?.statusCode || 500;
      if (status >= 500) {
        console.error('[API Error]', err);
      }
      sendJson(res, status, {
        error: status >= 500 ? 'Internal server error.' : err.message,
      });
    }
  };
}

module.exports = {
  createApiHandler,
  escapeCsvCell,
};
