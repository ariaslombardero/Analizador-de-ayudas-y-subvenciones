# 📋 Analizador de ayudas y subvenciones

<div align="center">

![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-4-06B6D4?style=for-the-badge&logo=tailwindcss)
![Gemini](https://img.shields.io/badge/Google%20Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-D97757?style=for-the-badge&logo=anthropic&logoColor=white)
![Estado](https://img.shields.io/badge/Estado-Activo-success?style=for-the-badge)

**Herramienta para analizar convocatorias de ayudas, subvenciones y fondos públicos con inteligencia artificial: cada dato con su cita literal comprobada en el documento.**

<br/>

### [🚀 Abrir la aplicación](https://subvenciones-ia.vercel.app/) · [▶️ Ver el vídeo de presentación](https://vimeo.com/1257077525)

<br/>

<p align="center">
<a href="https://vimeo.com/1257077525"><img src="demo.webp" width="98%" alt="Demostración: la ficha se completa mientras se leen los documentos y, al pulsar una cita, se abre el original con el fragmento resaltado" /></a>
</p>
<p align="center">
<img src="thumbnail2.png" width="49%" alt="Ficha de una convocatoria con la puntuación, la trazabilidad y las citas comprobadas" />
<img src="thumbnail3.png" width="49%" alt="Resumen para decisión con las cifras clave, el calendario y si la entidad puede pedir la ayuda" />
</p>
<p align="center">
<img src="thumbnail5.png" width="80%" alt="Pantalla partida: la ficha a la izquierda y, a la derecha, el documento original con la cita resaltada; los botones doc. 1 y doc. 2 cambian de documento" />
</p>

<br/>

[🎯 Qué es](#-qué-es-el-analizador-de-ayudas-y-subvenciones) · [📌 Características](#-características) · [🏗️ Arquitectura](#️-arquitectura) · [⚡ Instalación](#-instalación-y-puesta-en-marcha) · [📖 Perfil de la entidad](#-perfil-de-la-entidad) · [📄 Uso](#-uso)

</div>

---

> **Nota:** Este proyecto demuestra la viabilidad de crear herramientas de productividad avanzadas utilizando metodologías de **Vibe Coding** (Inteligencia Artificial Generativa), acelerando radicalmente el ciclo de desarrollo desde la idea al despliegue.

---

## 🎯 ¿Qué es el Analizador de ayudas y subvenciones?

El **Analizador de ayudas** y subvenciones es una aplicación web que convierte convocatorias públicas extensas (PDF, Word o texto) en fichas técnicas estructuradas y valora su encaje con la entidad que la usa.

El modelo de IA extrae cada dato con una cita literal del documento, y la aplicación comprueba que la cita está ahí y en qué página. Las cifras, las fechas, los plazos y la puntuación no los decide el modelo: los calcula la aplicación.

**Nota sobre el uso:** Esta aplicación está pensada como un apoyo para facilitar la labor del personal técnico y administrativo, proporcionando un análisis sólido sobre el cual trabajar. La herramienta no pretende sustituir el criterio técnico, la supervisión ni la capacidad de decisión del personal especializado, sino potenciar su productividad.

> 🏛️ **Versión para la Administración.** Esta es la versión personal y pública. Existe una adaptación para [**MencIA**](https://mencia.deputacionlugo.org/), la estrategia de IA de la Diputación de Lugo, que se mantiene por separado. Esta demo no es un servicio oficial de la entidad.

> [!NOTE]
> **Aviso de privacidad:** Los documentos se envían únicamente al proveedor de IA que elijas (Google Gemini, Anthropic u otro), o se quedan en tu equipo si usas un modelo local. No introduzcas información confidencial no anonimizada si utilizas modelos en la nube.

---

## 📌 Características

- 📝 **Extracción con citas comprobadas** — Procesa PDF, Word (.docx) y texto, uno o varios documentos a la vez (bases, convocatoria, extracto, ampliaciones de plazo). Cada dato lleva su cita literal y la aplicación comprueba que está en el documento, en qué página y que sus cifras coinciden.
- 🔢 **Por código BDNS** — Escribe el código y la aplicación trae la ficha oficial de la Base de Datos Nacional de Subvenciones y sus documentos (también las bases del BOE y del DOG). La ficha incluye un **contraste con la BDNS**, independiente del modelo.
- 🎯 **Puntuación calculada por la aplicación** — La elegibilidad de tu entidad, la cofinanciación y los días que quedan salen de los datos; el modelo solo valora lo que requiere juicio (relevancia territorial, alineación y complejidad).
- 💶 **Topes según quién solicita** — Ayuda mínima y máxima por tipo de entidad, y la aportación propia calculada para la ayuda máxima.
- 📅 **Fecha de cierre calculada** — Si el plazo es «un mes desde la publicación», la aplicación calcula el último día según la Ley 39/2015 y avisa de las convocatorias cerradas.
- 🧾 **Resumen para decisión** — Una versión de página y media para quien decide: cifras clave, calendario, qué se financia, si la entidad puede pedirla, cómo se gana y los riesgos. En PDF y Word.
- 🔍 **Trazabilidad y visor** — Cada dato lleva su marca (✅ cita comprobada, 🔍 sin verificar, ⚠️ inferido, ❌ no consta). Cada página citada abre el documento con la frase resaltada.
- 🏛️ **Perfil de la entidad con datos del INE** — Tipo, provincia y población (con los datos oficiales del INE a un clic), territorio, prioridades y capacidad de gestión. Empieza en blanco y sirve para cualquier entidad local.
- 🔐 **Elige tu IA y trae tu propia clave** — Google Gemini, Claude (Anthropic), servicios compatibles con OpenAI (OpenAI, Mistral, OpenRouter, DeepSeek, Groq) o modelos locales (Ollama, llama.cpp, vLLM). La clave se guarda solo en el navegador y se envía únicamente al proveedor elegido.
- 💡 **Ideas de proyecto** — Propuestas ajustadas a lo que permite la convocatoria y a los topes del solicitante.
- 📄 **Menú «Descargar»** — PDF, **PDF con documentos** (la ficha y los originales anexos, con cada cita enlazada a su página), Word, Markdown y JSON.
- 🗂️ **Historial y registro** — Los 20 últimos análisis con sus documentos, y un registro de todas las convocatorias con lo que se decide sobre cada una, plazos de los próximos 30 días, importes y descarga en CSV.
- 🌍 **Gallego y castellano** — Interfaz y ficha en los dos idiomas; la traducción no toca citas, cifras ni fechas.

---

## 🏗️ Arquitectura

La aplicación funciona entera en el navegador: no tiene servidor propio ni base de datos. Los datos se guardan en el navegador de cada usuario.

```
Analizador-de-ayudas-y-subvenciones/
├── src/
│   ├── App.tsx                 # Pantalla principal y flujo de la aplicación
│   ├── main.tsx                # Punto de entrada de React
│   ├── index.css               # Estilos globales (Tailwind)
│   ├── marca/                  # Logotipo, colores, pie y textos de identidad
│   ├── components/             # Perfil y datos del INE, conectores de IA, visor, registro, descargas
│   └── lib/
│       ├── prompt.ts           # Instrucciones del modelo
│       ├── esquema.ts          # Esquema JSON de la ficha que devuelve el modelo
│       ├── analisis.ts         # Flujo: documentos → modelo → citas → cálculos
│       ├── ficha.ts            # Comprobación de citas, cálculos y ficha en Markdown
│       ├── resumen.ts          # Resumen para decisión
│       ├── plazo.ts            # Plazos y fecha de cierre (Ley 39/2015)
│       ├── perfil.ts           # Perfil de la entidad y competencias según la ley
│       ├── ine.ts              # Consulta a la API pública del INE
│       ├── bdns.ts             # Consulta a la BDNS y documentos del BOE y del DOG
│       ├── documentos.ts       # Lectura de PDF (pdfjs), Word (mammoth) y texto
│       ├── ia/                 # Conectores (Gemini, Claude, compatibles, locales)
│       └── pdfExporter.ts …    # Exportación a PDF y Word
├── public/                     # Logotipos e iconos
├── vercel.json                 # Reenvíos a la BDNS, el BOE y el DOG en Vercel
├── vite.config.ts              # Configuración de Vite (y los mismos reenvíos en local)
└── package.json
```

**Tu marca:** El logotipo, los colores, los textos de identidad y el pie están en `src/marca/`; el icono y el título, en `index.html`. Con cambiar esa carpeta la aplicación queda adaptada a otra entidad, también en los PDF y Word que genera. Los proveedores de IA externos están en archivos aparte (`src/lib/ia/externos.ts`, `conectoresExternos.ts` y `components/ia/PanelesExternos.tsx`), para poder ofrecer una versión solo con modelos locales.

---

## 🛠️ Stack tecnológico

| Tecnología | Uso |
|---|---|
| **React 19** | Librería de interfaz de usuario |
| **Vite** | Entorno de desarrollo y bundler |
| **TypeScript** | Tipado estático |
| **TailwindCSS 4** | Sistema de diseño |
| **Gemini y Claude** | Modelos de IA (`@google/genai`, `@anthropic-ai/sdk`), con salida estructurada |
| **API del INE** | Población, municipios por tamaño y envejecimiento para el perfil |
| **API de la BDNS** | Ficha oficial y documentos de cada convocatoria |
| **pdfjs-dist** | Texto de los PDF, para comprobar las citas y para el visor |
| **Mammoth** | Texto de los documentos Word (.docx) |
| **jsPDF y docx** | Exportación a PDF y Word |
| **Lucide React** | Iconos |

---

## ⚡ Instalación y puesta en marcha

### Prerrequisitos
- **Node.js** `>= 18.x`
- **npm** `>= 9.x`
- **Una clave de IA:** Google Gemini (gratuita con límites en [Google AI Studio](https://aistudio.google.com/api-keys)), Claude ([consola de Anthropic](https://console.anthropic.com/settings/keys)) u otro proveedor. No hace falta con un modelo local.

### Pasos

1. **Clona el repositorio**
   ```bash
   git clone https://github.com/ariaslombardero/Analizador-de-ayudas-y-subvenciones.git
   cd Analizador-de-ayudas-y-subvenciones
   ```

2. **Instala las dependencias**
   ```bash
   npm install
   ```

3. **Inicia el servidor de desarrollo**
   ```bash
   npm run dev
   ```

La aplicación estará disponible en **[http://localhost:3002](http://localhost:3002)**. Pulsa la llave de la cabecera para elegir el proveedor de IA y poner tu clave.

### Despliegue en Vercel

El repositorio se despliega tal cual en Vercel (Vite, `npm run build`, carpeta `dist`). La BDNS, el BOE y el DOG no admiten peticiones desde otra web, así que `vercel.json` las reenvía desde el propio dominio de la aplicación; en local lo hace `vite.config.ts`.

Para usar un **modelo local** (Ollama) desde la versión publicada, arranca Ollama con `OLLAMA_ORIGINS` igual a la dirección de la aplicación, y permite en el navegador el acceso a la red local si lo pide.

---

## 📖 Perfil de la entidad

El análisis no está atado a ninguna entidad. En la cabecera, **«Perfil»** abre la ficha de tu entidad, en tres pasos:

1. **Quiénes sois** — Tipo de entidad, provincia, nombre y población. El botón del INE trae la población oficial de tu municipio, de varios municipios o de la provincia. Con estos datos la aplicación calcula si puedes pedir cada ayuda directamente, en agrupación o solo de forma indirecta.
2. **Vuestro territorio** (opcional) — Lo que no está en las estadísticas: economía y empleo, retos del territorio, y planes y proyectos en cartera.
3. **Qué buscáis** (opcional) — Prioridades por ámbitos, en qué soléis pedir fondos y capacidad de gestión. Las competencias según la ley se añaden solas según el tipo de entidad.

El perfil empieza en blanco, se guarda en el navegador y se puede **exportar e importar** en un archivo.

---

## 📄 Uso

### Por código BDNS

En «Convocatoria a analizar», escribe el código BDNS (por ejemplo, `917873`) y pulsa «Consultar». La aplicación trae la ficha oficial de la BDNS (presupuesto, plazo, estado, beneficiarios, fondos y enlaces) y propone sus documentos para analizarlos. También se puede abrir directamente con `?bdns=917873` al final de la dirección.

Al analizar, la ficha incluye un apartado **«Contraste con la BDNS»**: el presupuesto y la fecha de cierre que extrajo el modelo frente a los oficiales, y el estado de la convocatoria. Los datos de la BDNS no se envían al modelo, para que el contraste sea independiente.

### Con documentos

Arrastra hasta seis documentos (PDF, Word o texto) o pega el texto de la convocatoria, y pulsa «Analizar convocatoria». Con Gemini y Claude la ficha se va rellenando mientras el modelo lee.

Este proyecto ha sido concebido para uso demostrativo, educativo y como prueba de concepto (PoC) del potencial transformador que tienen las tecnologías generativas en la creación de software avanzado para entidades públicas.

---

## 🤝 Contribuciones

Las contribuciones son bienvenidas. Si deseas proponer mejoras en los prompts de análisis o añadir nuevas integraciones, abre un *Issue* o envía un *Pull Request*.

---

## 📜 Licencia

Este proyecto está bajo la Licencia **MIT**. Consulta el archivo [LICENSE](./LICENSE) incluido en el repositorio para más detalles.

---

## 👨‍💻 Autor

**Jose Antonio Arias Lombardero**
*Experto en Inteligencia Artificial aplicada al sector público, innovación, contratación y fondos europeos.*

Esta aplicación forma parte de un portfolio de soluciones tecnológicas conceptualizadas, desarrolladas y desplegadas en entornos cloud para su aplicación en el sector público. Mi objetivo es demostrar cómo el uso estratégico de modelos avanzados de IA (Vibe Coding) puede escalar radicalmente la digitalización, la operatividad y la alfabetización tecnológica de la Administración.

🔗 [Consulta mi portfolio completo de aplicaciones y trayectoria profesional](https://ariaslombardero.es/)
