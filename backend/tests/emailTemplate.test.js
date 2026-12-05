import test from 'node:test';
import assert from 'node:assert/strict';
import { emailHtml } from '../src/utils/emailTemplate.js';

test('la plantilla escapa lo que escribe la persona y convierte el enlace principal en botón', () => {
  const html = emailHtml({
    subject: 'Restablece tu contraseña',
    text: 'Hola, <script>alert(1)</script>:\n\nAbre el enlace:\nhttps://mentor.test/restablecer?token=a&b=1\n\nSi no la pediste, ignora este correo.',
    actionLabel: 'Crear nueva contraseña',
  });
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('>Crear nueva contraseña</a>'));
  assert.ok(html.includes('href="https://mentor.test/restablecer?token=a&amp;b=1"'));
  assert.ok(html.includes('<title>Restablece tu contraseña</title>'));
});

test('las direcciones con sangría o dentro del texto quedan como enlace, y lo que sigue a «—» va al pie', () => {
  const html = emailHtml({
    subject: 'Novedades',
    text: 'Hola:\n\n• Nuevo material: Guía\n  https://mentor.test/curso/1\n\n—\nPreferencias: https://mentor.test/configuracion#avisos.',
  });
  assert.ok(!html.includes('Abrir MENTOR IA'));
  assert.ok(html.includes('<a href="https://mentor.test/curso/1"'));
  assert.ok(html.includes('<a href="https://mentor.test/configuracion#avisos"'));
  assert.match(html, /font-size:13px[^>]*>Preferencias:/);
});
