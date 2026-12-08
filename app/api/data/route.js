import {
  obtenerDatos, registrarRecurso, registrarCompra, registrarCotizacion,
  registrarPedido, registrarPago, entregarPedido, consumirRecurso,
  registrarGasto, registrarCliente, registrarProducto, guardarConfiguracion, eliminarRegistro, registrarInversion
} from '../../../lib/repository.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return Response.json(await obtenerDatos());
  } catch (error) {
    console.error('Error al cargar datos:', error);
    return Response.json({ error: 'No se pudieron cargar los datos' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { action, payload } = await request.json();
    switch (action) {
      case 'investment': await registrarInversion(payload); break;
      case 'delete': await eliminarRegistro(payload); break;
      case 'resource': await registrarRecurso(payload); break;
      case 'purchase': await registrarCompra(payload); break;
      case 'quote': await registrarCotizacion(payload); break;
      case 'order': await registrarPedido(payload); break;
      case 'payment': await registrarPago(payload); break;
      case 'finish': await entregarPedido(payload); break;
      case 'consume': await consumirRecurso(payload); break;
      case 'expense': await registrarGasto(payload); break;
      case 'clients': await registrarCliente(payload); break;
      case 'products': await registrarProducto(payload); break;
      case 'settings': await guardarConfiguracion(payload); break;
      default: return Response.json({ error: 'Accion desconocida' }, { status: 400 });
    }
    return Response.json(await obtenerDatos());
  } catch (error) {
    console.error('Error en PostgreSQL:', error);
    return Response.json({ error: error.message }, { status: 400 });
  }
}

