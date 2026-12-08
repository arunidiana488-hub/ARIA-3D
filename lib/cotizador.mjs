import { quote as originalQuote } from './calc.mjs';

export function quote(q) {
  const base = originalQuote(q);

  if (q.method !== 'rapido') return base;

  const unidades = Number(q.qty) || 1;
  const factor = Number(q.factor) || 4;
  let filamento = 0;
  let adicionales = 0;

  for (const i of q.items || []) {
    const costo =
      Number(i.qty || 0) *
      Number(i.cost || 0) *
      (i.scope === 'unidad' ? unidades : 1);

    if (i.category === 'Filamento') {
      filamento += costo;
    } else {
      adicionales += costo;
    }
  }

  const precio = Math.round(
    (filamento * factor + adicionales) * 100
  ) / 100;

  const costo = Math.round(
    (filamento + adicionales) * 100
  ) / 100;

  const reserva = Math.round(
    costo * Number(q.reserve || 0)
  ) / 100;

  const total = costo + reserva;
  const utilidad = precio - total;

  return {
    ...base,
    cost: costo,
    reserve: reserva,
    total,
    reference: precio,
    suggested: precio,
    price: precio,
    profit: utilidad,
    margin: precio > 0 ? utilidad / precio * 100 : 0
  };
}
