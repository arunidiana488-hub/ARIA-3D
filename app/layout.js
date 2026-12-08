import './style.css';

export const metadata = {
    title: 'ARIA 3D | Gestion empresarial',
    description: 'Sistema privado de gestion ARIA 3D'
};

export default function Layout({children}) {
    return (
        <html lang="es">
            <body>{children}</body>
        </html>
    );
}
