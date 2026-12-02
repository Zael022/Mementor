// Fecha de publicación (Parte D): se fija la primera vez que algo pasa de borrador a visible
// y no cambia al editarlo después, así el calendario y la búsqueda muestran cuándo se publicó.
export function registrarPublicacion(Model, estadosVisibles = ['published']) {
  const fijar = (registro) => {
    if (!registro.publishedAt && estadosVisibles.includes(registro.status)) registro.publishedAt = new Date();
  };
  Model.addHook('beforeCreate', fijar);
  Model.addHook('beforeUpdate', fijar);
}

// Las grabaciones de una clase se publican cuando el docente agrega el enlace por primera vez.
export function registrarGrabacion(Model) {
  const fijar = (registro) => {
    if (registro.recordingUrl && !registro.recordingPublishedAt) registro.recordingPublishedAt = new Date();
  };
  Model.addHook('beforeCreate', fijar);
  Model.addHook('beforeUpdate', fijar);
}
