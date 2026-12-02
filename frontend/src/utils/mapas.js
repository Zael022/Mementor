// Utilidades de mapas (Parte E). «Cómo llegar» abre la app de mapas solo con las coordenadas del destino:
// MENTOR nunca pide ni envía la ubicación de la persona.

export const MODALIDADES = { virtual: 'Virtual', in_person: 'Presencial', hybrid: 'Híbrida' };

const redondear = (valor) => Number(valor).toFixed(6).replace(/\.?0+$/, '');

export function enlacesComoLlegar({ latitude, longitude }) {
  const destino = `${redondear(latitude)},${redondear(longitude)}`;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${destino}`,
    waze: `https://waze.com/ul?ll=${destino}&navigate=yes`,
  };
}

// Atribución obligatoria de OpenStreetMap y servidor de mosaicos.
export const MOSAICOS = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const ATRIBUCION = '&copy; <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a>';

// Centro por defecto al elegir una sede nueva: Costa Rica.
export const CENTRO_INICIAL = { latitude: 9.93, longitude: -84.08 };
