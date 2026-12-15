# Verificación focalizada de guardados por lotes

Informe histórico del bloque SQL del commit40f8a0c. La integración posterior del cliente y la aceptación de la primera entrega están en `DELIVERY-1.md`; sustituyen las indicaciones de «cliente pendiente» de este informe.

Trabajo local en `fix/persistence-audit-20261215`. Ninguna escritura de pruebas en Supabase; ningún despliegue. Datos exclusivamente sintéticos en PostgreSQL aislado (PGlite). Los tiempos siguientes NO representan la latencia de producción.

## Diagnóstico comprobado

El cliente actual ya utiliza `profeflow_save_patch_v1`: transmite un delta y recibe un recibo compacto. Hay compatibilidad que recurre al documento completo cuando falta la RPC incremental; no se dividió un lote en varias copias completas.

La RPC conserva un documento JSONB por cuenta: aunque el envío sea pequeño, reconstruye y escribe el documento completo dentro de la transacción. En la observación anterior del servicio hubo15 errores PostgreSQL57014 y un límite de sentencia8s. Esto demuestra cancelaciones del servidor, pero los mensajes completos de PostgreSQL no estuvieron disponibles para atribuir cada cancelación a una consulta concreta.

Otra limitación comprobada: `last_request_id` solo identifica la última escritura. Si se pierde una respuesta y luego otro dispositivo guarda, no basta para comprobar una operación anterior. El prototipo incorpora recibos por operación, independientes de la revisión más reciente.

## Mediciones reproducibles

Comando: `node tests/batch-save-v2.cjs`. Semilla con16,000 revisiones, criterios, observaciones y5,000 alumnos ficticios; sin rellenar el documento con una cadena artificial. Los tiempos SQL incluyen el motor local y su interfaz; no incluyen HTTP, TLS, carga del servicio ni costes de almacenamiento de Supabase. La preparación del delta tardó420–553ms.

| Cambios | Documento completo, bytes | Delta, bytes | SQL actual v1, ms | SQL candidato v2, ms |
|---:|---:|---:|---:|---:|
|1|22,659,720|301|2,186.2|1,922.7|
|30|22,665,602|2,687|2,092.9|1,751.0|
|60|22,671,712|5,167|1,954.3|1,737.7|
|100|22,679,856|8,471|2,270.2|1,783.9|
|300|22,721,192|25,607|1,962.5|1,727.9|
|500|22,762,524|42,739|1,952.1|1,953.2|
|1,000|22,865,856|85,571|2,281.4|1,354.9|
|5,000|23,704,524|440,239|1,760.2|1,537.4|

Son tamaños del documento y delta serializados, sin la envoltura RPC. Una medición por caso; no son percentiles ni una garantía de tiempo. V2 no mejoró el caso500 dentro de la variabilidad observada. Una primera implementación v2 fue rechazada porque tardó45.37s con5,000 cambios; la ruta específica para añadir historial corrigió esa regresión.

## Correcciones locales

- `cloud.js`: distingue cancelación del servidor57014, bloqueo55P03, permisos42501/403, validación22023, tamaño413, saturación429 y timeout del cliente. Conserva el diario y la verificación del resultado; no reenvía automáticamente al clasificar un error. Los cambios de mensaje son solo diagnóstico, no la reparación de rendimiento.
- `cloud-save-batch-v2.sql`: instalación aditiva y repetible; conserva las funciones anteriores y RLS. Añade recibos por operación, fragmentos persistentes y finalización atómica con verificación SHA256, tamaño, orden e identidad. Valida duplicados y manifiestos. Las importaciones que añaden historial evitan reagregar todas las filas antiguas.
- Los fragmentos tienen un máximo de192KiB binarios; se envían secuencialmente en las pruebas. El lote sintético de810,400bytes utilizó5 fragmentos. El estado académico permanece intacto hasta finalizar: fragmentos enviados NO equivalen a calificaciones confirmadas.
- `cloud-save-batch-v2-rollback.sql`: revoca el acceso al protocolo nuevo sin borrar datos, recibos ni fragmentos pendientes. El protocolo anterior permanece disponible.

## Matriz focalizada

| Proceso / función | Problema y causa | Riesgo | Corrección / prueba | Resultado |
|---|---|---|---|---|
|Revisión masiva / `ReviewBatch.persist → mutate`|Necesidad de una sola escritura por actividad|Alto|31 capturas, una RPC, otro dispositivo y respuesta perdida (`review-batch-cloud.cjs`)|Pasó en entorno simulado; historial sin duplicados|
|Importaciones / delta compartido|Payload completo cuando falta RPC incremental; reconstrucción JSONB en servidor|Alto|1–5,000 cambios en PostgreSQL real aislado|Datos exactos; tamaños y tiempos arriba; integración HTTP v2 pendiente|
|Exámenes / transporte compartido|Conservar NP, cero, pendientes, ajustes y otros registros|Alto|Actualización, eliminación y orden de registros ficticios, manteniendo colecciones ajenas (`batch-save-v2-validation.cjs`)|Pasó; no modifica fórmulas|
|Envío / `send`, `probe`|Errores SQL se mostraban como conexión|Medio|6 categorías de error, diario durable y una única solicitud (`cloud-save-errors.cjs`)|Pasó; clasificación sin falsa confirmación|
|Recuperación / RPC v1|Recibo limitado a la última revisión|Alto|RPC candidata: respuesta perdida, luego otra escritura, consulta y repetición de la operación original|Recibo original recuperable; no duplica historial|
|Carga grande / stage y finish v2|Interrupción en mitad del envío|Alto|Finalización incompleta rechazada, fragmentos conservados, consulta y continuación; corrupción rechazada|Pasó en SQL aislado; cliente aún no utiliza estas RPC|
|Concurrencia / revisión esperada|Sobrescritura desde otro dispositivo|Alto|Revisión antigua rechazada; anon denegado; otra cuenta no ve recibos|Pasó; estado académico intacto|
|Contingencia / `AulaStorage`|Trabajar sin nube y conservar lote|Alto|30 registros guardados/importados, recarga y diario original intacto (`local-continuity.cjs`)|Pasó con datos ficticios; activación real pendiente|

El inventario AST previo contiene161 operaciones en24 archivos. Esta matriz detalla el bloque de lotes, no sustituye la matriz completa pendiente por cada operación.

## Pruebas ejecutadas

- `tests/batch-save-v2.cjs`: ocho volúmenes; comparación íntegra; finalización atómica; recepción parcial; fragmento corrupto; recibo tras revisión posterior; reintento idempotente; conflicto; aislamiento por cuenta y RLS; anon denegado.
- `tests/batch-save-v2-validation.cjs`: instalación repetida; cambios mixtos; IDs desconocidos y duplicados; manifiestos nulos; conservación de cero, pendiente, NP, extras, penalizaciones y observaciones.
- `tests/bulk-save-recovery.cjs`: cliente con PostgreSQL aislado, fallo57014, recarga, respuesta perdida, conflictos archivados, consecutivos, bloqueo de envíos paralelos, cuota local y sesión vencida.
- `tests/cloud-timeouts.cjs`, `tests/cloud-save-errors.cjs`, `tests/review-batch-cloud.cjs`, `tests/local-continuity.cjs`: pasaron.

## Límites y trabajo pendiente

El protocolo v2 SQL es experimental: falta conectarlo al cliente, persistir su manifiesto en el diario compartido y mostrar progreso de transporte separado de confirmación académica. La aplicación de hoy NO reanuda fragmentos por estas RPC todavía. Falta comprobar cambios masivos de registros existentes con el volumen grande; las mediciones de rendimiento corresponden a adición de historial.

No se ejecutaron escrituras HTTP contra un Supabase de pruebas: no hay un proyecto aislado autorizado/configurado. No se probaron reinicios físicos de la computadora ni concurrencia real de dos conexiones PostgreSQL en esta nueva RPC. Los fallos tras confirmación durante la limpieza del diario local siguen pendientes de corregir.

La recuperación real ya tiene respaldos completos verificados fuera del repositorio, pero la instalación al navegador local quedó interrumpida antes de seleccionar el archivo. No confundir respaldo preparado con copia local activada.

## Despliegue y reversión

Antes de proponer producción: completar cliente, integración HTTP aislada, recuperación y pruebas de concurrencia; revisar permisos y controles de cuota de las tablas nuevas; comparar definiciones desplegadas, verificar respaldo actualizado y solicitar autorización expresa. No activar v2 solo por instalar SQL ni asumir que un timeout mayor resuelve el problema.

En despliegue autorizado, mantener el cliente anterior compatible y habilitar v2 de forma explícita. Para revertir: detener envíos nuevos v2, exportar operaciones y fragmentos pendientes, deshabilitar la opción del cliente y ejecutar la reversión SQL preparada. Conservar recibos y pendientes para conciliarlos antes de enviar por v1. No restaurar una base completa ni eliminar el diario para desbloquear la aplicación.
