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

## Motor de análisis v3
- Conserva las muestras originales RCZ reconocidas; comprueba saltos, huecos, frecuencia y puntos aislados corregidos. Si la trazada no es válida conserva los tiempos y no presenta métricas espaciales.
- Proyección monótona de la vuelta de referencia sobre la trayectoria de análisis, con origen GPS común, criterios explícitos de desvío/huecos y rechazo de comparaciones incompatibles.
- Curvas geométricas estimadas, métricas de velocidad y desaceleración, vuelta ideal por tramos, replay por tiempo, y patrones repetidos. No hay sensor de pedales ni causalidad inferida.
- Comparativas de dos trazadas; hasta cuatro sesiones en tabla y gráfico de ritmo. Los circuitos se organizan a partir de sesiones importadas.
- Copia de seguridad JSON y comparativas guardadas localmente; las sesiones antiguas se conservan. Reimporta los RCZ originales para recuperar las muestras nativas sin perder metadatos personales.
- Los límites de correspondencia son criterios técnicos de admisión, no precisión absoluta del dispositivo. La vuelta ideal no es una vuelta garantizada.

### Pruebas
Ejecuta `node tests.mjs` en Node.js reciente; opcionalmente pasa una ruta a un RCZ propio como argumento. No se incluye telemetría privada en el repositorio.

## Zonas del trazado
Las ocho zonas espaciales se dibujan sobre la vuelta de análisis con límites comunes a los deltas. Desde meta, cada zona representa un octavo de la distancia GPS de esa vuelta; los colores y las etiquetas Z1–Z8 coinciden con la lista de diferencias por zonas. Se pueden seleccionar desde el mapa o desde la comparación. No son sectores oficiales. Las pestañas independientes Curvas, Conducción y Resistencia se han retirado; se conserva el informe técnico y la vuelta ideal en Ingeniero.

## Replay
Selecciona directamente Vuelta A y Vuelta B dentro de Replay, de la sesión activa, otra sesión del mismo circuito o de los dos pilotos cargados. Cambiar cualquiera de las vueltas reinicia la reproducción desde meta sin modificar la selección de Comparar o Pilotos.

## Ingeniero IA
El chat calcula métricas de la vuelta seleccionada frente a la mejor vuelta de la sesión: zonas, velocidades, regularidad, vuelta ideal y calidad GPS. No requiere red, API ni modelo lingüístico para estas respuestas. Los datos de demo se identifican como simulados. Las zonas de las respuestas abren el mapa.
Para preguntas abiertas se puede activar voluntariamente un modelo Qwen2.5 0.5B Instruct cuantizado mediante WebLLM 0.2.89 en un worker del navegador. La opción GPU requiere WebGPU; también hay una alternativa CPU mediante Transformers.js 3.8.1 y el modelo ONNX Qwen2.5 0.5B q8, más lenta. Ambas requieren conexión inicial para descargar pesos y memoria disponible. La inferencia se realiza localmente; no se envían archivos RCZ a un servidor de inferencia. Se suministra contexto cualitativo, y se rechazan respuestas generativas con cifras. Los consejos generativos pueden ser incorrectos y se etiquetan separadamente de los cálculos. Si no funciona, el chat de cálculos sigue disponible. El dictado y la lectura opcional usan la API de voz del navegador/sistema, que puede utilizar servicios remotos. Las conversaciones se conservan en memoria durante la visita, no en el historial de RCZ.
