import pool from './db.js';
import { quote } from './cotizador.mjs';

const numero = (valor) => Number(valor ?? 0);
const esPositivo = (valor) => Number.isFinite(Number(valor)) && Number(valor) > 0;
const esNoNegativo = (valor) => Number.isFinite(Number(valor)) && Number(valor) >= 0;

export async function obtenerDatos() {
  const inversiones = await pool.query('SELECT * FROM inversiones ORDER BY nombre');
  const [recursos, clientes, productos, compras, cotizaciones, detalles, pedidos, pagos, gastos, configuracion] = await Promise.all([
    pool.query('SELECT * FROM recursos ORDER BY nombre'),
    pool.query('SELECT * FROM clientes ORDER BY nombre'),
    pool.query('SELECT * FROM productos ORDER BY nombre'),
    pool.query('SELECT * FROM compras ORDER BY fecha DESC'),
    pool.query('SELECT * FROM cotizaciones ORDER BY fecha DESC'),
    pool.query('SELECT * FROM detalle_cotizaciones ORDER BY id'),
    pool.query('SELECT * FROM pedidos ORDER BY fecha DESC'),
    pool.query('SELECT * FROM pagos ORDER BY fecha DESC'),
    pool.query('SELECT * FROM gastos ORDER BY fecha DESC'),
    pool.query('SELECT * FROM configuracion WHERE id = 1')
  ]);

  const totalPagado = new Map();
  for (const pago of pagos.rows) {
    totalPagado.set(pago.pedido_id, (totalPagado.get(pago.pedido_id) || 0) + numero(pago.monto));
  }

  return {
    investments: inversiones.rows.map(i=>({id:i.id,name:i.nombre,amount:numero(i.importe)})),
    resources: recursos.rows.map(r => ({ id: r.id, name: r.nombre, category: r.categoria, unit: r.unidad, cost: numero(r.costo), stock: numero(r.stock) })),
    clients: clientes.rows.map(c => ({ id: c.id, name: c.nombre, contact: c.contacto })),
    products: productos.rows.map(p => ({ id: p.id, name: p.nombre, description: p.descripcion })),
    purchases: compras.rows.map(c => ({ id: c.id, resource: c.recurso_id, qty: numero(c.cantidad), amount: numero(c.importe), date: c.fecha })),
    quotes: cotizaciones.rows.map(c => ({
      id: c.id, name: c.nombre, type: c.modalidad, qty: numero(c.cantidad), margin: numero(c.margen), factor: numero(c.factor), reserve: numero(c.reserva), method: c.metodo, manual: numero(c.precio_manual), date: c.fecha,
      items: detalles.rows.filter(d => d.cotizacion_id === c.id).map(d => ({ id: d.recurso_id, name: d.nombre, category: d.categoria, unit: d.unidad, qty: numero(d.cantidad), cost: numero(d.costo_unitario), scope: d.alcance })),
      result: {
        cost: numero(c.costo), reserve: numero(c.costo_reserva), total: numero(c.costo_total), reference: numero(c.referencia), suggested: numero(c.sugerido), price: numero(c.precio),
        profit: numero(c.precio) - numero(c.costo_total),
        margin: numero(c.precio) ? 100 * (numero(c.precio) - numero(c.costo_total)) / numero(c.precio) : 0
      }
    })),
    orders: pedidos.rows.map(p => ({
      id: p.id, quoteId: p.cotizacion_id, name: p.nombre, price: numero(p.precio), estimated: numero(p.costo_estimado), real: p.costo_real === null ? null : numero(p.costo_real),
      paid: Math.round((totalPagado.get(p.id) || 0) * 100) / 100, status: p.estado, date: p.fecha
    })),
    expenses: gastos.rows.map(g => ({ id: g.id, name: g.nombre, category: g.categoria, kind: g.tratamiento, amount: numero(g.importe), date: g.fecha })),
    settings: { investment: numero(configuracion.rows[0]?.inversion ?? 12500), margin: numero(configuracion.rows[0]?.margen ?? 40), factor: numero(configuracion.rows[0]?.factor ?? 4) }
  };
}

export async function registrarRecurso(datos) {
  if (!datos?.name?.trim() || !datos?.unit?.trim() || !esNoNegativo(datos.cost)) throw new Error('Recurso inválido');
  const resultado = await pool.query(
    `INSERT INTO recursos (nombre, categoria, unidad, costo, stock) VALUES ($1, $2, $3, $4, 0) RETURNING id`,
    [datos.name.trim(), datos.category || 'Otros', datos.unit.trim(), Number(datos.cost)]
  );
  return resultado.rows[0].id;
}

export async function registrarCompra(datos) {
  if (!datos?.resource || !esPositivo(datos.qty) || !esPositivo(datos.amount)) throw new Error('Compra inválida');
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const recursoResultado = await cliente.query('SELECT id, stock, costo FROM recursos WHERE id = $1 FOR UPDATE', [datos.resource]);
    if (recursoResultado.rowCount === 0) throw new Error('El recurso no existe');
    const recurso = recursoResultado.rows[0];
    const stockAnterior = numero(recurso.stock);
    const cantidad = Number(datos.qty);
    const importe = Number(datos.amount);
    const nuevoStock = stockAnterior + cantidad;
    const nuevoCosto = (stockAnterior * numero(recurso.costo) + importe) / nuevoStock;
    const compraResultado = await cliente.query('INSERT INTO compras (recurso_id, cantidad, importe) VALUES ($1, $2, $3) RETURNING id', [datos.resource, cantidad, importe]);
    const compraId = compraResultado.rows[0].id;
    await cliente.query('UPDATE recursos SET stock = $1, costo = $2 WHERE id = $3', [nuevoStock, nuevoCosto, datos.resource]);
    await cliente.query('INSERT INTO movimientos_inventario (recurso_id, compra_id, tipo, cantidad, costo_unitario) VALUES ($1, $2, $3, $4, $5)', [datos.resource, compraId, 'Entrada', cantidad, importe / cantidad]);
    await cliente.query('COMMIT');
    return compraId;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

export async function registrarCotizacion(datos) {
  if (!datos?.name?.trim() || !esPositivo(datos.qty) || !Number.isInteger(Number(datos.qty)) || !Array.isArray(datos.items) || datos.items.length === 0 ||
    !datos.items.every(i => i.name?.trim() && esPositivo(i.qty) && esNoNegativo(i.cost)) ||
    !esNoNegativo(datos.reserve) || Number(datos.reserve) > 100 || !esNoNegativo(datos.margin) || Number(datos.margin) >= 100 ||
    !esPositivo(datos.factor) || !esNoNegativo(datos.manual)) throw new Error('Cotización inválida');
  const resultado = quote(datos);
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const cotizacion = await cliente.query(
      `INSERT INTO cotizaciones (nombre, modalidad, cantidad, margen, factor, reserva, metodo, precio_manual, costo, costo_reserva, costo_total, referencia, sugerido, precio)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [datos.name.trim(), datos.type || 'Personalizado', Number(datos.qty), Number(datos.margin), Number(datos.factor), Number(datos.reserve), datos.method, Number(datos.manual), resultado.cost, resultado.reserve, resultado.total, resultado.reference, resultado.suggested, resultado.price]
    );
    const cotizacionId = cotizacion.rows[0].id;
    for (const item of datos.items) {
      await cliente.query(
        `INSERT INTO detalle_cotizaciones (cotizacion_id, recurso_id, nombre, categoria, unidad, cantidad, costo_unitario, alcance) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [cotizacionId, item.id || null, item.name, item.category, item.unit, Number(item.qty), Number(item.cost), item.scope]
      );
    }
    await cliente.query('COMMIT');
    return cotizacionId;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

export async function registrarPedido(datos) {
  if (!datos?.id) throw new Error('Debes seleccionar una cotización válida');
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const cotizacion = await cliente.query('SELECT id, nombre, precio, costo_total FROM cotizaciones WHERE id = $1 FOR UPDATE', [datos.id]);
    if (cotizacion.rowCount === 0) throw new Error('La cotización no existe');
    const existente = await cliente.query('SELECT id FROM pedidos WHERE cotizacion_id = $1', [datos.id]);
    if (existente.rowCount > 0) throw new Error('Esta cotización ya tiene un pedido');
    const c = cotizacion.rows[0];
    const pedido = await cliente.query(
      `INSERT INTO pedidos (cotizacion_id, nombre, precio, costo_estimado, estado) VALUES ($1,$2,$3,$4,'Pendiente') RETURNING id`,
      [c.id, c.nombre, c.precio, c.costo_total]
    );
    await cliente.query('COMMIT');
    return pedido.rows[0].id;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

// Registrar un abono sin superar el precio total del pedido.
export async function registrarPago(datos) {
  if (!datos?.id || !esPositivo(datos.amount)) throw new Error('El monto del pago debe ser mayor que cero');
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const pedido = await cliente.query('SELECT id, precio FROM pedidos WHERE id = $1 FOR UPDATE', [datos.id]);
    if (!pedido.rowCount) throw new Error('El pedido no existe');
    const pagos = await cliente.query('SELECT COALESCE(SUM(monto), 0) AS total FROM pagos WHERE pedido_id = $1', [datos.id]);
    const pendienteCentavos = Math.round((numero(pedido.rows[0].precio) - numero(pagos.rows[0].total)) * 100);
    const montoCentavos = Math.round(Number(datos.amount) * 100);
    if (montoCentavos <= 0 || montoCentavos > pendienteCentavos) throw new Error('El pago supera el saldo pendiente o el pedido ya esta pagado');
    await cliente.query('INSERT INTO pagos (pedido_id, monto) VALUES ($1, $2)', [datos.id, montoCentavos / 100]);
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

// Registrar el costo real y marcar el pedido como entregado.
export async function entregarPedido(datos) {
  if (!datos?.id || !esNoNegativo(datos.real)) throw new Error('Costo real invalido');
  const resultado = await pool.query(
    `UPDATE pedidos SET costo_real = $1, estado = 'Entregado'
     WHERE id = $2 AND estado <> 'Entregado' RETURNING id`,
    [Number(datos.real), datos.id]
  );
  if (!resultado.rowCount) throw new Error('Pedido inexistente o ya entregado');
}

// Consumir inventario y guardar la salida en movimientos_inventario.
export async function consumirRecurso(datos) {
  if (!datos?.id || !esPositivo(datos.qty)) throw new Error('Cantidad de consumo invalida');
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const recurso = await cliente.query('SELECT id, stock, costo FROM recursos WHERE id = $1 FOR UPDATE', [datos.id]);
    if (!recurso.rowCount) throw new Error('El recurso no existe');
    const cantidad = Number(datos.qty);
    if (numero(recurso.rows[0].stock) < cantidad) throw new Error('Stock insuficiente para el consumo');
    await cliente.query('UPDATE recursos SET stock = stock - $1 WHERE id = $2', [cantidad, datos.id]);
    await cliente.query(
      `INSERT INTO movimientos_inventario (recurso_id, tipo, cantidad, costo_unitario)
       VALUES ($1, 'Salida', $2, $3)`,
      [datos.id, cantidad, numero(recurso.rows[0].costo)]
    );
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

export async function registrarGasto(datos) {
  if (!datos?.name?.trim() || !esPositivo(datos.amount)) throw new Error('Gasto invalido');
  if (!['General', 'Incluido en costo de pedido'].includes(datos.kind)) throw new Error('Tratamiento de gasto invalido');
  await pool.query(
    'INSERT INTO gastos (nombre, categoria, tratamiento, importe) VALUES ($1, $2, $3, $4)',
    [datos.name.trim(), datos.category || 'Otros', datos.kind, Number(datos.amount)]
  );
}

export async function registrarCliente(datos) {
  if (!datos?.name?.trim()) throw new Error('El nombre del cliente es obligatorio');
  await pool.query('INSERT INTO clientes (nombre, contacto) VALUES ($1, $2)', [datos.name.trim(), datos.contact?.trim() || '']);
}

export async function registrarProducto(datos) {
  if (!datos?.name?.trim()) throw new Error('El nombre del producto es obligatorio');
  await pool.query('INSERT INTO productos (nombre, descripcion) VALUES ($1, $2)', [datos.name.trim(), datos.description?.trim() || '']);
}

export async function guardarConfiguracion(datos) {
  if (!esNoNegativo(datos?.investment) || !esNoNegativo(datos?.margin) || Number(datos.margin) >= 100 || !esPositivo(datos?.factor)) {
    throw new Error('Parametros de configuracion invalidos');
  }
  await pool.query(
    `INSERT INTO configuracion (id, inversion, margen, factor)
     VALUES (1, $1, $2, $3)
     ON CONFLICT (id) DO UPDATE SET
       inversion = EXCLUDED.inversion,
       margen = EXCLUDED.margen,
       factor = EXCLUDED.factor`,
    [Number(datos.investment), Number(datos.margin), Number(datos.factor)]
  );
}

export async function eliminarRegistro(datos) {
  const tablas = {
    investment: 'inversiones',
    quote: 'cotizaciones',
    order: 'pedidos',
    payment: 'pagos',
    resource: 'recursos',
    purchase: 'compras',
    expense: 'gastos',
    clients: 'clientes',
    products: 'productos'
  };

  const tipo = datos?.type;
  const id = datos?.id;

  if (!Object.hasOwn(tablas, tipo) || typeof id !== 'string' || !id) {
    throw new Error('Registro invalido');
  }

  const tabla = tablas[tipo];
  const c = await pool.connect();

  try {
    await c.query('BEGIN');

    await c.query(`
      LOCK TABLE recursos, compras,
      movimientos_inventario, cotizaciones,
      detalle_cotizaciones, pedidos, pagos
      IN SHARE ROW EXCLUSIVE MODE
    `);

    const registro = await c.query(
      `SELECT * FROM ${tabla} WHERE id = $1 FOR UPDATE`,
      [id]
    );

    if (!registro.rowCount) {
      throw new Error('El registro no existe');
    }

    const r = registro.rows[0];

    if (tipo === 'quote') {
      const pedidos = await c.query(
        'SELECT id FROM pedidos WHERE cotizacion_id = $1',
        [id]
      );

      if (pedidos.rowCount) {
        throw new Error('La cotizacion tiene un pedido asociado');
      }

      await c.query(
        'DELETE FROM detalle_cotizaciones WHERE cotizacion_id = $1',
        [id]
      );
    }

    if (tipo === 'order') {
      const pagos = await c.query(
        'SELECT id FROM pagos WHERE pedido_id = $1',
        [id]
      );

      if (pagos.rowCount || r.estado === 'Entregado') {
        throw new Error('Pedido entregado o con pagos registrados');
      }
    }

    if (tipo === 'resource') {
      const referencias = await c.query(`
        SELECT id FROM compras WHERE recurso_id = $1
        UNION ALL
        SELECT id::text FROM movimientos_inventario WHERE recurso_id = $1
        UNION ALL
        SELECT id::text FROM detalle_cotizaciones WHERE recurso_id = $1
      `, [id]);

      if (referencias.rowCount || Number(r.stock) !== 0) {
        throw new Error('El recurso tiene movimientos, stock o cotizaciones');
      }
    }

    if (tipo === 'purchase') {
      const movimientos = await c.query(
        'SELECT * FROM movimientos_inventario WHERE recurso_id = $1',
        [r.recurso_id]
      );

      if (
        movimientos.rowCount !== 1 ||
        movimientos.rows[0].tipo !== 'Entrada' ||
        movimientos.rows[0].compra_id !== id
      ) {
        throw new Error('La compra tiene movimientos posteriores o asociados. Requiere ajuste de inventario');
      }

      const ajuste = await c.query(
        'UPDATE recursos SET stock = stock - $1 WHERE id = $2 AND stock = $1 RETURNING id',
        [r.cantidad, r.recurso_id]
      );

      if (!ajuste.rowCount) {
        throw new Error('El stock no coincide con la compra');
      }

      await c.query(
        'DELETE FROM movimientos_inventario WHERE compra_id = $1',
        [id]
      );
    }

    await c.query(
      `DELETE FROM ${tabla} WHERE id = $1`,
      [id]
    );

    await c.query('COMMIT');

  } catch (error) {
    await c.query('ROLLBACK');
    throw error;
  } finally {
    c.release();
  }
}


export async function registrarInversion(datos) {
  if (!datos?.name?.trim() || !esPositivo(datos.amount)) throw new Error('Inversión inválida');
  if (datos.id) {
    const r=await pool.query('UPDATE inversiones SET nombre=$1, importe=$2 WHERE id=$3',[datos.name.trim(),Number(datos.amount),datos.id]);
    if(!r.rowCount) throw new Error('Activo no encontrado');
  } else await pool.query('INSERT INTO inversiones(nombre,importe) VALUES($1,$2)',[datos.name.trim(),Number(datos.amount)]);
}
