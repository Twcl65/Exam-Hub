# Exam Hub (USTP Exam Hub)

A simple online exam system using Express.js, EJS templates, and MySQL.

## Quick start

- Install dependencies:

```powershell
npm install
```

- Start the server (production / normal):

```powershell
node app.js
```

- Or start in development mode (auto-reload with nodemon):

```powershell
npm run dev
```

By default the app listens on port 3000. You can change this with the `PORT` environment variable.

## Environment variables

Create a `.env` file at the project root (this file is ignored by git) with at least the following variables:

```
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=online_exam_ustp_db
JWT_SECRET=a_super_secret_jwt_key
PORT=3000        # optional - defaults to 3000
NODE_ENV=development
```

Notes:
- `JWT_SECRET` is used to sign authentication tokens and (by default) is also used by the session middleware as the session secret.
- Make sure your MySQL server is running and the database defined by `DB_NAME` exists (see database setup below).

## Database setup

The schema is available at `sql/schema.sql`. To create the database and tables you can use the mysql client:

```powershell
mysql -u root -p < sql/schema.sql
```

Or open the `sql/schema.sql` file in your favorite GUI and run the statements there.

## How the app starts

The main entry file is `app.js`. When you start the app with `node app.js` it:

- loads environment variables from `.env` (if present)
- sets up the MySQL connection pool using values from the environment
- mounts web routes (under `/admin`, `/instructor`, `/student`, `/auth`) and API endpoints under `/api/*`

If you need to change the port or enable production cookies, set `PORT` and `NODE_ENV` accordingly.

## Helpful commands

- Install:
  - `npm install`
- Start server:
  - `npm start` or `node app.js`
- Development (auto restart):
  - `npm run dev`

## Troubleshooting

- If the server fails to start, check the console for errors — common problems are:
  - Environment variables missing (`DB_HOST`, `DB_USER`, `DB_NAME`, `JWT_SECRET`)
  - MySQL connection refused / database not created
  - Port already in use

- If you see authentication errors, confirm `JWT_SECRET` is set and matches what is used by your tokens.

## Where to find things

- Views: `views/` (EJS)
- Public assets: `public/`
- Server entry: `app.js`
- Routes: `routes/` and `routes/api/`
- Controllers: `controllers/`
- Database schema: `sql/schema.sql`

---
If you want I can add a `README` section that explains how to create an initial admin user, or add a sample `.env.example` file to the repo.
