import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Cargando } from '../Componentes/Estados.jsx';
import RutaProtegida from './RutaProtegida.jsx';
import DisenoCatalogo from './DisenoCatalogo.jsx';
import Login from '../Pages/Login.jsx';
const Layout = lazy(() => import('../Componentes/Layout.jsx'));
const Inicio = lazy(() => import('../Pages/Inicio.jsx'));
const CrmPanel = lazy(() => import('../Pages/CrmPanel.jsx'));
const CrmCandidatos = lazy(() => import('../Pages/CrmCandidatos.jsx'));
const CrmSolicitud = lazy(() => import('../Pages/CrmSolicitud.jsx'));
const CrmAtencion = lazy(() => import('../Pages/CrmAtencion.jsx'));
const CrmConvocatorias = lazy(() => import('../Pages/CrmConvocatorias.jsx'));
const Activar = lazy(() => import('../Pages/Activar.jsx'));
const RecuperarClave = lazy(() => import('../Pages/RecuperarClave.jsx'));
const Terminos = lazy(() => import('../Pages/Terminos.jsx'));
const Privacidad = lazy(() => import('../Pages/Privacidad.jsx'));
const CuentaEliminada = lazy(() => import('../Pages/CuentaEliminada.jsx'));
const Gobernanza = lazy(() => import('../Pages/Gobernanza.jsx'));
const Asistentes = lazy(() => import('../Pages/Asistentes.jsx'));
const Asistente = lazy(() => import('../Pages/Asistente.jsx'));
const RestablecerClave = lazy(() => import('../Pages/RestablecerClave.jsx'));
const Registro = lazy(() => import('../Pages/Registro.jsx'));
const ConfirmarCuenta = lazy(() => import('../Pages/ConfirmarCuenta.jsx'));
const AutorizarResponsable = lazy(() => import('../Pages/AutorizarResponsable.jsx'));
const Catalogo = lazy(() => import('../Pages/Catalogo.jsx'));
const CatalogoCurso = lazy(() => import('../Pages/CatalogoCurso.jsx'));
const AprendizCurso = lazy(() => import('../Pages/AprendizCurso.jsx'));
const CursoCatalogo = lazy(() => import('../Pages/CursoCatalogo.jsx'));
const AdminCatalogo = lazy(() => import('../Pages/AdminCatalogo.jsx'));
const PlataformaCatalogo = lazy(() => import('../Pages/PlataformaCatalogo.jsx'));
// Fase 4a: operación y paneles.
const PlataformaSalud = lazy(() => import('../Pages/PlataformaSalud.jsx'));
const PlataformaBanderas = lazy(() => import('../Pages/PlataformaBanderas.jsx'));
const PlataformaCuentas = lazy(() => import('../Pages/PlataformaCuentas.jsx'));
const Soporte = lazy(() => import('../Pages/Soporte.jsx'));
const Hallazgos = lazy(() => import('../Pages/Hallazgos.jsx'));
const AdminOrganizacion = lazy(() => import('../Pages/AdminOrganizacion.jsx'));
const AdminImportar = lazy(() => import('../Pages/AdminImportar.jsx'));
const AnaliticaInstitucional = lazy(() => import('../Pages/AnaliticaInstitucional.jsx'));
const Informes = lazy(() => import('../Pages/Informes.jsx'));
const MiEspacio = lazy(() => import('../Pages/MiEspacio.jsx'));
const AprendizAprendizaje = lazy(() => import('../Pages/AprendizAprendizaje.jsx'));
const AprendizDiagnostico = lazy(() => import('../Pages/AprendizDiagnostico.jsx'));
const AprendizRuta = lazy(() => import('../Pages/AprendizRuta.jsx'));
const AprendizProyecto = lazy(() => import('../Pages/AprendizProyecto.jsx'));
const Reuniones = lazy(() => import('../Pages/Reuniones.jsx'));
const SalaClase = lazy(() => import('../Pages/SalaClase.jsx'));
const Tarjetas = lazy(() => import('../Pages/Tarjetas.jsx'));
const BaseConocimiento = lazy(() => import('../Pages/BaseConocimiento.jsx'));
const PasarelaPruebas = lazy(() => import('../Pages/PasarelaPruebas.jsx'));
// Entrada a una clase en vivo por enlace de invitado (sin cuenta).
const InvitadoClase = lazy(() => import('../Pages/InvitadoClase.jsx'));
const AprendizPagos = lazy(() => import('../Pages/AprendizPagos.jsx'));
const ReciboPago = lazy(() => import('../Pages/ReciboPago.jsx'));
const AdminVentas = lazy(() => import('../Pages/AdminVentas.jsx'));
const DiagnosticoCurso = lazy(() => import('../Pages/DiagnosticoCurso.jsx'));
const CursoDiagnostico = lazy(() => import('../Pages/CursoDiagnostico.jsx'));
const AprendizInicio = lazy(() => import('../Pages/AprendizInicio.jsx'));
const ConfirmarCorreo = lazy(() => import('../Pages/ConfirmarCorreo.jsx'));
const BajaAvisos = lazy(() => import('../Pages/BajaAvisos.jsx'));
const Notificaciones = lazy(() => import('../Pages/Notificaciones.jsx'));
const PanelPrincipal = lazy(() => import('../Pages/PanelPrincipal.jsx'));
const PlataformaInstituciones = lazy(() => import('../Pages/PlataformaInstituciones.jsx'));
const PlataformaCrm = lazy(() => import('../Pages/PlataformaCrm.jsx'));
const AdminUsuarios = lazy(() => import('../Pages/AdminUsuarios.jsx'));
const AdminAuditoria = lazy(() => import('../Pages/AdminAuditoria.jsx'));
const CursosGestion = lazy(() => import('../Pages/CursosGestion.jsx'));
const CursoContenidos = lazy(() => import('../Pages/CursoContenidos.jsx'));
const CursoEvaluaciones = lazy(() => import('../Pages/CursoEvaluaciones.jsx'));
const CursoMatriculas = lazy(() => import('../Pages/CursoMatriculas.jsx'));
const CursoAnalitica = lazy(() => import('../Pages/CursoAnalitica.jsx'));
const EstudianteCursos = lazy(() => import('../Pages/EstudianteCursos.jsx'));
const EstudianteCurso = lazy(() => import('../Pages/EstudianteCurso.jsx'));
const Leccion = lazy(() => import('../Pages/Leccion.jsx'));
const EstudianteInicio = lazy(() => import('../Pages/EstudianteInicio.jsx'));
const EstudianteTarea = lazy(() => import('../Pages/EstudianteTarea.jsx'));
const CursoClases = lazy(() => import('../Pages/CursoClases.jsx'));
const CursoTareas = lazy(() => import('../Pages/CursoTareas.jsx'));
const CursoPlanificacion = lazy(() => import('../Pages/CursoPlanificacion.jsx'));
const PlanClase = lazy(() => import('../Pages/PlanClase.jsx'));
const CursoAnuncios = lazy(() => import('../Pages/CursoAnuncios.jsx'));
const EstudianteEvaluacion = lazy(() => import('../Pages/EstudianteEvaluacion.jsx'));
const EstudianteResultado = lazy(() => import('../Pages/EstudianteResultado.jsx'));
const EstudianteProgreso = lazy(() => import('../Pages/EstudianteProgreso.jsx'));
const EstudiantePlan = lazy(() => import('../Pages/EstudiantePlan.jsx'));
const TutorCurso = lazy(() => import('../Pages/TutorCurso.jsx'));
const CitaTutor = lazy(() => import('../Pages/CitaTutor.jsx'));
const CursoFuentes = lazy(() => import('../Pages/CursoFuentes.jsx'));
const AdminDrive = lazy(() => import('../Pages/AdminDrive.jsx'));
const AdminConsumo = lazy(() => import('../Pages/AdminConsumo.jsx'));
const NoEncontrada = lazy(() => import('../Pages/NoEncontrada.jsx'));
const Calendario = lazy(() => import('../Pages/Calendario.jsx'));
const Pendientes = lazy(() => import('../Pages/Pendientes.jsx'));
const Configuracion = lazy(() => import('../Pages/Configuracion.jsx'));
const CursoQuizzes = lazy(() => import('../Pages/CursoQuizzes.jsx'));
const CursoCalificaciones = lazy(() => import('../Pages/CursoCalificaciones.jsx'));
const CursoAsistencia = lazy(() => import('../Pages/CursoAsistencia.jsx'));
const CursoDedicacion = lazy(() => import('../Pages/CursoDedicacion.jsx'));
const CursoRetroalimentacion = lazy(() => import('../Pages/CursoRetroalimentacion.jsx'));
const Foros = lazy(() => import('../Pages/Foros.jsx'));
const ForoTema = lazy(() => import('../Pages/ForoTema.jsx'));
const Biblioteca = lazy(() => import('../Pages/Biblioteca.jsx'));
const LectorLibro = lazy(() => import('../Pages/LectorLibro.jsx'));
const LibrosDescargados = lazy(() => import('../Pages/LibrosDescargados.jsx'));
const Sedes = lazy(() => import('../Pages/Sedes.jsx'));
const AlertasSeguridad = lazy(() => import('../Pages/AlertasSeguridad.jsx'));
const MiActividad = lazy(() => import('../Pages/MiActividad.jsx'));
const DedicacionInstitucion = lazy(() => import('../Pages/DedicacionInstitucion.jsx'));
const JugarQuiz = lazy(() => import('../Pages/JugarQuiz.jsx'));
const PracticaDiaria = lazy(() => import('../Pages/PracticaDiaria.jsx'));
const ParejasModulo = lazy(() => import('../Pages/ParejasModulo.jsx'));

// Las páginas se cargan bajo demanda: el acceso queda disponible sin esperar el resto de la aplicación.

// Páginas de gestión de un curso, compartidas por docentes y administración.
function rutasDeGestion(base) {
  return (
    <>
      <Route path={`${base}/cursos`} element={<CursosGestion />} />
      <Route path={`${base}/cursos/:id/contenidos`} element={<CursoContenidos />} />
      <Route path={`${base}/cursos/:id/clases`} element={<CursoClases />} />
      <Route path={`${base}/cursos/:id/tareas`} element={<CursoTareas />} />
      <Route path={`${base}/cursos/:id/evaluaciones`} element={<CursoEvaluaciones />} />
      <Route path={`${base}/cursos/:id/planificacion`} element={<CursoPlanificacion />} />
      <Route path={`${base}/planes/:id`} element={<PlanClase />} />
      <Route path={`${base}/cursos/:id/anuncios`} element={<CursoAnuncios />} />
      <Route path={`${base}/cursos/:id/fuentes`} element={<CursoFuentes />} />
      <Route path={`${base}/lecciones/:id`} element={<Leccion />} />
      <Route path={`${base}/cursos/:id/matriculas`} element={<CursoMatriculas />} />
      <Route path={`${base}/cursos/:id/analitica`} element={<CursoAnalitica />} />
      <Route path={`${base}/cursos/:id/quizzes`} element={<CursoQuizzes />} />
      <Route path={`${base}/cursos/:id/calificaciones`} element={<CursoCalificaciones />} />
      <Route path={`${base}/cursos/:id/asistencia`} element={<CursoAsistencia />} />
      <Route path={`${base}/cursos/:id/dedicacion`} element={<CursoDedicacion />} />
      <Route path={`${base}/cursos/:id/retroalimentacion`} element={<CursoRetroalimentacion />} />
      <Route path={`${base}/cursos/:id/catalogo`} element={<CursoCatalogo />} />
      <Route path={`${base}/cursos/:id/diagnostico`} element={<CursoDiagnostico />} />
    </>
  );
}

// Define las páginas disponibles y quién puede verlas.
export default function Rutas() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/activar" element={<Suspense fallback={<Cargando />}><Activar /></Suspense>} />
      <Route path="/recuperar" element={<Suspense fallback={<Cargando />}><RecuperarClave /></Suspense>} />
      <Route path="/restablecer" element={<Suspense fallback={<Cargando />}><RestablecerClave /></Suspense>} />
      {/* Parte J1: cuentas personales para el catálogo público. */}
      <Route path="/registro" element={<Suspense fallback={<Cargando />}><Registro /></Suspense>} />
      <Route path="/confirmar-cuenta" element={<Suspense fallback={<Cargando />}><ConfirmarCuenta /></Suspense>} />
      <Route path="/autorizar-responsable" element={<Suspense fallback={<Cargando />}><AutorizarResponsable /></Suspense>} />
      {/* Parte J2: catálogo público, visible sin iniciar sesión; con sesión se abre dentro de la app, en la misma pestaña. */}
      <Route element={<DisenoCatalogo />}>
        <Route path="/catalogo" element={<Catalogo />} />
        <Route path="/catalogo/:id" element={<CatalogoCurso />} />
      </Route>
      {/* Parte J3: página de la pasarela de pruebas, aparte de la app (también para la persona responsable, sin cuenta). */}
      <Route path="/invitado/:token" element={<Suspense fallback={<Cargando />}><InvitadoClase /></Suspense>} />
      <Route path="/pasarela-de-pruebas/:referencia" element={<Suspense fallback={<Cargando />}><PasarelaPruebas /></Suspense>} />
      <Route path="/confirmar-correo" element={<Suspense fallback={<Cargando />}><ConfirmarCorreo /></Suspense>} />
      <Route path="/baja-avisos" element={<Suspense fallback={<Cargando />}><BajaAvisos /></Suspense>} />
      {/* Documentos legales: públicos, se leen sin iniciar sesión. */}
      <Route path="/terminos" element={<Suspense fallback={<Cargando />}><Terminos /></Suspense>} />
      <Route path="/privacidad" element={<Suspense fallback={<Cargando />}><Privacidad /></Suspense>} />
      <Route path="/cuenta-eliminada" element={<Suspense fallback={<Cargando />}><CuentaEliminada /></Suspense>} />
      {/* Parte G: los libros guardados en este dispositivo se leen sin conexión ni sesión. */}
      <Route path="/sin-conexion/libros" element={<main className="pagina-sin-conexion"><Suspense fallback={<Cargando />}><LibrosDescargados sinConexion /></Suspense></main>} />
      <Route path="/sin-conexion/libros/:id/leer" element={<main className="pagina-sin-conexion"><Suspense fallback={<Cargando />}><LectorLibro sinConexion /></Suspense></main>} />

      <Route element={<RutaProtegida />}>
        <Route element={<Suspense fallback={<Cargando />}><Layout /></Suspense>}>
          <Route path="/" element={<Inicio />} />
          <Route path="/configuracion" element={<Configuracion />} />
          <Route path="/notificaciones" element={<Notificaciones />} />
          <Route path="/soporte" element={<Soporte />} />
          <Route path="/soporte/:id" element={<Soporte />} />
          <Route element={<RutaProtegida roles={['institution_admin', 'auditor', 'platform_admin']} />}>
            <Route path="/informes" element={<Informes />} />
          </Route>
          <Route element={<RutaProtegida roles={['student', 'learner']} />}>
            <Route path="/mi-espacio" element={<MiEspacio />} />
            <Route path="/tarjetas" element={<Tarjetas />} />
            <Route path="/mi-conocimiento" element={<BaseConocimiento />} />
          </Route>
          <Route path="/panel" element={<PanelPrincipal />} />
          <Route element={<RutaProtegida roles={['institution_admin', 'auditor']} />}>
            <Route path="/admisiones" element={<CrmPanel />} />
          </Route>
          <Route element={<RutaProtegida roles={['institution_admin', 'teacher']} />}>
            <Route path="/admisiones/candidatos" element={<CrmCandidatos />} />
            <Route path="/admisiones/solicitudes/:id" element={<CrmSolicitud />} />
            <Route path="/admisiones/atencion" element={<CrmAtencion />} />
          </Route>
          <Route element={<RutaProtegida roles={['institution_admin']} />}>
            <Route path="/admin/dedicacion" element={<DedicacionInstitucion />} />
            <Route path="/admin/alertas" element={<AlertasSeguridad />} />
            <Route path="/admisiones/convocatorias" element={<CrmConvocatorias />} />
          </Route>
          <Route element={<RutaProtegida roles={['institution_admin', 'teacher', 'student', 'auditor']} />}>
            <Route path="/asistentes" element={<Asistentes />} />
            <Route path="/asistentes/:clave" element={<Asistente />} />
            <Route path="/sedes" element={<Sedes />} />
          </Route>
          {/* La biblioteca también para el aprendiz público: la de las instituciones de sus cursos (Parte J2b). */}
          <Route element={<RutaProtegida roles={['institution_admin', 'teacher', 'student', 'auditor', 'learner']} />}>
            <Route path="/biblioteca" element={<Biblioteca />} />
            <Route path="/biblioteca/descargados" element={<LibrosDescargados />} />
            <Route path="/biblioteca/libros/:id/leer" element={<LectorLibro />} />
          </Route>

          {/* Fase 6: historial de reuniones con apuntes privados y sala de video propia (LiveKit, detrás de flag). */}
          <Route element={<RutaProtegida roles={['institution_admin', 'teacher', 'student', 'learner']} />}>
            <Route path="/reuniones" element={<Reuniones />} />
            <Route path="/clases/:id/sala" element={<SalaClase />} />
          </Route>

          {/* Vistas de trabajo diario para quien tiene clases. */}
          <Route element={<RutaProtegida roles={['institution_admin', 'teacher', 'student']} />}>
            <Route path="/calendario" element={<Calendario />} />
            <Route path="/pendientes" element={<Pendientes />} />
          </Route>

          {/* Foros separados: cada rol solo llega a su propia sala (el backend lo valida). */}
          <Route element={<RutaProtegida roles={['teacher', 'student', 'learner']} />}>
            <Route path="/foros" element={<Foros />} />
            <Route path="/foros/:sala" element={<Foros />} />
            <Route path="/foros/temas/:id" element={<ForoTema />} />
          </Route>

          <Route element={<RutaProtegida roles={['platform_admin']} />}>
            <Route path="/plataforma/instituciones" element={<PlataformaInstituciones />} />
            <Route path="/plataforma/crm-instituciones" element={<PlataformaCrm />} />
            <Route path="/plataforma/crm-instituciones/:id" element={<PlataformaCrm />} />
            <Route path="/plataforma/catalogo" element={<PlataformaCatalogo />} />
            <Route path="/plataforma/salud" element={<PlataformaSalud />} />
            <Route path="/plataforma/flags" element={<PlataformaBanderas />} />
            <Route path="/plataforma/cuentas" element={<PlataformaCuentas />} />
          </Route>

          <Route element={<RutaProtegida roles={['institution_admin', 'platform_admin']} />}>
            <Route path="/admin/auditoria" element={<AdminAuditoria />} />
            <Route path="/admin/gobernanza" element={<Gobernanza />} />
          </Route>

          {/* Auditoría: solo lectura. */}
          <Route element={<RutaProtegida roles={['auditor']} />}>
            <Route path="/auditoria/bitacora" element={<AdminAuditoria />} />
            <Route path="/auditoria/gobernanza" element={<Gobernanza />} />
            <Route path="/auditoria/dedicacion" element={<DedicacionInstitucion />} />
            <Route path="/auditoria/alertas" element={<AlertasSeguridad />} />
            <Route path="/auditoria/hallazgos" element={<Hallazgos />} />
            <Route path="/auditoria/analitica" element={<AnaliticaInstitucional />} />
          </Route>

          <Route element={<RutaProtegida roles={['institution_admin']} />}>
            <Route path="/admin/usuarios" element={<AdminUsuarios />} />
            <Route path="/admin/usuarios/importar" element={<AdminImportar />} />
            <Route path="/admin/organizacion" element={<AdminOrganizacion />} />
            <Route path="/admin/analitica" element={<AnaliticaInstitucional />} />
            <Route path="/admin/hallazgos" element={<Hallazgos />} />
            <Route path="/admin/drive" element={<AdminDrive />} />
            <Route path="/admin/consumo" element={<AdminConsumo />} />
            <Route path="/admin/catalogo" element={<AdminCatalogo />} />
            <Route path="/admin/ventas" element={<AdminVentas />} />
            {rutasDeGestion('/admin')}
          </Route>

          <Route element={<RutaProtegida roles={['teacher']} />}>
            {rutasDeGestion('/docente')}
            <Route path="/docente/tutor/:courseId" element={<TutorCurso />} />
            <Route path="/docente/citas/:messageId/:posicion" element={<CitaTutor />} />
          </Route>

          <Route element={<RutaProtegida roles={['learner']} />}>
            <Route path="/aprendiz/inicio" element={<AprendizInicio />} />
            <Route path="/aprendiz/aprendizaje" element={<AprendizAprendizaje />} />
            <Route path="/aprendiz/diagnosticos/:id" element={<AprendizDiagnostico />} />
            <Route path="/aprendiz/rutas/:id" element={<AprendizRuta />} />
            <Route path="/aprendiz/proyectos/:id" element={<AprendizProyecto />} />
            <Route path="/aprendiz/cursos/:id" element={<AprendizCurso />} />
            <Route path="/aprendiz/cursos/:id/diagnostico" element={<DiagnosticoCurso />} />
            <Route path="/aprendiz/pagos" element={<AprendizPagos />} />
            <Route path="/aprendiz/pagos/:id/recibo" element={<ReciboPago />} />
            <Route path="/aprendiz/lecciones/:id" element={<Leccion />} />
            {/* Parte J2b: las mismas herramientas del alumnado, dentro de su curso público. */}
            <Route path="/aprendiz/tareas/:id" element={<EstudianteTarea />} />
            <Route path="/aprendiz/evaluaciones/:id" element={<EstudianteEvaluacion />} />
            <Route path="/aprendiz/resultados/:attemptId" element={<EstudianteResultado />} />
            <Route path="/aprendiz/tutor/:courseId" element={<TutorCurso />} />
            <Route path="/aprendiz/citas/:messageId/:posicion" element={<CitaTutor />} />
          </Route>

          <Route element={<RutaProtegida roles={['student']} />}>
            <Route path="/estudiante/inicio" element={<EstudianteInicio />} />
            <Route path="/estudiante/cursos" element={<EstudianteCursos />} />
            <Route path="/estudiante/cursos/:id" element={<EstudianteCurso />} />
            <Route path="/estudiante/cursos/:id/diagnostico" element={<DiagnosticoCurso />} />
            <Route path="/estudiante/cursos/:id/quizzes/:quizId" element={<JugarQuiz />} />
            <Route path="/estudiante/cursos/:id/racha" element={<PracticaDiaria />} />
            <Route path="/estudiante/cursos/:id/parejas/:moduleId" element={<ParejasModulo />} />
            <Route path="/estudiante/lecciones/:id" element={<Leccion />} />
            <Route path="/estudiante/tareas/:id" element={<EstudianteTarea />} />
            <Route path="/estudiante/evaluaciones/:id" element={<EstudianteEvaluacion />} />
            <Route path="/estudiante/resultados/:attemptId" element={<EstudianteResultado />} />
            <Route path="/estudiante/tutor/:courseId" element={<TutorCurso />} />
            <Route path="/estudiante/citas/:messageId/:posicion" element={<CitaTutor />} />
            <Route path="/estudiante/progreso" element={<EstudianteProgreso />} />
            <Route path="/estudiante/actividad" element={<MiActividad />} />
            <Route path="/estudiante/plan" element={<EstudiantePlan />} />
          </Route>

          {/* Cualquier otra dirección muestra la página de «no encontrada» dentro del diseño. */}
          <Route path="*" element={<NoEncontrada />} />
        </Route>
      </Route>
    </Routes>
  );
}
