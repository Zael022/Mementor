import { partesResaltadas } from '../utils/busqueda.js';

// Texto con los términos de búsqueda marcados. Todo pasa por React, que escapa el HTML.
export default function Resaltado({ texto, terminos }) {
  return partesResaltadas(texto || '', terminos).map((parte, indice) => (
    parte.marca ? <mark key={indice}>{parte.texto}</mark> : <span key={indice}>{parte.texto}</span>
  ));
}
