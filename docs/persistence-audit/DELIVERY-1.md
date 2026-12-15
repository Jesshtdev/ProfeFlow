# Primera entrega: importaciones masivas y salida segura

Estado: preparada localmente; pendiente de autorización para actualizar Supabase y GitHub Pages. No se cargaron calificaciones reales ni se activó ninguna migración en producción.

## Alcance cerrado

- El importador existente conserva sus reglas académicas y una sola confirmación final.
- La persistencia compartida transmite únicamente el delta, dividido automáticamente en fragmentos binarios de hasta192KiB. El manifiesto y el identificador de operación quedan en IndexedDB antes del primer envío. No se fragmenta el documento completo.
- Cada fragmento se confirma como recibido; las notas solo se confirman cuando la finalización SQL aplica el lote completo de forma atómica. La interfaz diferencia ambos progresos.
- Ante una interrupción, consulta el recibo y los índices recibidos; reanuda únicamente lo que falta con el mismo ID. Una respuesta perdida no genera otro historial.
- X, Cancelar y Escape conservan la operación y liberan el formulario. Cancelar interrumpe la espera del cliente; no afirma haber cancelado una transacción del servidor.
- Navegación, cambio de grupo, concentrado, cuenta y respaldos siguen accesibles después de un fallo. «Guardados pendientes» centraliza contexto, cantidad, fecha, motivo, respaldo y reintento.
- Se conservan además los campos no sensibles del formulario cerrado, por cuenta y proyecto; el respaldo de emergencia incluye estas capturas. No se guardan contraseñas ni tokens en esos respaldos.

Las escrituras potencialmente conflictivas siguen protegidas por la revisión del documento. Esta primera entrega no incorpora una cola de múltiples mutaciones independientes ni conciliación automática entre dispositivos; esa recuperación avanzada pertenece a la segunda entrega.

## Prueba principal desde la interfaz

`node tests/browser-batch-save.cjs`

Chrome real con un contexto de incógnito aislado, aplicación completa, SDK real y peticiones interceptadas hacia PostgreSQL real aislado. No se usan los datos ni credenciales de la cuenta docente.

- Base sintética de33,170,734bytes;32 alumnos ficticios de Fundamentos de programación/CDI-1J y otro grupo protegido.
- Tres archivos completos de128 notas y un archivo de256 notas:640 nuevas revisiones en total, con cuatro confirmaciones SQL atómicas.
- El último archivo se dividió automáticamente en varios fragmentos. Solicitud HTTP mayor:262,347bytes, incluida la envoltura y base64, frente a33MB del documento.
- Se verificaron importación, confirmación efectiva, recarga y lectura exacta de notas; ceros y decimales permanecen diferenciados de pendientes.
- Corte después de recibir un fragmento: la operación persistió tras recargar y el fragmento confirmado no se volvió a enviar.
- Pérdida de respuesta después de confirmar el lote: la recarga reconoció el recibo, sin volver a importar ni duplicar revisiones.
- Cancelación durante una solicitud detenida: X cerró el formulario y se liberó la espera. Se probaron Cancelar, Escape, cambio de grupo, concentrado, Mi cuenta, respaldo descargable y reanudación desde «Guardados pendientes».
- Datos e historial del otro grupo permanecieron idénticos. Cero errores JavaScript de la aplicación.

Las respuestas HTTP se sirven desde el adaptador aislado, no desde Supabase alojado. La prueba verifica aplicación/SDK/HTTP/SQL, pero no mide la latencia ni la capacidad del servicio de producción.

## Regresiones focalizadas

Pasaron `cloud-timeouts`, `cloud-save-errors`, `cloud-account-session`, `test-cloud`, `historical-batch`, `historical-moodle-states`, `review-batch`, `review-batch-cloud`, `regression-ui`, `folder-navigation`, `exam-components`, `local-continuity` y `local-continuity-safety`. Las pruebas SQL del protocolo y su reversión ya aprobadas no se repitieron exhaustivamente: no se modificó el SQL en esta entrega.

## Actualización propuesta, sujeta a autorización

1. Verificar un respaldo privado actualizado del documento y de las capturas pendientes. Conservar pestañas, diarios y archivos originales; no restaurar datos sobre producción.
2. Aplicar `cloud-save-batch-v2.sql` en el proyecto actual. Añade dos tablas (`profeflow_save_operations`, `profeflow_save_chunks`) y seis funciones; conserva la tabla académica, sus datos, RLS y las RPC anteriores. No incluye importación de notas ni cambios de evaluación.
3. Comprobar la instalación y RLS mediante `cloud-save-batch-v2-check.sql`. Revisar los límites reales del servicio sin aumentarlos como sustituto de las correcciones.
4. Publicar el commit aprobado. `cloud-config.js` habilita `batchSavesV2:true`; por eso el SQL debe estar instalado antes de publicar el cliente. Los scripts modificados llevan una versión nueva de caché.
5. Verificar GitHub Pages, commit y hashes de los archivos publicados. Confirmar funcionamiento con datos ficticios en un entorno aislado; la docente realizará sus importaciones reales personalmente.

## Reversión

Detener envíos nuevos y conservar los respaldos/diarios. No revocar las RPC mientras existan operaciones cuyo resultado todavía deba comprobarse. Desactivar `batchSavesV2` mediante un commit de reversión del cliente; una operación ya iniciada conserva su protocolo para verificar su resultado. Tras conciliar los pendientes, ejecutar `cloud-save-batch-v2-rollback.sql` si se requiere. Conserva datos académicos, recibos y fragmentos; no elimina tablas ni vacía almacenes.

## Segunda entrega conservada

Corrección focalizada posterior: una captura anterior en conflicto se mostraba incorrectamente con «Reintentar guardado», aunque el transporte la había retirado del estado reintentable. El panel distingue ahora captura activa, conflicto y respaldo archivado; ofrece una continuación expresamente confirmada que conserva el delta exacto y consulta la nube, sin aplicar sus notas. Los mensajes se muestran al principio del diálogo. Verificado con160 registros ficticios en `pending-conflict-panel.cjs` y `browser-pending-conflict-panel.cjs`: cancelar, confirmar, exportar el respaldo, recargar y cero escrituras remotas. Esta corrección no cambia el SQL ni introduce conciliación automática de calificaciones.

Auditoría restante, rendimiento exhaustivo, fallos durante la limpieza local de recibos ya confirmados, cola de operaciones independientes, sincronización avanzada, modo local y restauración ampliada. El trabajo de contingencia anterior permanece conservado y no se utiliza para importar las notas reales canceladas por la docente.
