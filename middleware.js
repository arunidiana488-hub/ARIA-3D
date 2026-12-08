import { NextResponse } from 'next/server';

async function validar(token) {
    try {
        if (!token || !process.env.AUTH_SECRET) return false;

        const partes = token.split('.');
        if (partes.length !== 2) return false;

        const [exp, firma] = partes;

        if (!/^\d+$/.test(exp) || !/^[a-f0-9]{64}$/.test(firma)) return false;
        if (Number(exp) <= Math.floor(Date.now()/1000)) return false;

        const encoder = new TextEncoder();

        const key = await crypto.subtle.importKey(
            'raw',
            encoder.encode(process.env.AUTH_SECRET),
            {name:'HMAC',hash:'SHA-256'},
            false,
            ['verify']
        );

        const bytes = Uint8Array.from(
            firma.match(/.{2}/g).map(x=>parseInt(x,16))
        );

        return await crypto.subtle.verify(
            'HMAC', key, bytes, encoder.encode(exp)
        );
    } catch {
        return false;
    }
}

export async function middleware(req) {
    const path = req.nextUrl.pathname;

    if (path === '/login' || path === '/api/auth/login') {
        return NextResponse.next();
    }

    const token = req.cookies.get('aria_session')?.value;

    if (await validar(token)) {
        return NextResponse.next();
    }

    if (path.startsWith('/api/')) {
        return NextResponse.json({error:'No autorizado'}, {status:401});
    }

    return NextResponse.redirect(new URL('/login', req.url));
}

export const config = {
    matcher: ['/((?!_next/static|_next/image|favicon.ico|logo.png).*)']
};
