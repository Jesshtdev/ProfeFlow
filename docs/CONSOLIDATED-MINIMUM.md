# Mínimo institucional en categorías consolidadas

La aplicación almacenaba porcentajes internos de 0 a 100 y ponderaba directamente el promedio de actividades y la nota de examen. No existía una normalización institucional de los resultados inferiores a 1/10.

`Aula.consolidatedGrade(original)` convierte únicamente una categoría consolidada menor a 10/100 en 0 efectivo. Conserva null como pendiente y mantiene los valores iguales o superiores a 10/100. No depende de la escala de presentación, la materia, el grupo, el semestre ni de una opción configurable.

`Aula.summary()` expone `originalValues` sin alterar los registros y utiliza `values` efectivos antes de aplicar los porcentajes configurados. En actividades calcula primero el promedio con sus pesos originales; el mínimo se comprueba antes del redondeo especial, evitando promover 0.9/10 a 1.0/10. En exámenes utiliza la nota consolidada registrada, con sus ajustes y auditoría ya aplicados; no reevalúa silenciosamente las políticas históricas de redondeo. Una nota oficial ya registrada de 1.0/10 permanece 1.0/10.

Los parciales, semestre, acumulados, proyecciones, nota necesaria en P3 y concentrados exportados reutilizan estas funciones. La captura de exámenes y las exportaciones de examen también presentan la nota efectiva. El exportador general conserva adicionalmente la nota original de examen.

## Límites

- No normaliza prácticas individuales, rúbricas, secciones de examen, puntos extra ni aportaciones ya ponderadas.
- No modifica notas, puntos, auditorías, historiales, importaciones originales, matrículas ni asistencias almacenadas.
- No convierte un resultado incompleto en definitivo; NP conserva su estado explícito y sus reglas actuales.
- La consulta de un semestre anterior usa la política institucional actual para sus categorías, sin migraciones ni escrituras. Los resultados derivados pueden cambiar; las evidencias originales permanecen consultables.
- La importación histórica conserva la nota original; al consolidarla aplica la misma función. Reimportar no crea una corrección ni un registro nuevo por esta normalización.

## Verificación

`tests/consolidated-minimum.cjs` cubre los límites, 70/30 y 30/70, 25/25/50, proyecciones de P3, pendientes, NP, decimales individuales, contribuciones inferiores a 1/10, importación histórica y reimportación, recarga, exportaciones y preservación de originales. Está integrado en `tests/run.cjs`.

No se incluyen registros reales de estudiantes en el repositorio. Las comprobaciones de navegador utilizan datos ficticios y bloquean las conexiones académicas reales.

Verificación del 14 de diciembre de 2026: 93 suites existentes/nueva aprobadas, 0 fallidas; la prueba focalizada ampliada pasó 165 comprobaciones. Navegador local a 1440 y 390 px: concentrado, libro, desglose y tarjeta de examen coherentes, sin escrituras académicas ni errores JavaScript.
