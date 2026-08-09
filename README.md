# Mahavir Shree International — Job Application Portal

Public-hosting-ready Node.js/Express application using PostgreSQL.

## Features

- Multi-step applicant job application form
- PostgreSQL persistent database
- HR/admin login
- View, search, edit and delete applications
- CSV, Excel and PDF exports
- Per-candidate PDF export
- `/health` endpoint for hosting health checks
- Render deployment configuration included

## Deploy on Render

### Option A — Blueprint (recommended)

1. Upload this project to a GitHub repository.
2. In Render, choose **New → Blueprint** and select the repository.
3. Render will read `render.yaml` and create the web service and PostgreSQL database.
4. When prompted for secrets, set:
   - `ADMIN_EMAIL` — the HR login email
   - `ADMIN_PASSWORD` — a strong HR password
5. Deploy.
6. Open the generated `https://...onrender.com` URL.
7. HR dashboard: `/admin.html`.

### Option B — Manual Render setup

Create a PostgreSQL database first, then create a Node web service with:

- Build Command: `npm ci`
- Start Command: `npm start`
- Health Check Path: `/health`

Set these environment variables:

- `NODE_ENV=production`
- `DATABASE_URL=<Render PostgreSQL internal connection string>`
- `ADMIN_EMAIL=<HR email>`
- `ADMIN_PASSWORD=<strong password>`

The server creates the `submissions` table automatically on first startup.

## Local PostgreSQL testing

1. Install PostgreSQL.
2. Create a database named `job_applications`.
3. Copy `.env.example` to `.env` and set `DATABASE_URL`.
4. Run:

```bash
npm install
npm start
```

Open `http://localhost:3001`.

## Important security notes

- Change the default admin password before publishing.
- Never commit `.env` or real passwords to GitHub.
- Candidate application data is stored in PostgreSQL, not in the web server filesystem.
- Admin sessions are in memory and expire after 8 hours. A service restart logs all admins out.

## Routes

- Applicant: `/`
- Admin: `/admin.html`
- Health: `/health`
