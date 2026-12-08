import { NextResponse } from 'next/server';
import { pbkdf2, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(pbkdf2);

export const runtime = 'nodejs';

export async function POST(req) {
    try {
        const {usuario, clave} = await req.json();
        const {AUTH_USER, AUTH_SALT, AUTH_HASH, AUTH_SECRET} = process.env;

        if (!AUTH_USER || !AUTH_SALT || !AUTH_HASH || !AUTH_SECRET) {
            return NextResponse.json({error:'Configuracion incompleta'}, {status:503});
        }

        if (typeof clave !== 'string' || clave.length > 256) {
            return NextResponse.json({error:'Acceso denegado'}, {status:401});
        }

        const hash = await derive(clave, AUTH_SALT, 600000, 32, 'sha256');
        const esperado = Buffer.from(AUTH_HASH, 'base64');

        const valido = hash.length === esperado.length &&
            timingSafeEqual(hash, esperado);

        if (usuario !== AUTH_USER || !valido) {
            return NextResponse.json({error:'Acceso denegado'}, {status:401});
        }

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
        return NextResponse.json({error:'Solicitud invalida'}, {status:400});
    }
}
