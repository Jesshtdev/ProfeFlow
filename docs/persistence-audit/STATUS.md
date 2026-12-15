# Auditoría integral — avance conservado, 15 de diciembre de2026

Rama independiente: `fix/persistence-audit-20261215`. La contingencia local tiene prioridad sobre la reestructuración. No hay despliegues ni cambios SQL en producción.

## Evidencia obtenida, solo lectura

- Documento remoto en la revisión393: 15,772,924 bytes en representación PostgreSQL; 207 alumnos,10 grupos,151 actividades,4,130 revisiones,3,526 entregas y530 exámenes.
- RPC incremental `profeflow_save_patch_v1` desplegada: MD5 del cuerpo `274f2771681826de8b3c16fb064c935b`, igual al repositorio. El envío incremental sí existe; no todas las operaciones continúan enviando el documento completo.
- Últimas24 horas consultadas: 25 POST incrementales con HTTP200 y15 con HTTP500;15 errores PostgreSQL `57014`. El rol authenticated y authenticator tienen límite de sentencia8s; authenticator también límite de bloqueo8s. Máximo observado de un guardado incremental exitoso en estadísticas:7,192.4ms; promedio2,982.9ms. No atribuirlo todo a Internet.
- El cliente convierte también errores SQL y errores locales posteriores a una confirmación en el mensaje genérico de conexión. El recibo disponible depende del último request de la fila, lo que limita la comprobación cuando otro dispositivo avanzó después.
- No se observaron bloqueos esperando sobre la tabla en la consulta puntual. Esto no descarta bloqueos intermitentes.
- Los logs completos y su mensaje exacto no pudieron consultarse todavía. Después, el conector de administración empezó a devolver un error interno incluso para consultas mínimas. Se documenta esa limitación y no se considera que el detalle de todos los fallos esté demostrado.

## Protección

Existe respaldo del código anterior y de las definiciones SQL desplegadas en la carpeta privada de respaldos. La primera extracción mediante el conector quedó parcial y NO debe restaurarse. Posteriormente se recuperó y verificó el documento completo de la revisión393 mediante una lectura autenticada del navegador, junto con sus dos fotografías y la operación pendiente de160 revisiones y160 entregas. Los archivos completos, sus hashes y la comparación están fuera del repositorio, en la carpeta privada `2026-12-15-recuperacion`. No se han modificado datos remotos ni se han vaciado almacenes locales.

La contingencia genera y verifica su copia desde la aplicación autenticada y conserva sus operaciones y borradores por cuenta. Debe utilizarse antes de cualquier despliegue que pueda afectar datos.

## Pendiente de la auditoría, sin descartarlo

1. Matriz completa por operación, códigos de error y confirmación: inventario AST disponible, completar evidencia y resultados por riesgo.
2. Medir clonación, validación, índices, bytes y etapas con volúmenes1/30/60/100/300/500/1000/5000 y datos sintéticos semejantes al documento actual.
3. Autorizar el despliegue de la primera entrega: cliente integrado al protocolo de recibos y fragmentos, validado desde la interfaz real con33MB y lotes128/256. Ver `DELIVERY-1.md`. El SQL y el cliente siguen sin publicarse ni instalarse en producción.
4. Clasificar errores reales, proteger confirmaciones frente a fallos de limpieza local, revisar simultaneidad entre pestañas/dispositivos y recuperación de cola.
5. Probar migración compatible y reversión en PostgreSQL aislado, permisos/RLS, respuesta perdida, timeout y conflictos. No afirmar integración de escritura contra Supabase real mientras no exista entorno aislado disponible.
6. Entregar comparaciones de tamaños/tiempos, matriz final, riesgos y plan de despliegue/reversión.
7. Después de estabilizar nube: conciliación explícita de los cambios hechos en contingencia; nunca subir el documento local completo a ciegas.
8. Finalmente, mejoras pendientes del Concentrado, conservando todas las reglas académicas.

## Avance focalizado de lotes

Consultar `BATCH-VERIFICATION.md`: mediciones de1 a5,000 cambios, regresión detectada y corregida en el prototipo, pruebas SQL de atomicidad y recibos persistentes, diagnóstico del cliente y límites pendientes. La recuperación al navegador local quedó preparada pero su activación se interrumpió en el selector de archivo; todavía NO se considera terminada la transferencia ni la aceptación de la contingencia.

La docente canceló la carga directa de notas pendientes. Primera entrega cerrada en `DELIVERY-1.md`: importación por fragmentos, recibos verificables, salida segura, navegación/respaldos y persistencia tras recarga. La auditoría restante, recuperación avanzada, sincronización y modo local quedan en la segunda entrega; Concentrado en la tercera. Las pruebas de navegador importan únicamente datos sintéticos.
