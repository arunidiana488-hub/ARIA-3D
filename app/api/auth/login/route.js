import { NextResponse } from 'next/server';
import { pbkdf2, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import pool from '../../../../lib/db';

const derive = promisify(pbkdf2);

export const runtime = 'nodejs';

export async function POST(req) {
    try {
        const { AUTH_USER, AUTH_SALT, AUTH_HASH, AUTH_SECRET } = process.env;

        if (!AUTH_USER || !AUTH_SALT || !AUTH_HASH || !AUTH_SECRET) {
            return NextResponse.json(
                {error:'Configuracion incompleta'}, {status:503}
            );
        }

        const {usuario, clave} = await req.json();

        if (typeof clave !== 'string' || clave.length > 256 ||
            typeof usuario !== 'string' || usuario.length > 100) {
            return NextResponse.json(
                {error:'Acceso denegado'}, {status:401}
            );
        }

        await pool.query(`
            CREATE TABLE IF NOT EXISTS auth_intentos (
                id TEXT PRIMARY KEY,
                intentos INTEGER NOT NULL DEFAULT 0,
                vence TIMESTAMPTZ NOT NULL
            )
        `);

        const limite = await pool.query(`
            INSERT INTO auth_intentos (id, intentos, vence)
            VALUES ('admin', 1, NOW() + INTERVAL '15 minutes')
            ON CONFLICT (id) DO UPDATE SET
                intentos = CASE
                    WHEN auth_intentos.vence <= NOW() THEN 1
                    ELSE auth_intentos.intentos + 1
                END,
                vence = CASE
                    WHEN auth_intentos.vence <= NOW()
                    THEN NOW() + INTERVAL '15 minutes'
                    ELSE auth_intentos.vence
                END
            RETURNING intentos
        `);

        if (limite.rows[0].intentos > 5) {
            return NextResponse.json(
                {error:'Demasiados intentos. Espera 15 minutos.'},
                {status:429}
            );
        }

        const hash = await derive(
            clave, AUTH_SALT, 600000, 32, 'sha256'
        );

        const esperado = Buffer.from(AUTH_HASH, 'base64');

        const valido = hash.length === esperado.length &&
            timingSafeEqual(hash, esperado);

        if (usuario !== AUTH_USER || !valido) {
            return NextResponse.json(
                {error:'Acceso denegado'}, {status:401}
            );
        }

        await pool.query(
            "DELETE FROM auth_intentos WHERE id = 'admin'"
        );

        const exp = String(Math.floor(Date.now()/1000) + 604800);

        const firma = createHmac('sha256', AUTH_SECRET)
            .update(exp).digest('hex');

        const res = NextResponse.json({success:true});

        res.cookies.set('aria_session', exp+'.'+firma, {
            httpOnly:true,
            secure:process.env.NODE_ENV === 'production',
            sameSite:'strict',
            path:'/',
            maxAge:604800
        });

        return res;

    } catch {
        return NextResponse.json(
            {error:'No se pudo iniciar sesion'}, {status:503}
        );
    }
}
