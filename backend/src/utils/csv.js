// CSV seguro para hojas de cálculo (componente 35): comillas dobles, protección contra fórmulas y marca BOM.
// Un texto que empieza con = + - @ tabulador o retorno se abre como fórmula en Excel; se antepone un apóstrofo.
export const BOM = String.fromCharCode(0xfeff);
const FORMULA = /^[=+\-@\t\r]/;

export function celdaCsv(valor) {
  let texto = valor === null || valor === undefined ? '' : valor instanceof Date ? valor.toISOString() : String(valor);
  if (FORMULA.test(texto)) texto = `'${texto}`;
  return `"${texto.replace(/"/g, '""')}"`;
}

export function aCsv(encabezado, filas) {
  return `${BOM}${[encabezado, ...filas].map((fila) => fila.map(celdaCsv).join(',')).join('\r\n')}\r\n`;
}

// Lee un CSV sencillo (comillas dobles, comas o punto y coma) sin ejecutar nada de su contenido.
export function leerCsv(texto, { maxFilas = 500 } = {}) {
  const limpio = String(texto || '').replace(new RegExp(`^${BOM}`), '');
  const separador = (limpio.split(/\r?\n/)[0] || '').includes(';') && !(limpio.split(/\r?\n/)[0] || '').includes(',') ? ';' : ',';
  const filas = [];
  let fila = [];
  let celda = '';
  let entreComillas = false;
  for (let i = 0; i < limpio.length; i += 1) {
    const c = limpio[i];
    if (entreComillas) {
      if (c === '"' && limpio[i + 1] === '"') { celda += '"'; i += 1; } else if (c === '"') entreComillas = false; else celda += c;
    } else if (c === '"') entreComillas = true;
    else if (c === separador) { fila.push(celda); celda = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i += 1;
      fila.push(celda); celda = '';
      if (fila.some((valor) => valor.trim() !== '')) filas.push(fila);
      fila = [];
      if (filas.length > maxFilas + 1) break;
    } else celda += c;
  }
  fila.push(celda);
  if (fila.some((valor) => valor.trim() !== '')) filas.push(fila);
  return filas.map((valores) => valores.map((valor) => valor.trim()));
}
