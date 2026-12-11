import { REVIEW_ROLES } from './reviewRoles.js';

// Las cuentas de revisión y «Ver como» solo funcionan con REVIEW_MODE=on (se enciende en Render).
export function reviewModeEnabled() {
  return process.env.REVIEW_MODE === 'on';
}

// Una cuenta de revisión solo vale si su rol sigue en la lista de perfiles (Admin. de plataforma ya no está).
export function reviewAccountAllowed(user) {
  if (!user?.reviewerGroupId) return true;
  return reviewModeEnabled() && REVIEW_ROLES.some((perfil) => perfil.role === user.role);
}
