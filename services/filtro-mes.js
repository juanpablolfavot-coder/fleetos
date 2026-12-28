// ════════════════════════════════════════════════════════════════════
//  Filtro "un mes completo" para los listados que alimentan totales.
//
//  Los listados (OT, cargas, OC) traen solo los últimos registros. Para sumar
//  un mes eso no alcanza: con más de 100 cargas, el Panel mostraba menos gasto
//  del real. Con ?mes=AAAA-MM el listado devuelve ese mes entero, sin tope (el
//  propio mes acota la cantidad) y con los mismos filtros de rol de siempre.
// ════════════════════════════════════════════════════════════════════
const TZ = 'America/Argentina/Buenos_Aires';

const mesValido = (mes) => typeof mes === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(mes);

// Condición SQL: `columna` cae en el mes, en hora argentina. Agrega el
// parámetro a `params`. `columna` la escribe el código, nunca el usuario.
function condicionMes(columna, mes, params) {
  params.push(`${mes}-01`);
  const ini = `$${params.length}::date::timestamp`;
  return `(${columna} >= ${ini} AT TIME ZONE '${TZ}' AND ${columna} < (${ini} + INTERVAL '1 month') AT TIME ZONE '${TZ}')`;
}

module.exports = { mesValido, condicionMes };
