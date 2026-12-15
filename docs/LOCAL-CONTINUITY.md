# Contingencia local de ProfeFlow actual

## Estado

Primera fase implementada y verificada en rama `fix/persistence-audit-20261215`. Sin despliegue en producción ni modificaciones de Supabase. No se inicia ProfeFlow2.0.

Se conserva la misma aplicación: seis áreas y veinte vistas obtenidas de `PF_AREAS`, los mismos módulos, formularios, validadores, fórmulas, importadores y exportadores. La diferencia de la copia de contingencia es la fachada de persistencia: utiliza el IndexedDB existente con una clave separada por proyecto y cuenta. No reemplaza el aula local anterior ni elimina los pendientes de nube.

## Uso en la dirección habitual, después de autorizar la publicación

1. Mantener la pestaña actual hasta proteger las capturas. Los borradores de Revisión, capturas locales de exámenes y operaciones ya encoladas se conservan; no se debe borrar el almacenamiento del navegador.
2. Abrir **Descargar respaldo** o **Administración → Respaldos**. Si hay un error, el respaldo aparece en un diálogo independiente, sin descartar el formulario abierto ni exigir que se guarde en la nube.
3. Descargar **Respaldo recuperable**. También se pueden descargar por separado el último estado confirmado recibido de Supabase, el estado local, las capturas y las operaciones pendientes.
4. En **Trabajar en una copia local**, confirmar y pulsar **Preparar y abrir modo local**. La consulta inicial es de solo lectura. Si no hay red se puede desmarcar la consulta y utilizar el último estado confirmado disponible, conservando la operación pendiente; si hay un conflicto real no se elige silenciosamente una versión.
5. El indicador cambia a **Local · copia de contingencia**. Guardar todo, importaciones y los demás módulos utilizan almacenamiento local persistente. El guardado se confirma cuando termina su transacción local.
6. Consultar y exportar el Concentrado como siempre. Descargar también un respaldo completo al terminar el día. La copia permanece al recargar o cerrar el navegador, usando la misma dirección y perfil.

La creación verifica mediante una lectura posterior que todos los datos copiados coinciden con el documento preparado, salvo la revisión y fecha propias del almacenamiento local. Los registros pendientes se incorporan únicamente cuando la revisión es compatible o se comprueba que esa misma operación ya estaba en el estado confirmado. Las versiones en conflicto se conservan para comparar.

## Si se utiliza otra dirección local

Los navegadores separan IndexedDB y localStorage por dirección. Una aplicación en localhost no puede leer automáticamente los borradores de GitHub Pages.

- Antes de cambiar de dirección, exportar los pendientes desde la pestaña de origen. La aplicación de contingencia acepta tanto el paquete nuevo como el archivo antiguo **Exportar respaldo de cambios pendientes**.
- No cerrar ni borrar la pestaña de origen. Los borradores que aún no forman parte de una operación guardada deben protegerse desde su propio origen.
- Importar ese archivo en **Recuperar archivo de emergencia** antes de preparar la copia. Se exige confirmar que se recuperaron los pendientes o que no existen.
- El servidor auxiliar local solo entrega los mismos archivos estáticos. Antes de activar la copia permite consultar Supabase, pero impide subir documentos o fotografías. Tras activarla se suspenden el sondeo y el autorrefresco de sesión.

Para conservar directamente todos los borradores existentes, se recomienda habilitar la contingencia en la dirección habitual mediante una publicación autorizada.

## Funcionalidades y dependencias

| Área existente | Paridad local | Regresiones / integración |
|---|---|---|
| Inicio, materias, grupos, alumnos y configuración | Mismos controladores, padrón y validaciones | phase1, regression-ui/roster, identities, official-roster |
| Actividades, tareas, cotejos y plantillas | Mismos formularios, criterios y versiones | rubric-paste, teacher-signature-import, review-direct-modes |
| Revisión individual y masiva, firma, ausencia y correos | Misma evaluación y un único guardado de lote local | review-batch/rules, signature-batch, missing-review, email-* |
| Equipos, proyectos y excepciones individuales | Misma estructura y trazabilidad | team-reviews, exam-projects |
| Exámenes, secciones, rúbricas, NP, A/B, filtros, extras y claves | Misma captura y cálculo; claves siguen siendo privadas | exam-* y dynamic-exam-sections |
| Asistencia, grupos divididos y justificantes | Mismo padrón, marcas e historial | regression-attendance/justifications/exam-turns, exam-members |
| Calendario, horarios y cursos | Mismos módulos y configuración | institutional/month-calendar, calendar-editor, independent-courses |
| Concentrados y perfiles | Mismas ponderaciones, redondeos y proyecciones | weighted-concentrate, consolidated-minimum, semester-closeout |
| Importaciones CSV, JSON, DOCX y XLSX, historial | Mismos importadores y confirmaciones | historical-*, intelligent-imports, regression-moodle |
| Exportaciones, respaldo y restauración | Mismos exportadores; paquete de emergencia adicional | academic/intelligent-export, phase3, browser-local-continuity |

El inventario de llamadas reales se extrajo con un parser AST de los archivos de la aplicación: 161 operaciones de escritura/configuración en24 archivos. Las mutaciones académicas de19 archivos pasan por `mutate()` y `AulaStorage.write()`. Las llamadas externas de escritura están concentradas en `cloud.js`: RPC, fotografías y acciones explícitas de autenticación. El detalle está en `docs/persistence-audit/write-inventory.csv` (archivo de auditoría local, sin datos de alumnos).

La autenticación y la obtención inicial del aula o de fotografías todavía no copiadas requieren conexión. Las fotografías disponibles se guardan con sus identificadores y bytes originales en el almacén local. Si alguna no se puede obtener se informa; continuar sin ella requiere una decisión explícita y conserva su referencia. Moodle y Apps Script mantienen sus dependencias externas habituales para obtener archivos nuevos; importar/exportar los archivos existentes continúa siendo local.

## Verificaciones

- Suite completa: 95 suites aprobadas, 0 fallidas; prueba adicional de paridad de las20 vistas/6 áreas y controladores de revisión, exámenes, secciones y extras aprobada.
- Navegador real y PostgreSQL aislado: documento sintético de15.8 MB; error de guardado de30 alumnos; formulario abierto conservado; incorporación segura del pendiente; copia separada por cuenta; fotografía local; guardado/importación de30 alumnos; concentrado; JSON/XLSX/CSV; cierre completo y reapertura del navegador; cero solicitudes de nube en modo local y documento PostgreSQL original sin cambios.
- Aplicación de consulta: bloquea escrituras académicas y fotografías antes de activar la copia; importa el formato anterior de pendientes; conserva notas tras recargar; no crea un aula vacía si falta la copia; impide abrir la copia de otra cuenta.
- NP, pendientes, ceros, puntos extra, penalizaciones, criterios, fórmulas y configuraciones no se modificaron.

## Límites y reversión

No se ha implementado todavía la sincronización posterior: la copia local no reemplaza automáticamente el documento remoto. La comparación, los conflictos y los recibos históricos corresponden a las siguientes fases de la auditoría.

Una transmisión realmente en curso debe terminar o fallar antes de cambiar el backend; un guardado sin confirmar no exige éxito remoto para activar la copia. Los respaldos permanecen disponibles durante ese intento.

Antes de revertir el código, exportar la copia local y los pendientes. No eliminar la clave de contingencia ni el almacén por cuenta. Conservar el cargador de copia local mientras existan cambios allí: una versión antigua no conoce esa clave y podría mostrar únicamente el estado de nube. No importar automáticamente el respaldo local sobre Supabase.
