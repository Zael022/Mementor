import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { prefiereMenosMovimiento } from '../hooks/useMovimiento.js';
import { ATRIBUCION, MOSAICOS } from '../utils/mapas.js';

// Mapa de OpenStreetMap con Leaflet (Parte E). Se carga aparte: solo cuando se abre una sede o una clase presencial.
// Con «alElegir», un clic en el mapa elige las coordenadas (también se pueden escribir en los campos de texto).
export default function MapaLugar({ puntos = [], zoom = 17, alElegir, etiqueta }) {
  const contenedor = useRef(null);
  const mapa = useRef(null);
  const capa = useRef(null);
  const elegir = useRef(alElegir);
  elegir.current = alElegir;

  useEffect(() => {
    // Con «menos movimiento» el mapa no anima el zoom ni los mosaicos.
    const animar = !prefiereMenosMovimiento();
    const instancia = L.map(contenedor.current, { scrollWheelZoom: false, keyboard: true, zoomAnimation: animar, fadeAnimation: animar, markerZoomAnimation: animar });
    L.tileLayer(MOSAICOS, { maxZoom: 19, attribution: ATRIBUCION }).addTo(instancia);
    instancia.attributionControl.setPrefix(false);
    capa.current = L.layerGroup().addTo(instancia);
    instancia.on('click', (evento) => elegir.current?.({ latitude: Number(evento.latlng.lat.toFixed(6)), longitude: Number(evento.latlng.lng.toFixed(6)) }));
    mapa.current = instancia;
    return () => { instancia.remove(); mapa.current = null; };
  }, []);

  // Marcadores circulares (sin imágenes externas) y encuadre de los puntos.
  const firma = JSON.stringify(puntos);
  useEffect(() => {
    const instancia = mapa.current;
    if (!instancia) return;
    capa.current.clearLayers();
    const validos = puntos.filter((punto) => Number.isFinite(punto.latitude) && Number.isFinite(punto.longitude));
    for (const punto of validos) {
      const marcador = L.circleMarker([punto.latitude, punto.longitude], { radius: 9, color: '#c2410c', weight: 3, fillColor: '#fb923c', fillOpacity: 0.9 });
      if (punto.etiqueta) marcador.bindTooltip(punto.etiqueta, { direction: 'top', offset: [0, -8] });
      marcador.addTo(capa.current);
    }
    if (validos.length === 1) instancia.setView([validos[0].latitude, validos[0].longitude], zoom);
    else if (validos.length > 1) instancia.fitBounds(validos.map((punto) => [punto.latitude, punto.longitude]), { padding: [30, 30], maxZoom: zoom });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, zoom]);

  return <div ref={contenedor} className="mapa-lugar" role="region" aria-label={etiqueta} tabIndex={-1} />;
}
