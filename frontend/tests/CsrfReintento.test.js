import { afterEach, expect, it, vi } from 'vitest';
import { api, setCsrfToken } from '../src/services/api.js';

const respuesta = (status, payload) => ({ status, ok: status >= 200 && status < 300, json: async () => payload });
const csrf = () => respuesta(403, { error: { code: 'CSRF_INVALID', message: 'Sesión desactualizada.' } });
afterEach(() => { setCsrfToken(null); vi.unstubAllGlobals(); });

it('actualiza el token y reintenta una vez si la cuenta no cambió', async () => {
  setCsrfToken('anterior', 7);
  const fetch = vi.fn().mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(respuesta(200, { data: { csrfToken: 'nuevo', user: { id: 7 } } }))
    .mockResolvedValueOnce(respuesta(200, { data: { ok: true } }));
  vi.stubGlobal('fetch', fetch);
  expect((await api.post('/courses/1/announcements', { title: 'Prueba' })).data.ok).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls[2][1].headers['x-csrf-token']).toBe('nuevo');
});

it('no repite la operación si la sesión pertenece a otra cuenta', async () => {
  setCsrfToken('anterior', 7);
  const fetch = vi.fn().mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(respuesta(200, { data: { csrfToken: 'otro', user: { id: 8 } } }));
  vi.stubGlobal('fetch', fetch);
  await expect(api.post('/courses/1/announcements', {})).rejects.toMatchObject({ code: 'CSRF_INVALID' });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('recupera el token al iniciar sesión si quedó una cookie de una sesión anterior', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(respuesta(200, { data: { csrfToken: 'nuevo', user: { id: 7 } } }))
    .mockResolvedValueOnce(respuesta(200, { data: { user: { id: 8 } } }));
  vi.stubGlobal('fetch', fetch);
  expect((await api.post('/auth/login', { email: 'persona@prueba.test', password: 'clave' })).data.user.id).toBe(8);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('no reintenta indefinidamente ni reintenta otros errores 403', async () => {
  setCsrfToken('anterior', 7);
  const fetch = vi.fn().mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(respuesta(200, { data: { csrfToken: 'nuevo', user: { id: 7 } } }))
    .mockResolvedValueOnce(csrf());
  vi.stubGlobal('fetch', fetch);
  await expect(api.post('/courses/1/announcements', {})).rejects.toMatchObject({ code: 'CSRF_INVALID' });
  expect(fetch).toHaveBeenCalledTimes(3);
  fetch.mockReset().mockResolvedValue(respuesta(403, { error: { code: 'FORBIDDEN', message: 'Sin permiso.' } }));
  await expect(api.post('/courses/1/announcements', {})).rejects.toMatchObject({ code: 'FORBIDDEN' });
  expect(fetch).toHaveBeenCalledTimes(1);
});
