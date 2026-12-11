// Cursos públicos de prueba para el catálogo (ADR 0011 y 0018). Solo se usan con DEMO_MODE encendido.
// Cubren los casos que hay que poder probar: gratis, con precio en colones, con precio en dólares y con cupo.

const leccion = (title, bodyMd) => ({ title, bodyMd });
const REEMBOLSO = 'Curso de prueba: puedes pedir el reembolso desde «Mis pagos» durante los primeros 7 días. En modo de pruebas no se cobra dinero.';

export const DEMO_CATALOG_COURSES = [
  {
    key: 'html',
    course: { code: 'PRUEBA-CAT-HTML', title: 'Primeros pasos con HTML · prueba', description: 'Curso público de prueba, gratis, para recorrer el catálogo.' },
    // La cuenta de aprendiz de prueba queda matriculada aquí, con la primera lección hecha.
    learnerEnrolled: true,
    listing: {
      summary: 'Arma tu primera página web desde cero, sin instalar nada.',
      description: 'Curso gratis y a tu ritmo para entender cómo se escribe una página web. Aprendes la estructura de un documento HTML, títulos, párrafos, listas, enlaces e imágenes, y terminas con una página personal sencilla.',
      objectives: 'Escribir un documento HTML válido.\nUsar títulos, párrafos, listas, enlaces e imágenes.\nPublicar una página personal sencilla.',
      targetAudience: 'Personas sin experiencia en programación.',
      requirements: 'Una computadora con navegador.',
      modality: 'virtual', language: 'es', level: 'beginner', selfPaced: true, durationHours: 6, capacity: null,
      priceAmount: 0, currency: 'CRC', refundPolicy: null,
    },
    modules: [
      {
        title: 'La estructura de una página',
        topics: [
          {
            title: '¿Qué es HTML?',
            learningObjective: 'Reconocer las partes de un documento HTML.',
            lessons: [leccion('Tu primer documento', `# Tu primer documento

HTML describe **qué es** cada parte de una página: un título, un párrafo, una lista.

\`\`\`html
<!DOCTYPE html>
<html lang="es">
  <head><title>Mi página</title></head>
  <body>
    <h1>Hola</h1>
    <p>Esta es mi primera página.</p>
  </body>
</html>
\`\`\`

## Para recordar
- \`<head>\` guarda datos de la página (como el título de la pestaña).
- \`<body>\` guarda lo que se ve.`)],
          },
          {
            title: 'Títulos y párrafos',
            learningObjective: 'Ordenar el texto con títulos y párrafos.',
            lessons: [leccion('Ordenar el texto', `# Ordenar el texto

Hay seis niveles de título, de \`<h1>\` a \`<h6>\`. Usa uno solo \`<h1>\` por página y baja de nivel en orden.

Cada párrafo va en su propio \`<p>\`.

## Practica
Escribe una página con un título, dos subtítulos y un párrafo debajo de cada uno.`)],
          },
        ],
      },
      {
        title: 'Enlaces e imágenes',
        topics: [
          {
            title: 'Enlaces',
            learningObjective: 'Crear enlaces a otras páginas.',
            lessons: [leccion('Enlazar páginas', `# Enlazar páginas

Un enlace usa \`<a>\` y su destino va en \`href\`:

\`\`\`html
<a href="https://developer.mozilla.org/es/">Documentación de MDN</a>
\`\`\`

El texto del enlace debe decir adónde lleva: evita «clic aquí».`)],
          },
          {
            title: 'Imágenes',
            learningObjective: 'Agregar imágenes con texto alternativo.',
            lessons: [leccion('Imágenes accesibles', `# Imágenes accesibles

\`\`\`html
<img src="foto.jpg" alt="Mi perro dormido en el sofá">
\`\`\`

El atributo \`alt\` describe la imagen para quien usa un lector de pantalla o cuando la imagen no carga.`)],
          },
        ],
      },
    ],
  },
  {
    key: 'finanzas',
    course: { code: 'PRUEBA-CAT-FIN', title: 'Finanzas personales básicas · prueba', description: 'Curso público de prueba, gratis, para probar la matrícula inmediata.' },
    listing: {
      summary: 'Haz un presupuesto mensual y empieza un fondo de emergencia.',
      description: 'Curso corto y gratis para ordenar tus gastos: cómo registrar lo que entra y sale, cómo armar un presupuesto realista y cómo ahorrar para imprevistos.',
      objectives: 'Registrar ingresos y gastos durante un mes.\nArmar un presupuesto con la regla 50/30/20.\nDefinir la meta de un fondo de emergencia.',
      targetAudience: 'Personas que quieren ordenar su dinero.',
      requirements: null,
      modality: 'virtual', language: 'es', level: 'beginner', selfPaced: true, durationHours: 3, capacity: 50,
      priceAmount: 0, currency: 'CRC', refundPolicy: null,
    },
    modules: [
      {
        title: 'Tu dinero hoy',
        topics: [
          {
            title: 'Registrar gastos',
            learningObjective: 'Saber en qué se va el dinero cada mes.',
            lessons: [leccion('Un mes de registro', `# Un mes de registro

Durante 30 días anota cada gasto con su fecha, monto y categoría (comida, transporte, servicios, ocio).

Al final del mes suma por categoría: ahí ves dónde puedes ajustar.`)],
          },
          {
            title: 'Presupuesto 50/30/20',
            learningObjective: 'Repartir el ingreso en necesidades, gustos y ahorro.',
            lessons: [leccion('La regla 50/30/20', `# La regla 50/30/20

- **50 %** para necesidades: vivienda, comida, transporte.
- **30 %** para gustos.
- **20 %** para ahorro o deudas.

Es un punto de partida: ajústalo a tu realidad.`)],
          },
        ],
      },
    ],
  },
  {
    key: 'excel',
    course: { code: 'PRUEBA-CAT-XLS', title: 'Hojas de cálculo para el trabajo · prueba', description: 'Curso público de prueba con precio en colones, fechas y cupo.' },
    listing: {
      summary: 'Fórmulas, tablas y gráficos para resolver tareas reales de oficina.',
      description: 'Curso con fechas y cupo limitado. Practicas con casos de oficina: planillas, inventarios y reportes. Al final armas un reporte con tabla dinámica y gráfico.',
      objectives: 'Usar fórmulas y referencias.\nOrdenar y filtrar datos.\nCrear tablas dinámicas y gráficos.',
      targetAudience: 'Personas que usan hojas de cálculo en su trabajo.',
      requirements: 'Saber abrir y guardar un archivo.',
      modality: 'virtual', language: 'es', level: 'intermediate', selfPaced: false, startInDays: 14, endInDays: 56,
      durationHours: 20, capacity: 25, priceAmount: 18000, currency: 'CRC', refundPolicy: REEMBOLSO,
    },
    modules: [
      {
        title: 'Fórmulas',
        topics: [
          {
            title: 'Referencias',
            learningObjective: 'Distinguir referencias relativas y absolutas.',
            lessons: [leccion('Relativas y absolutas', `# Relativas y absolutas

Al copiar \`=B2*C2\` hacia abajo, cambia a \`=B3*C3\`: es una referencia **relativa**.

Con \`$\` la fijas: \`=B2*$F$1\` siempre multiplica por la celda F1.`)],
          },
        ],
      },
      {
        title: 'Reportes',
        topics: [
          {
            title: 'Tablas dinámicas',
            learningObjective: 'Resumir datos con una tabla dinámica.',
            lessons: [leccion('Tu primera tabla dinámica', `# Tu primera tabla dinámica

1. Selecciona los datos con sus encabezados.
2. Inserta una tabla dinámica.
3. Arrastra «Categoría» a filas y «Monto» a valores.

En segundos tienes el total por categoría.`)],
          },
        ],
      },
    ],
  },
  {
    key: 'ingles',
    course: { code: 'PRUEBA-CAT-ING', title: 'Inglés para conversar · prueba', description: 'Curso público de prueba con precio en dólares.' },
    listing: {
      summary: 'Frases útiles para presentarte, pedir ayuda y conversar en inglés.',
      description: 'Curso a tu ritmo con situaciones reales: presentarte, pedir indicaciones, pedir comida y hablar de tu trabajo. Cada tema trae frases modelo y ejercicios para practicar en voz alta.',
      objectives: 'Presentarte y hablar de ti.\nPedir y dar indicaciones.\nMantener una conversación corta.',
      targetAudience: 'Personas con inglés básico que quieren ganar confianza al hablar.',
      requirements: 'Conocer el vocabulario más básico.',
      modality: 'virtual', language: 'en', level: 'beginner', selfPaced: true, durationHours: 12, capacity: null,
      priceAmount: 30, currency: 'USD', refundPolicy: REEMBOLSO,
    },
    modules: [
      {
        title: 'Conversaciones cotidianas',
        topics: [
          {
            title: 'Presentarte',
            learningObjective: 'Decir tu nombre, de dónde eres y a qué te dedicas.',
            lessons: [leccion('Introducing yourself', `# Introducing yourself

- *Hi, I'm Ana. Nice to meet you.*
- *I'm from Costa Rica.*
- *I work as a nurse.*

## Practice
Say these three sentences out loud with your own information.`)],
          },
          {
            title: 'Pedir indicaciones',
            learningObjective: 'Preguntar cómo llegar a un lugar.',
            lessons: [leccion('Asking for directions', `# Asking for directions

- *Excuse me, where is the bus station?*
- *Go straight and turn left at the corner.*
- *Is it far from here?*`)],
          },
        ],
      },
    ],
  },
];
