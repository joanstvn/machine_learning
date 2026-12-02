# Machine Learning · Proyecto SENA

Repositorio académico con ejercicios de carga de datos y varios proyectos de aprendizaje automático. Incluye notebooks de análisis, modelos predictivos y aplicaciones web desplegadas.

## Aplicaciones en línea

| Proyecto | Descripción | Aplicación |
| --- | --- | --- |
| Random Forest | Clasificación demostrativa de condiciones médicas con datos sintéticos y Streamlit. | [Abrir aplicación](https://r4ndomforest.streamlit.app/) |
| Regresión lineal | Estimación de precios de vivienda según su superficie. | [Abrir aplicación](https://linear-regression.up.railway.app/) |
| Visión por computador | Detección de rostros en imágenes desde una interfaz web. | [Abrir aplicación](https://comput3rvision.vercel.app/) |

## Estructura del repositorio

```text
machine_learning/
├── .gitignore
├── README.md
├── data_load/
│   ├── 1.load_excel.ipynb
│   ├── 2.load_csv.ipynb
│   ├── 3.load_api.ipynb
│   ├── 4.load_webscraping.ipynb
│   └── data/
│       ├── dataset_ventas.csv
│       └── dataset_ventas.xlsx
└── ml_models/
    ├── chatbot/
    │   ├── .gitignore
    │   ├── bot.py
    │   └── requirements.txt
    ├── computer_vision/
    │   ├── .gitignore
    │   ├── vercel.json
    │   ├── api/
    │   │   └── image-proxy.js
    │   ├── assets/
    │   │   └── faces.webp
    │   ├── frontend/
    │   │   ├── index.html
    │   │   ├── favicon.ico
    │   │   ├── assets/
    │   │   │   └── faces.webp
    │   │   ├── css/
    │   │   │   ├── components.css
    │   │   │   ├── global.css
    │   │   │   ├── layout.css
    │   │   │   ├── tokens.css
    │   │   │   └── vision.css
    │   │   ├── js/
    │   │   │   ├── app.js
    │   │   │   └── detector.js
    │   │   └── models/
    │   │       └── haarcascade_frontalface_default.xml
    │   ├── models/
    │   │   └── haarcascade_frontalface_default.xml
    │   ├── notebooks/
    │   │   └── main.ipynb
    │   ├── requirements.txt
    │   └── src/
    │       └── face_detector.py
    ├── linear_regression/
    │   ├── .gitignore
    │   ├── backend/
    │   │   ├── Dockerfile
    │   │   ├── Procfile
    │   │   ├── main.py
    │   │   ├── railway.json
    │   │   ├── train.py
    │   │   ├── requirements.txt
    │   │   └── model/
    │   │       └── linear_model.joblib
    │   └── frontend/
    │       ├── Dockerfile
    │       ├── Procfile
    │       ├── manage.py
    │       ├── railway.json
    │       ├── requirements.txt
    │       ├── config/
    │       │   ├── __init__.py
    │       │   ├── asgi.py
    │       │   ├── settings.py
    │       │   ├── urls.py
    │       │   └── wsgi.py
    │       ├── templates/
    │       │   └── frontend/
    │       │       └── index.html
    │       ├── static/
    │       │   └── frontend/
    │       │       ├── favicon.ico
    │       │       ├── css/
    │       │       │   ├── global.css
    │       │       │   ├── info-tile.css
    │       │       │   ├── layout.css
    │       │       │   ├── prediction.css
    │       │       │   ├── profile.css
    │       │       │   └── tokens.css
    │       │       └── js/
    │       │           └── prediction.js
    │       └── web/
    │           ├── __init__.py
    │           ├── apps.py
    │           ├── services.py
    │           ├── tests.py
    │           ├── urls.py
    │           └── views.py
    └── random_forest/
        ├── 1.Crear_dataset.py
        ├── 2.Entrenar_modelo.py
        ├── 3.Predecir_enfermedad.py
        ├── requirements.txt
        ├── data/
        │   └── dataset_medico_ampliado.csv
        └── models/
            └── modelo_random_forest_ampliado.pkl
```

El árbol muestra los archivos del repositorio; omite entornos virtuales, cachés y archivos locales ignorados, como el `.env` del bot.

## Contenido del repositorio

### Carga y exploración de datos

En [`data_load/`](data_load/) hay cuatro notebooks introductorios:

- [`1.load_excel.ipynb`](data_load/1.load_excel.ipynb): lectura y limpieza de archivos Excel.
- [`2.load_csv.ipynb`](data_load/2.load_csv.ipynb): lectura y exploración de datos CSV.
- [`3.load_api.ipynb`](data_load/3.load_api.ipynb): consulta de una API REST y procesamiento de respuestas JSON.
- [`4.load_webscraping.ipynb`](data_load/4.load_webscraping.ipynb): extracción de información web con scraping.
- [`data/`](data_load/data/): archivos de ventas utilizados en los ejercicios.

### Modelos y aplicaciones

- [`ml_models/random_forest/`](ml_models/random_forest/): generación de datos sintéticos, entrenamiento y aplicación Streamlit de un clasificador Random Forest.
- [`ml_models/linear_regression/`](ml_models/linear_regression/): API FastAPI para predicciones y frontend Django para estimar precios de vivienda.
- [`ml_models/computer_vision/`](ml_models/computer_vision/): detección de rostros con OpenCV y Haar Cascade, con frontend web y un notebook explicativo.
- [`ml_models/chatbot/`](ml_models/chatbot/): bot básico de Telegram que responde a mensajes y carga su token desde `.env`.

## Ejecución local

Cada aplicación Python tiene sus propias dependencias. Ejecuta los comandos desde la carpeta de cada proyecto y usa un entorno virtual para aislarlas.

### Random Forest

```bash
cd ml_models/random_forest
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
streamlit run 3.Predecir_enfermedad.py
```

### Regresión lineal

Inicia la API en una terminal:

```bash
cd ml_models/linear_regression/backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8001
```

En otra terminal, inicia el frontend:

```bash
cd ml_models/linear_regression/frontend
pip install -r requirements.txt
python manage.py runserver 8000
```

Abre `http://127.0.0.1:8000`. La documentación de la API está en `http://127.0.0.1:8001/docs`.

### Visión por computador

Para abrir el frontend web localmente:

```bash
cd ml_models/computer_vision
python3 -m http.server 8080 --directory frontend
```

Visita `http://localhost:8080`. Para el detector Python o el notebook, instala primero las dependencias con `pip install -r requirements.txt`.

### Bot de Telegram

```bash
cd ml_models/chatbot
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Crea un archivo `.env` en esa carpeta con el token de BotFather:

```env
TELEGRAM_BOT_TOKEN=tu_token_de_botfather
```

Después ejecuta `python bot.py`. El equipo donde corre el bot debe poder conectarse a `api.telegram.org` por HTTPS.

## Tecnologías

Python, Jupyter, pandas, NumPy, scikit-learn, Streamlit, FastAPI, Django, OpenCV, JavaScript, HTML y CSS. Las aplicaciones se despliegan en Streamlit Community Cloud, Railway y Vercel.

## Notas

- El clasificador Random Forest usa datos sintéticos y es solo demostrativo; no sirve para diagnosticar ni tratar enfermedades.
- El detector identifica la ubicación de rostros en imágenes; no identifica a las personas.

## Autor

- **Nombre:** Joan Stiven Rios Valderrama
- **Programa:** Análisis y Desarrollo de Software (ADSO)
- **Institución:** Servicio Nacional de Aprendizaje (SENA)
- **Número de ficha:** 3494620
