# Historial de ramas

Registro de qué ramas existen en GitHub, para qué sirve cada una y qué ramas se fusionaron y se borraron. Se actualiza cada vez que se limpia el repositorio.

## Ramas que existen hoy (5 de diciembre de 2026)

| Rama | Para qué sirve |
|---|---|
| `main` | Versión estable. Solo recibe PR desde `develop`. |
| `develop` | Integración. Todo PR de una rama `feature/...` o `fix/...` va aquí. |
| `despliegue-nube` | Lo que se publica (Vercel, Render y Supabase, ADR 0012). Recibe `main` con un merge. |
| `feature/redondeo-y-preferencias` | Trabajo de Erian Fallas del 3 de diciembre (27 commits: notas de curso, preferencias del catálogo, bloqueo de intentos de inicio de sesión, auditoría). **Nunca se unió ni tiene PR.** Se conserva hasta que Erian decida si la une o la descarta. |

## Protección de ramas (activa desde el 5 de diciembre de 2026)

Configurada en GitHub (Settings → Branches), también para la administración del repositorio:

| Rama | Reglas |
|---|---|
| `main` y `develop` | Solo cambian por PR (sin aprobación obligatoria, porque se trabaja en pareja). Para unir, tienen que pasar «Backend (lint y pruebas)», «Frontend (lint, pruebas y compilación)» y «Navegador (Playwright)». No se pueden borrar ni reescribir con `push --force`. |
| `despliegue-nube` | No se puede borrar ni reescribir con `push --force`. Sigue recibiendo `main` con un merge directo, sin PR. |

«Evals con modelo real» no es obligatoria: solo llama al modelo cuando cambia un prompt y depende del saldo del proveedor de IA. Si una prueba obligatoria se rompe por algo ajeno al cambio, hay que arreglarla en un PR. Quitar la protección es el último recurso y se anota aquí.

## Regla para no volver a acumular ramas

1. Cada cambio se hace en una rama `feature/...` o `fix/...` creada desde `develop`.
2. Cuando su PR se une a `develop`, la rama se borra en GitHub y en la PC.
3. Antes de borrar una rama se comprueba que su último commit ya está en `develop`, `main` o `despliegue-nube`, o que su PR quedó unido.
4. Cada limpieza se anota en este archivo, con el último commit de cada rama para poder restaurarla.

## Ramas borradas después de unir su PR

| Rama borrada | Cómo entraron sus cambios | Último commit |
|---|---|---|
| `fix/calendario-dias-llenos` | PR #78 unido a develop (2026-12-05): calendario y ventanas emergentes, tutor con menos bloqueos falsos, entregas por estudiante | `bb947a06ee3e86cd6a793c43859a26e51d37775a` |
| `docs/historial-calendario` | PR #80 unido a develop (2026-12-05): solo esta anotación. Se borra al unirse; su último commit es el que une el PR #80 y queda en `develop`. | (ver PR #80) |

## Limpieza del 5 de diciembre de 2026

Se borraron **55 ramas** de GitHub: quedaron 5 de 60. Ninguna tenía trabajo sin unir. Todos sus cambios ya estaban en `develop`, `main` o `despliegue-nube`; los casos que entraron por otro PR se explican en la tabla.

Para restaurar una rama borrada:

```
git push origin <último commit>:refs/heads/<rama>
```

| Rama borrada | Cómo entraron sus cambios | Último commit |
|---|---|---|
| `docs/entregables-fwd` | PR #9 unido a develop (2026-11-20) | `99417b3b376a77819944db6f63a09ba65475a96f` |
| `docs/nombre-rossman` | PR #75 unido a develop (2026-12-04) | `718f768c85bb4341b64629b9dcffd99241f3c7df` |
| `feat-n8n` | Sin PR; su último commit ya está en develop. | `fb2c842ecee08b52f753d3cb8f98d8c98a7bdc63` |
| `feature-CRM` | PR #13 unido a main (2026-11-24) | `48a36cadb2d50c659f1fac1516f961bc30b5b261` |
| `feature/agentes-ia` | PR #3 unido a develop (2026-11-20) | `2982f4fb71bda00200f6b1509087fbafd19a7fcf` |
| `feature/apis-externas-n8n` | PR #4 unido a develop (2026-11-20) | `6d3f524c4679172287beb39c47551c9427fbb57b` |
| `feature/asistentes-pestana-color` | PR #28 unido a develop (2026-11-27) | `2faa196cfd192b279b563a64df7e94f86bbfd247` |
| `feature/capas-ia` | PR #16 unido a develop (2026-11-24); el commit posterior solo alineaba el historial. | `f11786759d24f4c7dd83633281eb8ac5c50c43ab` |
| `feature/catalogo-roles` | PR #6 unido a develop (2026-11-20) | `33e814e0ec08504ffb59746f9def75ac92a41783` |
| `feature/configuracion-mentor-ia` | PR #24 unido a develop (2026-11-27) | `aea2456067f712b67eac524e23e9dbe8c769eaa5` |
| `feature/cuentas-de-prueba` | PR #21 unido a develop (2026-11-27) | `e7a4f2414f2080a85b864e226896e0e01ce4e367` |
| `feature/despliegue` | PR #5 unido a develop (2026-11-20) | `2c6eaa9ed71ef451187497763c4298e8699d4fa1` |
| `feature/gobernanza-datos` | PR #2 unido a develop (2026-11-20) | `766f57876fb574e0e19bca2e1f429de2989e7ad8` |
| `feature/gsap-microinteracciones` | PR #11 unido a develop (2026-11-23) | `b8f2268fd65ff489b6e58d2427b0984942d64e01` |
| `feature/identidad-visual` | PR #8 unido a develop (2026-11-20) | `b7a465ea39f0b9722cc8054283ac407ded66af3e` |
| `feature/logo-oficial` | PR #10 unido a develop (2026-11-23) | `2e8ab9d3cc852095e516073e5c357a882da5e081` |
| `feature/mapa-mascota-parejas` | PR #19 unido a develop (2026-11-27) | `3669922e8090b676b2e5e35156f8717c7b72a4cf` |
| `feature/parte-a-pausa-paseante` | PR #26 unido a develop (2026-11-27) | `8fa7d2d0fc786e55c435b2d504e285cc56ab3ed8` |
| `feature/parte-b-dedicacion` | PR #37 unido a develop (2026-12-02) | `18d1356ac3df76dea393ecabcc0c8072f33e159a` |
| `feature/parte-c-retro-foros` | PR #38 unido a develop (2026-12-02) | `3ec8f80f474fec81bd7a6056ad8bc82c65002582` |
| `feature/parte-d-busqueda-calendario-v2` | PR #33 unido a develop (2026-12-02) | `1e29494d293a1fe416a99529ccd32f16c8ab3aaf` |
| `feature/parte-e-sedes` | PR #39 unido a develop (2026-12-02) | `29aa605224733df884191eb750b387f9fd5b5a70` |
| `feature/parte-f-avisos-correo` | PR #34 unido a develop (2026-12-02) | `962d8f36542830f2af933f74456bc089a2b19b5f` |
| `feature/parte-g-biblioteca` | PR #44 unido a develop (2026-12-02) | `6c052d93bfbb0414099fb09b994b2305ae5b6b2c` |
| `feature/parte-h-salidas` | PR #40 unido a develop (2026-12-02) | `eb4043f9e3ec5eeed6e0fa4790d4bac2bf83df1f` |
| `feature/parte-i-asistencia` | PR #35 unido a develop (2026-12-02) | `d8f9508afdcadb31f06084b20d08d49759abe24b` |
| `feature/parte-j-adr` | PR #46 unido a develop (2026-12-02) | `02f703627214c57b392eaa3c0ebc87fc547f6fc4` |
| `feature/parte-j1-cuentas` | PR #47 unido a develop (2026-12-02) | `3fc006add567967e8de08735859eff5467dfc659` |
| `feature/parte-j2-catalogo` | PR #50 unido a develop (2026-12-03) | `66f81c790895a6df9a44813e7b6d53b4de68f4a5` |
| `feature/parte-j2b-aprendiz` | PR #52 unido a develop (2026-12-03) | `d30661ef730bbee716c1b56db4bbcc119e0ff81e` |
| `feature/parte-j3-pagos` | PR #56 unido a develop (2026-12-03) | `1c806859f3fbd31a887f42ae66b9dfa670256731` |
| `feature/parte-j4-busqueda` | PR #58 unido a develop (2026-12-03) | `423155aa2e1fff2efbfee953495708f255bcd2ed` |
| `feature/parte-j5a-diagnostico` | PR #61 unido a develop (2026-12-03) | `7553c71744078ccfcd6fbc0d155c7a22aac8a491` |
| `feature/parte-j5b-adaptaciones` | PR #63 unido a develop (2026-12-03) | `5d726dd1241f4ed039c9385d0f1c658d3b1b9077` |
| `feature/pausa-estilo-plano` | PR #73 unido a develop (2026-12-04) | `8c5e1a9502ccbac25e44df664901d22b87aabe07` |
| `feature/pausa-paso-perezoso` | PR #67 unido a develop (2026-12-03) | `42c9b1f6767521c6720ee1a23e3e83ee9fa1cefb` |
| `feature/seguridad-jwt-bcrypt` | PR #1 unido a develop (2026-11-20) | `697b1c986ad536252dccfa571d108ce38d0ca5e4` |
| `feature/verificar-ia` | PR #27 unido a develop (2026-11-27) | `697f1888b736a3bf209dc7dc3bc4689d1b013860` |
| `fix/auditoria-produccion` | PR #14 unido a develop (2026-11-24) y a main con el #15; los commits posteriores eran ajustes de historial. | `b9c01d294a2d85db194a0c6e357581cfaf47049f` |
| `fix/catalogo-y-asistentes-misma-pestana` | PR #77 unido a develop (2026-12-05) | `af3266f920520f6a7f8e74b26097d546517dbfa9` |
| `fix/deepseek-sin-pensamiento` | PR #60 unido a develop (2026-12-03) | `a2b70581e217c2e5a7d2260bb89a7c778011a8d4` |
| `fix/latidos-reloj` | PR #49 unido a develop (2026-12-02) | `73fefeb6bc775536bd7c1922243bfb0ad81ff170` |
| `fix/moderacion-sala-catalogo` | PR #54 unido a develop (2026-12-03) | `aa939a2da4369cd59b4f32b292c7a4a32f4618c0` |
| `fix/pausa-tierra-forma` | PR #69 unido a develop (2026-12-04) | `d24869d91cf993aee8f9f9ac3ab39abe5c351d24` |
| `fix/prueba-catalogo-aviso` | PR #72 unido a develop (2026-12-04) | `73f0208e8c2d4ab9d8b342150caa6e788295e097` |
| `fix/prueba-recorrido-estable` | PR #32 unido a develop (2026-12-02) | `54dabbc36725aa7e31c91934ed48e5bc84af2fa4` |
| `fix/prueba-sala-aprendiz` | PR #71 unido a develop (2026-12-04) | `00cd9276478d568f7eada6da1d92ad5e2f8d731c` |
| `fix/recorrido-cada-entrada` | El PR #23 se cerró sin unir; el mismo arreglo entró con el PR #30 (fix/recorrido-demo-cada-entrada). | `0deb66f62893351463acb47a44ca7c083a81d715` |
| `fix/recorrido-demo-cada-entrada` | PR #30 unido a develop (2026-12-02) | `6b1aab9666f49d64386adc28753fd2dc68d29b65` |
| `fix/tinyint-postgres` | PR #42 unido a develop (2026-12-02) | `aa56253d1972ee5954bc16683f0df980bf6481db` |
| `fix/tutor-evals-deepseek` | PR #65 unido a develop (2026-12-03) | `a2bde496890b0f33e20527e38b32b11ca834469b` |
| `respaldo/2026-12-02-despliegue-nube` | Copia de seguridad del 2 de diciembre; su commit ya está en despliegue-nube. | `5e5944eeb67745747a9f3fc56fee0bbb0691c4a6` |
| `respaldo/2026-12-02-develop` | Copia de seguridad del 2 de diciembre; su commit ya está en develop. | `5e96fe505aff719cc2c5c0efb7ddbd5b7cfdd5da` |
| `respaldo/2026-12-02-main` | Copia de seguridad del 2 de diciembre; su commit ya está en main. | `521949e2f48aadc9b3313104a692aed557dc85a7` |
| `sync/main-en-develop` | PR #18 unido a develop (2026-11-24) | `27a6bec367e972c653ca0d73452ac8d337c9fea1` |
