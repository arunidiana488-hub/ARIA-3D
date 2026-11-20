
import pool from '../../../lib/db.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const resultado = await pool.query(
            'SELECT current_database() AS database, NOW() AS fecha'
        );

        return Response.json({
            success: true,
            sistema: 'ARIA 3D',
            estado: 'PostgreSQL conectado',
            datos: resultado.rows[0]
        });

    } catch (error) {
        console.error(error);

        return Response.json({
            success: false,
            estado: 'Error de conexión'
        }, { status: 500 });
    }
}
