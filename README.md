# Rozee Consultancy — Daily Company Vacancies Portal

A full-stack consultancy web application built with Node.js and SQLite (`node:sqlite`), providing a unified daily company vacancy directory where recruiters upload/update company openings (with images and directory files) directly on the site and candidates share resumes/LinkedIn profiles directly via WhatsApp.

## Features

- **Unified Daily Company Directory (`/`)**:
  - Live daily vacancy dispatch with active company count, total open seats, and openings updated today.
  - **+ Upload Direct Image** right on the homepage to publish 1 to 5 PNG/JPG/WEBP vacancy flyers immediately visible to everyone who opens the website (with full-size click-to-zoom viewer, direct `/api/public/images/:id` links, Copy Link, and WhatsApp inquiry).
  - Direct **+ Upload Vacancy** and **Manage Updates** controls right on the directory—no separate `/admin` login portal required.
  - Upload a **Company Image** (PNG, JPG, WEBP up to 5 MB) and **Company Directory Files** (up to 5 PDF, DOC, DOCX, XLS, XLSX, CSV, TXT files, max 5 MB each) for every company listing.
  - One-click **Verify Today**, **Edit**, and **Remove** actions directly on cards and board rows in manage mode.
  - Instant keyword search plus filters by industry, work mode (`On-site`, `Hybrid`, `Remote`), daily freshness (`Updated Today`, `Last 7 Days`, `All Active`), and sorting.
  - Cards view and responsive accessible Daily Board table view, plus company dossier modal with attached image & file downloads.
- **Candidate Resume & Direct WhatsApp Sharing**:
  - Choose a resume file (PDF, DOC, DOCX up to 5 MB), enter an optional LinkedIn profile URL, and save + launch a pre-filled WhatsApp message to Principal Consultant **Narayana Reddy Nangi** (`7799442170`).

## Quick Start

```bash
npm start
```

- Portal URL: `http://127.0.0.1:3000`

Run the automated test suite:

```bash
npm test
```

## Deploy to Render

This repository includes [render.yaml](render.yaml) and [.node-version](.node-version) (`24`) configured for Render Web Services (`node:sqlite` requires Node 22.5+, set via `NODE_VERSION=24`):

- Health check path: `/healthz`
- Build command: `npm install`
- Start command: `npm start`
- Persistent storage (optional, recommended for production on Starter+ plan): attach a Render Disk at `/var/data` and set environment variable `DATA_DIR=/var/data`.

## GitHub Pages (Static + Owner GitHub Sync)

[`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) deploys `public/` statically to GitHub Pages. Candidate WhatsApp sharing (`wa.me/917799442170`) works immediately for all visitors, and clicking **Setup Public Sync** on the GitHub Pages site lets the repository owner connect a fine-grained GitHub token (saved only in the owner's browser) so uploaded direct images, company vacancies, and files are committed into `public/data/` and displayed to everyone on the live website.


