import { NextResponse } from 'next/server';

export async function POST(req) {
    const res = NextResponse.redirect(new URL('/login', req.url), 303);

    res.cookies.set('aria_session', '', {
        httpOnly:true,
        secure:process.env.NODE_ENV === 'production',
        sameSite:'strict',
        path:'/',
        maxAge:0
    });

    return res;
}
