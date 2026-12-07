# Kambaz A6 backend

Set `DATABASE_CONNECTION_STRING` in the ignored backend `.env`, run `npm run seed` to insert missing fixtures, then run `npm start`. Check `GET /lab6/status` for the MongoDB connection.

## Seeded administrator

The administrator fixture has ID `999` and role `ADMIN`. In [the users fixture](Kambaz/Database/users.json), find that ID. For the seeded login, append `-999` to its fixture username and use its existing demo password. The suffix distinguishes the administrator from the faculty fixture that shares the original username. The seed script preserves existing database records.

## Final-project database and local testing

The project startup and seed commands require a MongoDB URI with the exact
database path `/kambaz_final` before making a connection. Keep the existing
A6 configuration for the A6 branch and service.

1. In Atlas, create a new database user in **Database Access** with `readWrite`
   scoped to `kambaz_final`. Use a separate cluster or a database in the
   existing cluster with separate credentials. Allow only the IPs that need access.
2. Copy the connection string from **Connect → Drivers → Node.js**. Enter
   the database user and URL-encoded password locally and put `/kambaz_final`
   before the options. Use that as `DATABASE_CONNECTION_STRING` for the
   project backend only. If the same checkout is used for A6, export this
   variable in a dedicated project shell so the project URI takes precedence
   over the ignored A6 `.env`.
3. Run `npm run seed` in that shell. It inserts the course fixtures into
   `kambaz_final`. Faculty ownership of fixture courses is selected from an
   existing faculty enrollment when possible, with a faculty fixture fallback.
4. For local use set `SERVER_ENV=development`, `CLIENT_URL=http://localhost:3000`
   and the frontend's `NEXT_PUBLIC_HTTP_SERVER` to the local backend. Start
   Express with `npm start`. For a separate hosted service, use a unique
   `SESSION_SECRET` of at least 24 characters and the exact project frontend origin.

The quiz integration suite uses a fresh, loopback-only MongoDB instance.
Start one on a local port and run:

```sh
KAMBAZ_TEST_MONGO=mongodb://127.0.0.1:27196/kambaz_final node --test test/quizzes.test.js
```

Faculty preview uses the normal quiz renderer and grading rules with a
session-only attempt. A student sees only their own latest result. Availability
opens at Available and closes at Until. Webcam Required is an editable quiz
setting. The project does not capture or record video.
