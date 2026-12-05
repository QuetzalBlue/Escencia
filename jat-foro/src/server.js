import { createApp, ensureAdmin } from './app.js';
import { config } from './config.js';

const { app, db } = createApp(config);

// Primer arranque: crea la cuenta de administración si se definieron JAT_ADMIN_EMAIL y JAT_ADMIN_PASSWORD.
if (config.admin) {
  const { created } = await ensureAdmin(db, config.admin);
  if (created) console.log(`Cuenta de administración creada: ${config.admin.email}`);
}

const server = app.listen(config.port, () => {
  console.log(`Foro Jóvenes Atiempo en http://localhost:${server.address().port}`);
});

const shutdown = () => {
  server.close(() => {
    db.close();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
