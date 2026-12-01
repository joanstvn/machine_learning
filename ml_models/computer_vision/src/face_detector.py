"""Detección de rostros con OpenCV y Haar Cascade.

Implementación modular basada en notebooks/main.ipynb:
- Carga del clasificador haarcascade_frontalface_default.xml
- Conversión a escala de grises (COLOR_BGR2GRAY)
- Detección con detectMultiScale(scaleFactor=1.1, minNeighbors=5, minSize=(40, 40))
- Dibujo de Bounding Boxes en verde (0, 255, 0)
- Soporte para imagen estática y captura de video en tiempo real (VideoCapture)
"""

from __future__ import annotations

import argparse
from pathlib import Path

import cv2

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_CASCADE = BASE_DIR / "models" / "haarcascade_frontalface_default.xml"
DEFAULT_IMAGE = BASE_DIR / "assets" / "faces.webp"


def load_face_cascade(cascade_path: Path = DEFAULT_CASCADE) -> cv2.CascadeClassifier:
    """Carga y valida el clasificador Haar Cascade frontal."""
    face_cascade = cv2.CascadeClassifier(str(cascade_path))
    if face_cascade.empty():
        raise RuntimeError(f"Error al cargar el clasificador de rostros: {cascade_path}")
    return face_cascade


def detect_bounding_box(frame, face_cascade: cv2.CascadeClassifier):
    """Convierte a escala de grises, detecta rostros y dibuja cajas delimitadoras."""
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    faces = face_cascade.detectMultiScale(
        gray,
        scaleFactor=1.1,
        minNeighbors=5,
        minSize=(40, 40),
    )
    for (x, y, w, h) in faces:
        cv2.rectangle(frame, (x, y), (x + w, y + h), (0, 255, 0), 2)
    return faces


def run_image_detection(image_path: Path, cascade_path: Path) -> None:
    """Ejecuta la detección de rostros sobre una imagen y la muestra con Matplotlib."""
    import matplotlib.pyplot as plt

    image = cv2.imread(str(image_path))
    if image is None:
        raise FileNotFoundError(f"No se pudo leer la imagen: {image_path}")

    face_cascade = load_face_cascade(cascade_path)
    faces = detect_bounding_box(image, face_cascade)
    print(f"Dimensiones de la imagen: {image.shape}")
    print(f"Rostros detectados: {len(faces)}")

    img_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    plt.figure(figsize=(20, 10))
    plt.imshow(img_rgb)
    plt.axis("off")
    plt.show()


def run_camera_detection(cascade_path: Path, camera_index: int = 0) -> None:
    """Ejecuta la detección de rostros en tiempo real desde la cámara web."""
    face_cascade = load_face_cascade(cascade_path)
    video_capture = cv2.VideoCapture(camera_index)
    if not video_capture.isOpened():
        raise RuntimeError("No se pudo acceder a la cámara del PC.")

    try:
        while True:
            result, video_frame = video_capture.read()
            if not result:
                break

            detect_bounding_box(video_frame, face_cascade)
            cv2.imshow("Detector de rostros:", video_frame)

            if cv2.waitKey(1) & 0xFF == ord("q"):
                break
    finally:
        video_capture.release()
        cv2.destroyAllWindows()


def main() -> None:
    parser = argparse.ArgumentParser(description="Detección de rostros con OpenCV.")
    parser.add_argument(
        "--mode",
        choices=["image", "camera"],
        default="image",
        help="Modo de ejecución: imagen estática o cámara en tiempo real.",
    )
    parser.add_argument("--image", type=Path, default=DEFAULT_IMAGE, help="Ruta de la imagen.")
    parser.add_argument("--cascade", type=Path, default=DEFAULT_CASCADE, help="Ruta del XML Haar Cascade.")
    parser.add_argument("--camera-index", type=int, default=0, help="Índice de la cámara.")
    args = parser.parse_args()

    if args.mode == "camera":
        run_camera_detection(args.cascade, args.camera_index)
    else:
        run_image_detection(args.image, args.cascade)


if __name__ == "__main__":
    main()
