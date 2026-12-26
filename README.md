# Kart Telemetry Pro
Aplicación estática de análisis de telemetría RCZ de karting 4T.

- Importa archivos RCZ localmente; no se suben al servidor.
- Las sesiones importadas se guardan en IndexedDB del navegador.
- Compara vueltas, velocidad GPS, delta, trazadas y aceleraciones estimadas.
- Pestaña Pilotos: importa dos RCZ a la vez, asigna nombres, selecciona las vueltas de forma independiente y compara sesiones en el mismo circuito.
- Incluye una sesión de demostración sintética, sin telemetría personal.
- Exporta informe (imprimir/guardar como PDF) y CSV.

## Publicación en GitHub Pages
En Settings → Pages, selecciona **Deploy from a branch**, rama **main**, carpeta **/ (root)** y guarda. La web utiliza HTML, CSS y JavaScript, sin compilación ni dependencias externas.

Los canales RCZ GPS v1 están interpretados según el archivo de prueba; las aceleraciones se estiman mediante la velocidad y el rumbo. No se registran pedales reales. El historial es local y no se sincroniza entre dispositivos.
