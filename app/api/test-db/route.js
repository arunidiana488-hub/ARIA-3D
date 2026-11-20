
import { obtenerDatos } from '../../../lib/repository.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const datos = await obtenerDatos();

    return Response.json({
      success: true,
      sistema: 'ARIA 3D',
      mensaje: 'Lectura de PostgreSQL correcta',
      resumen: {
        recursos: datos.resources.length,
        clientes: datos.clients.length,
        productos: datos.products.length,
        cotizaciones: datos.quotes.length,
        pedidos: datos.orders.length
      },
      configuracion: datos.settings,
      recursos: datos.resources
    });

  } catch (error) {
    console.error('Error de lectura PostgreSQL:', error);

    return Response.json({
      success: false,
      mensaje: 'No se pudieron leer los datos de PostgreSQL'
    }, { status: 500 });
  }
}
