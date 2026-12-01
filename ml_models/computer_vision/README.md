# Visión Artificial · Detección de Rostros con OpenCV

Proyecto de **Visión Artificial (Computer Vision)** enfocado en la detección de rostros humanos mediante **OpenCV** y el clasificador preentrenado **Haar Cascade** (`haarcascade_frontalface_default.xml`), tanto en Python como en una aplicación web lista para desplegar en **Vercel**.

## Estructura del proyecto

```text
computer_vision/
├── assets/
│   └── faces.webp                            # Imagen de prueba del cuaderno
├── models/
│   └── haarcascade_frontalface_default.xml   # Clasificador Haar Cascade frontal
├── notebooks/
│   └── main.ipynb                            # Cuaderno Jupyter original con teoría y práctica
├── src/
│   └── face_detector.py                      # Script Python modular (imagen y cámara)
├── api/
│   └── image-proxy.js                        # Función serverless de Vercel para cargar URLs sin CORS
├── frontend/                                 # Aplicación web estática para Vercel (HTML + CSS + JS)
│   ├── index.html
│   ├── css/
│   │   ├── tokens.css
│   │   ├── global.css
│   │   ├── layout.css
│   │   ├── components.css
│   │   └── vision.css
│   ├── js/
│   │   ├── detector.js
│   │   └── app.js
│   ├── assets/
│   │   └── faces.webp
│   └── models/
│       └── haarcascade_frontalface_default.xml
├── requirements.txt
├── vercel.json
└── README.md
```

## Uso en Python (local)

1. Crear y activar el entorno virtual (`venv`):

```bash
python3 -m venv venv
source venv/bin/activate
```

2. Instalar dependencias:

```bash
pip install -r requirements.txt
```

3. Ejecutar el cuaderno `notebooks/main.ipynb` o el script en `src/face_detector.py`:

```bash
# Detección sobre la imagen de prueba
python3 src/face_detector.py --mode image

# Detección en tiempo real con la cámara web (salir con tecla 'q')
python3 src/face_detector.py --mode camera
```

### Prueba local del frontend

```bash
python3 -m http.server 8080 --directory frontend
```

Luego abre `http://localhost:8080` en tu navegador.
