'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Duplex } = require('node:stream');
const { createAppServer } = require('../server');
const { getDefaultDataDir, toLocalDateString } = require('../src/db');
const { escapeCsvCell } = require('../src/routes');

// Minimal valid 1x1 transparent PNG bytes
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const VALID_PDF_BASE64 = Buffer.from('%PDF-1.4\n%Sample company dossier\n%%EOF\n').toString(
  'base64'
);
const VALID_CSV_BASE64 = Buffer.from('Role,Openings,Location\nNurse,5,Hyderabad\n').toString(
  'base64'
);
const VALID_TXT_BASE64 = Buffer.from('Walk-in interview schedule 10 AM - 4 PM\n').toString(
  'base64'
);

class MockSocket extends Duplex {
  constructor() {
    super();
    this.remoteAddress = '127.0.0.1';
    this.encrypted = false;
    this.outputChunks = [];
  }
  _read() {}
  _write(chunk, _encoding, callback) {
    this.outputChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    callback();
  }
}

/**
 * Dispatches an HTTP request directly through Node's http.Server request listener
 * so full routing, headers, CSP nonces, streaming, and SQLite run without needing TCP sockets.
 */
function dispatchHttp(server, reqPath, options = {}) {
  return new Promise((resolve, reject) => {
    const socket = new MockSocket();
    const req = new IncomingMessage(socket);
    req.method = (options.method || 'GET').toUpperCase();
    req.url = reqPath;
    req.headers = {};

    for (const [k, v] of Object.entries(options.headers || {})) {
      req.headers[k.toLowerCase()] = v;
    }
    if (options.cookie) req.headers.cookie = options.cookie;

    let bodyStr = '';
    if (options.body !== undefined) {
      bodyStr = JSON.stringify(options.body);
      req.headers['content-type'] = 'application/json';
      req.headers['content-length'] = String(Buffer.byteLength(bodyStr));
    }

    const res = new ServerResponse(req);
    res.assignSocket(socket);
    socket.on('drain', () => {
      if (!res.destroyed && !res.writableEnded) {
        res.emit('drain');
      }
    });

    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = function (chunk, encoding, cb) {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      return origWrite(chunk, encoding, cb);
    };

    res.end = function (chunk, encoding, cb) {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      const result = origEnd(chunk, encoding, cb);
      const buf = Buffer.concat(chunks);
      const text = buf.toString('utf8');
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      resolve({ res, buf, text, json });
      return result;
    };

    res.on('error', reject);
    server.emit('request', req, res);

    if (bodyStr) {
      req.push(bodyStr);
    }
    req.push(null);
  });
}

describe('Rozee Consultancy Unified Portal', () => {
  let server;
  let resumesDir;
  let photosDir;
  let filesDir;
  let directImagesDir;

  before(() => {
    resumesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rozee-resumes-test-'));
    photosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rozee-photos-test-'));
    filesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rozee-files-test-'));
    directImagesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rozee-direct-img-test-'));
    const app = createAppServer({
      dbPath: ':memory:',
      resumesDir,
      photosDir,
      filesDir,
      directImagesDir,
    });
    server = app.server;
  });

  after(() => {
    server.emit('close');
    fs.rmSync(resumesDir, { recursive: true, force: true });
    fs.rmSync(photosDir, { recursive: true, force: true });
    fs.rmSync(filesDir, { recursive: true, force: true });
    fs.rmSync(directImagesDir, { recursive: true, force: true });
  });

  const request = (reqPath, options) => dispatchHttp(server, reqPath, options);

  it('serves the unified HTML page without /admin and with unique CSP nonces', async () => {
    const r1 = await request('/');
    const r2 = await request('/');
    const adminRes = await request('/admin');

    assert.equal(r1.res.statusCode, 200);
    assert.equal(r2.res.statusCode, 200);
    assert.equal(adminRes.res.statusCode, 404);

    const csp1 = r1.res.getHeader('content-security-policy');
    const csp2 = r2.res.getHeader('content-security-policy');
    assert.ok(csp1.includes("require-trusted-types-for 'script'"));

    const nonce1 = csp1.match(/'nonce-([^']+)'/)?.[1];
    const nonce2 = csp2.match(/'nonce-([^']+)'/)?.[1];
    assert.ok(nonce1 && nonce2);
    assert.notEqual(nonce1, nonce2);

    assert.ok(r1.text.includes('open-upload-image-btn'));
    assert.ok(r1.text.includes('open-upload-vacancy-btn'));
    assert.ok(r1.text.includes('open-github-sync-btn'));
    assert.ok(r1.text.includes('github-sync-dialog'));
    assert.ok(r1.text.includes('direct-images-board'));
    assert.ok(r1.text.includes('image-lightbox-dialog'));
    assert.ok(r1.text.includes('toggle-manage-mode-btn'));
    assert.ok(r1.text.includes('type="file"'));
    assert.ok(r1.text.includes('wa.me/'));
    assert.ok(r1.text.includes('7799442170'));
    assert.ok(r1.text.includes('Narayana Reddy Nangi'));
    assert.ok(!r1.text.includes('href="/admin"'));
    assert.ok(!r1.text.includes('/js/admin.js'));
  });

  it('serves hardened static assets and blocks path traversal', async () => {
    const css = await request('/styles/base.css');
    assert.equal(css.res.statusCode, 200);
    assert.match(css.res.getHeader('content-type'), /^text\/css/);
    assert.ok(css.text.includes('[hidden]'));

    const js = await request('/js/public.js');
    assert.equal(js.res.statusCode, 200);
    assert.match(js.res.getHeader('content-type'), /^application\/javascript/);
    assert.ok(!js.text.includes('.innerHTML'));

    const logo = await request('/images/logo.svg');
    assert.equal(logo.res.statusCode, 200);
    assert.match(logo.res.getHeader('content-type'), /^image\/svg\+xml/);

    const favicon = await request('/favicon.svg');
    assert.equal(favicon.res.statusCode, 200);
    assert.match(favicon.res.getHeader('content-type'), /^image\/svg\+xml/);

    const traversal1 = await request('/../server.js');
    assert.ok([403, 404].includes(traversal1.res.statusCode));
    const traversal2 = await request('/styles/../../package.json');
    assert.ok([403, 404].includes(traversal2.res.statusCode));
  });

  it('starts with zero sample vacancies and enforces Fetch Metadata checks', async () => {
    const res = await request('/api/public/overview');
    assert.equal(res.res.statusCode, 200);
    assert.deepEqual(res.json.vacancies, []);
    assert.equal(res.json.stats.totalOpenSeats, 0);
    assert.equal(res.json.stats.activeCompanies, 0);
    assert.equal(res.json.settings.admin_display_name, 'Narayana Reddy Nangi');
    assert.equal(res.json.settings.whatsapp_number, '7799442170');

    const crossSite = await request('/api/public/vacancies', {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'cross-site' },
      body: { company_name: 'Test Corp' },
    });
    assert.equal(crossSite.res.statusCode, 403);
  });

  it('validates and manages company vacancy uploads with photos, files, filters, and verify-today directly on /api/public/vacancies', async () => {
    const todayStr = toLocalDateString();
    const yesterdayDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const yesterdayStr = toLocalDateString(yesterdayDate);

    // Reject spoofed PNG magic bytes
    const badPhoto = await request('/api/public/vacancies', {
      method: 'POST',
      body: {
        company_name: 'Bad Photo Labs',
        company_sector: 'IT & Software',
        role_title: 'QA Engineer',
        location: 'Hyderabad',
        vacancies_count: 2,
        experience_range: '1-3 yrs',
        salary_range: '₹4.0 - ₹6.0 LPA',
        description: 'Automated and manual QA engineering role.',
        photo_file: {
          name: 'logo.png',
          type: 'image/png',
          dataBase64: Buffer.from('not-a-real-png').toString('base64'),
        },
      },
    });
    assert.equal(badPhoto.res.statusCode, 400);

    // Reject disallowed file extension in company_files
    const badDoc = await request('/api/public/vacancies', {
      method: 'POST',
      body: {
        company_name: 'Bad Doc Labs',
        company_sector: 'IT & Software',
        role_title: 'QA Engineer',
        location: 'Hyderabad',
        vacancies_count: 2,
        experience_range: '1-3 yrs',
        salary_range: '₹4.0 - ₹6.0 LPA',
        description: 'Valid description for QA engineer role.',
        company_files: [
          {
            name: 'payload.sh',
            type: 'application/x-sh',
            dataBase64: Buffer.from('#!/bin/sh\necho hi\n').toString('base64'),
          },
        ],
      },
    });
    assert.equal(badDoc.res.statusCode, 400);

    // Create Urgent vacancy for today with PNG photo and PDF + CSV directory files (and empty description)
    const createdToday = await request('/api/public/vacancies', {
      method: 'POST',
      body: {
        company_name: 'Apex Health Diagnostics',
        company_sector: 'Healthcare',
        role_title: 'Staff Nurse & Lab Technician',
        location: 'Hyderabad',
        vacancies_count: 14,
        work_mode: 'On-site',
        employment_type: 'Full-time',
        experience_range: '1-4 yrs',
        salary_range: '₹3.2 - ₹5.0 LPA',
        status: 'Urgent',
        verified_date: todayStr,
        photo_file: {
          name: 'apex-banner.png',
          type: 'image/png',
          dataBase64: VALID_PNG_BASE64,
        },
        company_files: [
          {
            name: 'job-dossier.pdf',
            type: 'application/pdf',
            dataBase64: VALID_PDF_BASE64,
          },
          {
            name: 'shift-matrix.csv',
            type: 'text/csv',
            dataBase64: VALID_CSV_BASE64,
          },
        ],
      },
    });
    assert.equal(createdToday.res.statusCode, 201);
    const v1 = createdToday.json.vacancy;
    assert.equal(v1.company_name, 'Apex Health Diagnostics');
    assert.equal(v1.has_photo, 1);
    assert.equal(v1.files.length, 2);

    // Fetch uploaded company photo and directory files
    const photoRes = await request(`/api/public/vacancies/${v1.id}/photo`);
    assert.equal(photoRes.res.statusCode, 200);
    assert.equal(photoRes.res.getHeader('content-type'), 'image/png');
    assert.ok(photoRes.buf.length > 0);

    const firstFile = v1.files[0];
    const fileRes = await request(`/api/public/vacancies/${v1.id}/files/${firstFile.id}`);
    assert.equal(fileRes.res.statusCode, 200);
    assert.match(fileRes.res.getHeader('content-disposition'), /attachment; filename=/);
    assert.equal(fileRes.res.getHeader('content-security-policy'), 'sandbox');

    // Create yesterday Remote vacancy
    const createdYesterday = await request('/api/public/vacancies', {
      method: 'POST',
      body: {
        company_name: 'CloudScale Systems',
        company_sector: 'IT & Software',
        role_title: 'Support Specialist',
        location: 'Bengaluru',
        vacancies_count: 5,
        work_mode: 'Remote',
        employment_type: 'Full-time',
        experience_range: '2-5 yrs',
        salary_range: '₹5.5 - ₹8.0 LPA',
        status: 'Active',
        description: 'Remote cloud L2 troubleshooting role.',
        verified_date: yesterdayStr,
      },
    });
    assert.equal(createdYesterday.res.statusCode, 201);
    const v2 = createdYesterday.json.vacancy;

    // Verify public filters: dateScope=today vs workMode=Remote
    const todayOnly = await request('/api/public/overview?dateScope=today');
    assert.equal(todayOnly.res.statusCode, 200);
    assert.equal(todayOnly.json.vacancies.length, 1);
    assert.equal(todayOnly.json.vacancies[0].id, v1.id);

    const remoteOnly = await request('/api/public/overview?workMode=Remote');
    assert.equal(remoteOnly.res.statusCode, 200);
    assert.equal(remoteOnly.json.vacancies.length, 1);
    assert.equal(remoteOnly.json.vacancies[0].id, v2.id);

    // Verify Yesterday vacancy for Today via PATCH /verify
    const verifiedRes = await request(`/api/public/vacancies/${v2.id}/verify`, {
      method: 'PATCH',
      body: { vacancies_count: 8, status: 'Urgent' },
    });
    assert.equal(verifiedRes.res.statusCode, 200);
    assert.equal(verifiedRes.json.vacancy.verified_date, todayStr);
    assert.equal(verifiedRes.json.vacancy.vacancies_count, 8);
    assert.equal(verifiedRes.json.vacancy.status, 'Urgent');

    // Edit v1: remove photo, remove first file, attach a new TXT file
    const editedRes = await request(`/api/public/vacancies/${v1.id}`, {
      method: 'PUT',
      body: {
        company_name: v1.company_name,
        company_sector: v1.company_sector,
        role_title: v1.role_title,
        location: v1.location,
        vacancies_count: 16,
        work_mode: 'On-site',
        employment_type: 'Full-time',
        experience_range: '1-4 yrs',
        salary_range: '₹3.2 - ₹5.0 LPA',
        status: 'Urgent',
        verified_date: todayStr,
        remove_photo: true,
        remove_file_ids: [firstFile.id],
        company_files: [
          {
            name: 'walkin-schedule.txt',
            type: 'text/plain',
            dataBase64: VALID_TXT_BASE64,
          },
        ],
      },
    });
    assert.equal(editedRes.res.statusCode, 200);
    assert.equal(editedRes.json.vacancy.has_photo, 0);
    assert.equal(editedRes.json.vacancy.vacancies_count, 16);
    assert.equal(editedRes.json.vacancy.files.length, 2);

    const oldPhotoRes = await request(`/api/public/vacancies/${v1.id}/photo`);
    assert.equal(oldPhotoRes.res.statusCode, 404);
    const oldFileRes = await request(`/api/public/vacancies/${v1.id}/files/${firstFile.id}`);
    assert.equal(oldFileRes.res.statusCode, 404);

    // Delete v1 and ensure stored files are cleaned up
    const remainingFileId = editedRes.json.vacancy.files[0].id;
    const delRes = await request(`/api/public/vacancies/${v1.id}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.res.statusCode, 200);
    assert.equal(delRes.json.deletedId, v1.id);

    const deletedFileRes = await request(
      `/api/public/vacancies/${v1.id}/files/${remainingFileId}`
    );
    assert.equal(deletedFileRes.res.statusCode, 404);
    assert.equal(fs.readdirSync(filesDir).length, 0);
  });

  it('validates candidate applications, resume uploads, LinkedIn URLs, and CSV formula escaping', async () => {
    const badUrl = await request('/api/public/applications', {
      method: 'POST',
      body: {
        candidate_name: 'Ravi Kumar',
        candidate_email: 'ravi@example.com',
        candidate_phone: '9876543210',
        resume_url: 'javascript:alert(1)',
      },
    });
    assert.equal(badUrl.res.statusCode, 400);

    const spam = await request('/api/public/applications', {
      method: 'POST',
      body: {
        website_hp: 'http://spam.example',
        candidate_name: 'Spam Bot',
        candidate_email: 'spam@example.com',
        candidate_phone: '9876543210',
      },
    });
    assert.equal(spam.res.statusCode, 400);

    const spoofedResume = await request('/api/public/applications', {
      method: 'POST',
      body: {
        candidate_name: 'Anita Sharma',
        candidate_email: 'anita@example.com',
        candidate_phone: '9876501234',
        resume_file: {
          name: 'fake.pdf',
          type: 'application/pdf',
          dataBase64: Buffer.from('not-a-pdf').toString('base64'),
        },
      },
    });
    assert.equal(spoofedResume.res.statusCode, 400);

    const validApp = await request('/api/public/applications', {
      method: 'POST',
      body: {
        candidate_name: 'Anita Sharma',
        candidate_email: 'anita@example.com',
        candidate_phone: '+91 9876501234',
        candidate_city: 'Hyderabad',
        experience_years: '4 years',
        current_role: 'Cloud Support Engineer',
        skills: 'Linux, AWS, Networking',
        resume_url: 'https://www.linkedin.com/in/anita-sharma',
        resume_file: {
          name: 'anita-resume.pdf',
          type: 'application/pdf',
          dataBase64: VALID_PDF_BASE64,
        },
        message: 'Available for immediate interview.',
      },
    });
    assert.equal(validApp.res.statusCode, 201);
    assert.equal(validApp.json.ok, true);
    assert.equal(validApp.json.resumeFilename, 'anita-resume.pdf');
    assert.equal(fs.readdirSync(resumesDir).length, 1);

    assert.equal(escapeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
    assert.equal(escapeCsvCell('+1-800-555'), "'+1-800-555");
  });

  it('publishes direct website images accessible publicly by everyone without login or vacancy forms', async () => {
    const emptyBatch = await request('/api/public/images', {
      method: 'POST',
      body: { images: [] },
    });
    assert.equal(emptyBatch.res.statusCode, 400);

    const badMagic = await request('/api/public/images', {
      method: 'POST',
      body: {
        images: [
          {
            name: 'spoof.png',
            type: 'image/png',
            dataBase64: Buffer.from('not-an-image').toString('base64'),
          },
        ],
      },
    });
    assert.equal(badMagic.res.statusCode, 400);

    // Publish 2 direct images with zero required text fields
    const uploaded = await request('/api/public/images', {
      method: 'POST',
      body: {
        images: [
          {
            name: 'flyer-1.png',
            type: 'image/png',
            dataBase64: VALID_PNG_BASE64,
          },
          {
            name: 'flyer-2.png',
            type: 'image/png',
            dataBase64: VALID_PNG_BASE64,
          },
        ],
      },
    });
    assert.equal(uploaded.res.statusCode, 201);
    assert.equal(uploaded.json.ok, true);
    assert.equal(uploaded.json.images.length, 2);

    const img1 = uploaded.json.images[0];
    const img2 = uploaded.json.images[1];

    // Overview immediately exposes uploaded direct images to every visitor
    const overview = await request('/api/public/overview');
    assert.equal(overview.res.statusCode, 200);
    assert.equal(overview.json.directImages.length, 2);
    assert.equal(overview.json.stats.directImagesCount, 2);

    // Direct GET and HEAD work openly with cross-origin readable policy
    const headImg = await request(`/api/public/images/${img1.id}`, { method: 'HEAD' });
    assert.equal(headImg.res.statusCode, 200);
    assert.equal(headImg.res.getHeader('cross-origin-resource-policy'), 'cross-origin');

    const getImg = await request(`/api/public/images/${img1.id}`);
    assert.equal(getImg.res.statusCode, 200);
    assert.equal(getImg.res.getHeader('content-type'), 'image/png');
    assert.ok(getImg.buf.length > 0);

    // Deleting one image removes both DB row and stored disk file
    const delImg = await request(`/api/public/images/${img1.id}`, { method: 'DELETE' });
    assert.equal(delImg.res.statusCode, 200);
    assert.equal(delImg.json.deletedId, img1.id);

    const missingImg = await request(`/api/public/images/${img1.id}`);
    assert.equal(missingImg.res.statusCode, 404);
    const remainingImg = await request(`/api/public/images/${img2.id}`);
    assert.equal(remainingImg.res.statusCode, 200);
    assert.equal(fs.readdirSync(directImagesDir).length, 1);
  });

  it('serves /healthz and respects DATA_DIR for Render deployments', async () => {
    const getHealth = await request('/healthz');
    assert.equal(getHealth.res.statusCode, 200);
    assert.deepEqual(getHealth.json, { ok: true });

    const headHealth = await request('/healthz', { method: 'HEAD' });
    assert.equal(headHealth.res.statusCode, 200);

    const prevDataDir = process.env.DATA_DIR;
    try {
      process.env.DATA_DIR = '/var/data';
      assert.equal(getDefaultDataDir(), path.resolve('/var/data'));
    } finally {
      if (prevDataDir === undefined) {
        delete process.env.DATA_DIR;
      } else {
        process.env.DATA_DIR = prevDataDir;
      }
    }

    const staticOverview = await request('/data/site-overview.json');
    assert.equal(staticOverview.res.statusCode, 200);
    assert.equal(staticOverview.json.settings.admin_display_name, 'Narayana Reddy Nangi');
    assert.equal(staticOverview.json.settings.whatsapp_number, '7799442170');
  });
});
