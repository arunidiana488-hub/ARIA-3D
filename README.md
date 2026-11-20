# ARIA 3D
MVP local de gestión de impresión 3D. Next.js App Router, React, API REST y CSS responsive. Logo original incluido.

## Inicio en Windows / VS Code
1. Descomprimir y abrir la carpeta aria-3d.
2. Instalar Node.js 22 LTS si hace falta.
3. En terminal ejecutar `npm install`, `npm test`, `npm run dev`.
4. Abrir http://localhost:3000. Si PowerShell bloquea npm, usar `npm.cmd install` y `npm.cmd run dev`.

## Alcance
Cotización dinámica, tres métodos de precio, costo por unidad/pedido, duplicación, impresión de cotización comercial, pedidos y pagos parciales, registro de costo real al entregar, compras con promedio ponderado, salidas manuales, gastos, clientes, catálogo y dashboard. Los datos persisten en `.data/state.json`. Guardar una copia de esa carpeta para respaldo. No contiene credenciales.

Los costos iniciales desconocidos son cero: completarlos antes de cotizar. Bs 140/kg asumido. Inversión histórica Bs 12500. La modalidad etiqueta el trabajo; añadir o quitar conceptos según corresponda. Las tarifas son costos, no cargos comerciales. El multiplicador rápido solo usa filamento. Los gastos generales no deben incluirse también en el costo real de pedidos; usar el tratamiento adecuado. Compra de inventario afecta caja, consumo afecta costo. La salida de stock y costo real se registran manualmente y no están vinculados automáticamente. Clientes y catálogo son registros independientes en esta versión. No hay historial individual de pagos ni devoluciones, impuestos, autenticación o reportes por fecha todavía.

## Supabase (siguiente etapa)
No publicar este modo local en internet: no tiene autenticación. El API usa almacenamiento JSON de un solo proceso, no apto para múltiples usuarios o despliegue serverless. La migración de referencia en supabase es un esquema inicial independiente, no conectado al API. Crear proyecto Supabase, definir autenticación/RLS, ejecutar migraciones revisadas, reemplazar repositorio local, implementar transacciones de stock y pagos, y probar seguridad antes de producción. No se necesita una cuenta Supabase para la prueba local.
