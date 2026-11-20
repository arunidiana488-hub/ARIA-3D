const fs = require('fs');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5433),
  database: process.env.DB_NAME || 'aria3d_db',
  user: process.env.DB_USER || 'aria3d_admin',
  password: process.env.DB_PASSWORD
});

(async () => {
  const result = await pool.query(`
    SELECT table_name, column_name, data_type,
           is_nullable, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, ordinal_position
  `);

  fs.writeFileSync(
    'estructura_actual.json',
    JSON.stringify(result.rows, null, 2)
  );

  console.log('Estructura exportada:', result.rowCount, 'columnas');
  await pool.end();
})().catch(error => {
  console.error(error.message);
  process.exit(1);
});
