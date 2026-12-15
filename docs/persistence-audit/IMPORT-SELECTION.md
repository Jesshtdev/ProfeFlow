# Selección de calificaciones en la vista previa

## Causa reproducida

`gradeImport()` borraba su conjunto `selected` al fallar la preparación de una tabla,
pero conservaba las casillas marcadas de la vista previa anterior. Cancelar la
selección de archivo también borraba `records` antes de comprobar si había archivo.
El guardado rechazaba la selección antes de ejecutar `mutate()` o enviar solicitudes.

## Corrección

- Conservar registros y selección si no se proporciona archivo o falla su lectura.
- No invalidar una vista previa válida antes de analizar correctamente su reemplazo.
- Informar cuando se conserva la vista previa anterior tras un error.
- Al elegir un libro con varias hojas, retirar juntos la selección y la vista previa
  anterior, hasta elegir la nueva hoja.
- Mantener la validación que rechaza un guardado sin filas seleccionadas.

No cambian notas, cálculo, historial, confirmación de reemplazos ni protocolo SQL.
`index.html` actualiza exclusivamente la versión de caché de `data.js`.

## Verificación con datos ficticios

- `node tests/grade-import-selection.cjs`: reproducción previa fallida; después,
  176 filas, preparación vacía/inválida, cancelar archivo, lectura fallida,
  selección individual, cero, decimales, una escritura por importación y recarga.
- `node tests/regression-moodle.cjs`: destinos, actividades opcionales,
  coincidencias inválidas, escala, ceros/guiones, reemplazos e historial.
- `node tests/teacher-signature-import.cjs`: firma, nota explícita y ausencias
  Moodle optativas; protección de revisiones y correos.
- `$env:PROFEFLOW_TEST_GENERIC_IMPORT='1'; node tests/browser-batch-save.cjs`:
  Chrome con PostgreSQL aislado y todas las solicitudes interceptadas;
  `gradeImport()` real sobre 33,170,734 bytes, tres lotes de 128 y uno de 256
  notas (640). Cuatro confirmaciones atómicas, fragmentación, respuesta perdida,
  reintentos sin duplicados, cierre/cancelación/Escape, navegación, exportación,
  recuperación tras recarga y conservación exacta del otro grupo.

No se ejecutaron escrituras ni importaciones en Supabase de producción.
No requiere migración SQL. Publicar únicamente después de autorización docente;
verificar el hash publicado de `data.js` y la versión de caché en `index.html`.
