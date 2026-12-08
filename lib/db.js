import pg from 'pg';

const { Pool } = pg;

const config = process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL
    }
    : {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD
    };

const pool = globalThis.aria3dPool || new Pool({
    ...config,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 20000
});

if (process.env.NODE_ENV !== 'production') {
    globalThis.aria3dPool = pool;
}

export default pool;
