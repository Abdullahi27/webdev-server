# Kambaz A6 backend

Set `DATABASE_CONNECTION_STRING` in the ignored backend `.env`, run `npm run seed` to insert missing fixtures, then run `npm start`. Check `GET /lab6/status` for the MongoDB connection.

## Seeded administrator

The administrator fixture has ID `999` and role `ADMIN`. In [the users fixture](Kambaz/Database/users.json), find that ID. For the seeded login, append `-999` to its fixture username and use its existing demo password. The suffix distinguishes the administrator from the faculty fixture that shares the original username. The seed script preserves existing database records.
