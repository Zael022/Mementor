// Versión HTML de los correos con el diseño de MENTOR IA, armada a partir del texto plano.
// El texto sigue yendo junto para quien no ve HTML. Estilos en línea y tablas: así lo leen todos los clientes de correo.

const COLOR = {
  fondo: '#f4f6fc', panel: '#ffffff', tinta: '#181b3e', oscuro: '#14193d', azul: '#3452e1',
  lima: '#c5ef6a', tenue: '#5a6384', linea: '#dce2f2', cielo: '#eaeeff',
};
const LETRA = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const URL_SUELTA = /^https?:\/\/\S+$/;
const URL_EN_TEXTO = /https?:\/\/[^\s<]+[^\s<.,;:)»]/g;

export function escapeHtml(valor) {
  return String(valor)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Escapa una línea y convierte sus direcciones en enlaces.
function lineaConEnlaces(linea) {
  return escapeHtml(linea).replace(URL_EN_TEXTO, (url) => `<a href="${url}" style="color:${COLOR.azul};word-break:break-all;">${url}</a>`);
}

function boton(url, etiqueta) {
  const href = escapeHtml(url);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px;"><tr>
<td style="border-radius:10px;background:${COLOR.azul};">
<a href="${href}" style="display:inline-block;padding:13px 26px;font-family:${LETRA};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">${escapeHtml(etiqueta)}</a>
</td></tr></table>
<p style="margin:0 0 18px;font-size:13px;line-height:1.5;color:${COLOR.tenue};">Si el botón no funciona, copia este enlace en tu navegador:<br><a href="${href}" style="color:${COLOR.azul};word-break:break-all;">${href}</a></p>`;
}

// Un párrafo por bloque separado con línea en blanco; una dirección sola en su línea, sin sangría, se vuelve botón.
function cuerpo(lineas, etiquetaBoton, pequeño = false) {
  const estilo = pequeño
    ? `margin:0 0 10px;font-size:13px;line-height:1.5;color:${COLOR.tenue};`
    : `margin:0 0 16px;font-size:16px;line-height:1.6;color:${COLOR.tinta};`;
  const partes = [];
  let parrafo = [];
  const cerrar = () => { if (parrafo.length) partes.push(`<p style="${estilo}">${parrafo.join('<br>')}</p>`); parrafo = []; };
  for (const linea of lineas) {
    const limpia = linea.trim();
    if (!limpia) cerrar();
    // Las direcciones con sangría (listas de avisos) quedan como enlace, no como botón.
    else if (!pequeño && linea === limpia && URL_SUELTA.test(limpia)) { cerrar(); partes.push(boton(limpia, etiquetaBoton)); }
    else parrafo.push(lineaConEnlaces(linea));
  }
  cerrar();
  return partes.join('\n');
}

// Arma el documento completo. Lo que sigue a una línea «—» va como pie, en letra pequeña.
export function emailHtml({ subject, text, actionLabel = 'Abrir MENTOR IA' }) {
  const lineas = String(text).split('\n');
  const corte = lineas.findIndex((linea) => linea.trim() === '—');
  const principal = corte === -1 ? lineas : lineas.slice(0, corte);
  const pie = corte === -1 ? [] : lineas.slice(corte + 1);
  const piePropio = pie.length ? cuerpo(pie, actionLabel, true) : '';
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${COLOR.fondo};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${COLOR.fondo};">
<tr><td align="center" style="padding:28px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:${LETRA};">
<tr><td style="background:${COLOR.oscuro};border-radius:16px 16px 0 0;padding:22px 30px;">
<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${COLOR.lima};margin-right:10px;vertical-align:middle;"></span><span style="font-size:20px;font-weight:800;letter-spacing:0.5px;color:#ffffff;vertical-align:middle;">MENTOR IA</span>
</td></tr>
<tr><td style="background:${COLOR.panel};padding:30px 30px 14px;border-left:1px solid ${COLOR.linea};border-right:1px solid ${COLOR.linea};">
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:${COLOR.tinta};">${escapeHtml(subject)}</h1>
${cuerpo(principal, actionLabel)}
</td></tr>
<tr><td style="background:${COLOR.cielo};border-radius:0 0 16px 16px;padding:18px 30px;border:1px solid ${COLOR.linea};border-top:0;">
${piePropio}<p style="margin:0;font-size:12px;line-height:1.5;color:${COLOR.tenue};">MENTOR IA · Plataforma educativa. Este es un correo automático: no respondas a este mensaje.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
