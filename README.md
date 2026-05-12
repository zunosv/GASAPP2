# Prediccion de Descarga de Pipa (100% local)
Aplicacion web estatica para gasolinera que estima la hora en que habra suficiente espacio en cada tanque para descargar una pipa, usando:
- Inventario actual (por combustible)
- Promedios historicos reales (gls/dia) por combustible
- Reparto por turno (Turno 2 vende mas, Turno 3 vende menos)
- Eventos extraordinarios de Diesel (cliente Pavimentos)
Stack: HTML + CSS + JavaScript Vanilla. Sin backend, sin frameworks, sin BD externa. Compatible con GitHub Pages.
## Uso
1. Abre `index.html`.
   - Nota: por usar modulos ES (`type="module"`), algunos navegadores bloquean imports al abrir como archivo. Para probar local, sirve la carpeta con un server simple.
   - Ejemplo: `python -m http.server 8000` y abre `http://localhost:8000/`.
2. Captura inventario actual y cantidad de pipa para Regular/Super/Diesel.
3. El dashboard calcula (por combustible): espacio disponible, galones faltantes, velocidad estimada (gls/h), tiempo restante y hora proyectada.
## Promedios desde XLS
Abre `promedios.html` para calcular promedios de ventas desde `RESUMEN_TRANSACCIONES_DETALLE_PISTA.xls`.
- Este archivo "XLS" es un reporte exportado como tabla HTML (se detectan columnas: Fecha, Turno, Nombre, Tipo de Combustible, Galones, Total detalle).
- Permite filtrar por rango de fechas, turnos y excluir el cliente Pavimentos del promedio Diesel normal.
- La pagina principal (`index.html`) usa automaticamente el ultimo calculo de `promedios.html` para mostrar el pronostico de venta de hoy y ajustar tasas por turno.
## Turnos
- Turno 1: 05:00-13:00
- Turno 2: 13:00-21:00
- Turno 3: 21:00-05:00
La velocidad por hora se calcula asi:
`(promedio_diario_base * porcentaje_del_turno) / 8h`
Puedes ajustar porcentajes en "Ajustes de consumo por turno" (deben sumar 100%). Esto no modifica promedios base.
## Pavimentos (evento extraordinario)
En el panel especial registra galones despachados (ej. 500/800/1000):
- Disminuye inmediatamente el inventario Diesel
- Recalcula la prediccion
- Guarda el evento en historial local
- No altera el promedio historico base
## Persistencia
Se guarda en `localStorage` (mismo navegador/equipo). Incluye historial de acciones y eventos Pavimentos.
## Exportar
- PDF: boton "Exportar PDF" (usa `window.print()` y elige "Guardar como PDF" en el navegador).
- JSON: boton "Exportar JSON" descarga el estado local.
## Estructura
- `index.html`
- `style.css`
- `app.js`
- `modules/`
  - `format.js`
  - `shifts.js`
  - `storage.js`
  - `projection.js`
  - `chart.js`
  - `ui.js`
## Notas
- La proyeccion usa la tasa del turno actual (requerimiento critico).
- Hay botones de "Simular -1h / -8h" que aplican consumo estimado para pruebas visuales.
