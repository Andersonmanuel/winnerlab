# WinnerLab

WinnerLab convierte una ficha de producto en una decisión de prueba, un embudo, textos publicitarios y un flyer descargable.

## Modelo de la idea

- **Usuario:** emprendedores y pequeñas marcas que venden por redes sociales.
- **Problema:** invierten en contenido o anuncios sin conocer su margen, cliente, mensaje ni qué medir.
- **Propuesta de valor:** pasar de una ficha sencilla a una campaña inicial con números de equilibrio visibles.
- **Flujo:** describir producto → revisar señales de potencial → definir oferta y público → generar embudo y anuncios → modelar una prueba → descargar flyer → comparar datos reales.
- **Producto ganador:** el score ordena pruebas según margen, demanda declarada, prueba disponible, diferenciación y facilidad operativa. Un puntaje alto no confirma ventas; las compras observadas son la validación.
- **Ingresos posibles:** plan gratuito con campañas limitadas y plan mensual con más generaciones, historial, marcas y exportaciones.
- **Métricas del servicio:** fichas completas, campañas generadas, flyers descargados, pruebas lanzadas, costo por resultado, retención y conversión a plan pagado.

## Ejecutar en Windows

1. Instala Node.js 20 o posterior.
2. Crea una clave en [Google AI Studio](https://aistudio.google.com/app/apikey). Restringe la clave a Gemini API cuando la consola lo permita.
3. Abre PowerShell en esta carpeta y ejecuta .\setup-gemini-key.ps1. Pega la clave en la solicitud oculta. El configurador crea .env.local, que está excluido de Git y restringido a tu usuario de Windows. No pegues la clave en el navegador, el código fuente ni un chat.
4. Abre una terminal en esta carpeta y ejecuta npm start.
5. Abre http://127.0.0.1:4173.

.env.local está excluido de Git. El servidor escucha solo en 127.0.0.1 y la clave nunca se envía al navegador. Sin una clave configurada, funcionan los cálculos y el flyer con arte base; la estrategia y el visual generados requieren Gemini.

## Desplegar en Render

1. Crea un servicio **Web Service** conectado a `https://github.com/Andersonmanuel/winnerlab`, rama `main`, runtime Node, comando de compilación `npm install` y comando de inicio `npm start`.
2. En **Environment**, agrega `GEMINI_API_KEY` con la clave de Google AI Studio y `APP_ACCESS_PASSWORD` con una contraseña larga y única. No subas ninguno de esos valores al repositorio.
3. Render enlaza el servidor a `0.0.0.0` y usa el puerto `PORT` que proporciona. El acceso web y los endpoints de Gemini quedan protegidos por autenticación del navegador; usuario `winnerlab` y la contraseña que configuraste.

En Render, la aplicación falla de forma cerrada mientras no esté configurada `APP_ACCESS_PASSWORD`. Las instancias gratuitas se duermen tras 15 minutos sin tráfico; el primer acceso posterior puede tardar cerca de un minuto.

## Métricas y fórmulas

- Margen antes de anuncios: precio − producto − envío − preparación − otros costes variables − comisión de pago.
- CPA de equilibrio: margen antes de anuncios.
- ROAS de equilibrio: precio ÷ margen antes de anuncios.
- CPA meta: margen antes de anuncios − utilidad deseada.
- Escenario diario: presupuesto y supuestos editables de CPM, CTR y conversión.
- Score de potencial: cinco señales de hasta 20 puntos cada una: margen, demanda, prueba, diferenciación y facilidad de envío.
- Resultados reales opcionales: CTR, conversión, CPA, ROAS y utilidad estimada a partir de gasto, impresiones, clics, ventas e ingresos.

Las proyecciones dependen de los supuestos que ingreses; no son promesas ni benchmarks universales. Incluye impuestos, devoluciones, contraentrega, almacenamiento y otros gastos que apliquen a tu negocio.

La generación de texto e imágenes puede consumir cuota o tener un costo según el plan de Google. La imagen se genera solo cuando la solicitas. Revisa la [documentación de Gemini](https://ai.google.dev/gemini-api/docs) y los [precios](https://ai.google.dev/gemini-api/docs/pricing).

