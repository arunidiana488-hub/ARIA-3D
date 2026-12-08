'use client';

import { useState } from 'react';

export default function Login() {
    const [usuario, setUsuario] = useState('');
    const [clave, setClave] = useState('');
    const [visible, setVisible] = useState(false);
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(false);

    async function ingresar(e) {
        e.preventDefault();
        setError('');
        setCargando(true);

        try {
            const res = await fetch('/api/auth/login', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({usuario, clave})
            });

            if (res.ok) {
                window.location.href = '/';
            } else {
                setError(res.status === 429 ? 'Demasiados intentos. Espera 15 minutos.' : res.status === 503 ? 'Servicio temporalmente no disponible.' : 'Usuario o contrasena incorrectos.');
            }
        } catch {
            setError('No se pudo conectar. Intenta nuevamente.');
        } finally {
            setCargando(false);
        }
    }

    return (
        <main style={{
            minHeight:'100vh',
            display:'flex',
            alignItems:'center',
            justifyContent:'center',
            background:'linear-gradient(135deg,#e9dff5,#f8dce8,#d9edf7)',
            padding:'24px',
            fontFamily:'Arial,sans-serif'
        }}>
            <div style={{
                width:'100%',
                maxWidth:'410px',
                background:'#fff',
                borderRadius:'28px',
                padding:'36px',
                boxSizing:'border-box',
                boxShadow:'0 20px 60px #79618b25',
                color:'#59466f'
            }}>
                <img src="/logo.png" alt="ARIA 3D"
                    style={{width:'180px',display:'block',margin:'0 auto'}} />

                <h1 style={{textAlign:'center',fontSize:'26px'}}>
                    Bienvenida, Diana
                </h1>

                <p style={{textAlign:'center',color:'#897b98'}}>
                    Ingresa a tu espacio de gestion
                </p>

                <form onSubmit={ingresar}
                    style={{display:'grid',gap:'15px',marginTop:'28px'}}>

                    <label>Usuario</label>
                    <input required value={usuario}
                        autoComplete="username"
                        onChange={e=>setUsuario(e.target.value)}
                        placeholder="Escribe tu usuario"
                        style={{padding:'14px',border:'1px solid #ddd2e8',
                        borderRadius:'12px',width:'100%',boxSizing:'border-box'}} />

                    <label>Contrasena</label>
                    <input required value={clave}
                        autoComplete="current-password"
                        type={visible?'text':'password'}
                        onChange={e=>setClave(e.target.value)}
                        placeholder="Escribe tu contrasena"
                        style={{padding:'14px',border:'1px solid #ddd2e8',
                        borderRadius:'12px',width:'100%',boxSizing:'border-box'}} />

                    <label style={{fontSize:'13px'}}>
                        <input type="checkbox" checked={visible}
                            onChange={e=>setVisible(e.target.checked)} />
                        {' Mostrar contrasena'}
                    </label>

                    {error && <p style={{color:'#b84d67'}}>{error}</p>}

                    <button disabled={cargando} type="submit"
                        style={{padding:'15px',border:0,borderRadius:'12px',
                        background:'#c9b4e5',color:'#49365f',
                        fontWeight:'bold',fontSize:'16px',cursor:'pointer'}}>
                        {cargando?'Ingresando...':'Iniciar sesion'}
                    </button>
                </form>

                <p style={{textAlign:'center',fontSize:'12px',
                    marginTop:'28px',color:'#897b98'}}>
                    ARIA 3D - Acceso privado
                </p>
            </div>
        </main>
    );
}
