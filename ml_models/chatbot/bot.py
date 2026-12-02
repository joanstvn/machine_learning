import os
from pathlib import Path

import telebot


def load_env(env_path: Path) -> None:
    """Carga variables KEY=VALUE desde .env si aún no están definidas."""
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_env(Path(__file__).resolve().parent / '.env')

# Inicializa el bot con el token proporcionado por BotFather
TOKEN = os.getenv('TELEGRAM_BOT_TOKEN')
if not TOKEN:
    raise RuntimeError('No se encontró TELEGRAM_BOT_TOKEN en el archivo .env')

bot = telebot.TeleBot(TOKEN)

# Manejador para el comando /start
@bot.message_handler(commands=['start', 'help'])
def enviar_bienvenida(message):
    bot.reply_to(message, "¡Hola! Soy tu nuevo chatbot básico programado en Python. ¿En qué puedo ayudarte hoy?")

# Manejador para cualquier otro mensaje de texto que no sea un comando
@bot.message_handler(func=lambda message: True)
def responder_texto(message):
    texto_recibido = message.text
    respuesta = f"Dijiste: '{texto_recibido}'. ¡Mensaje recibido con éxito!"
    bot.reply_to(message, respuesta)

if __name__ == '__main__':
    print("Iniciando el bot...")
    try:
        # Confirma la conexión con Telegram antes de indicar que está activo.
        bot_info = bot.get_me()
        print(
            f"Bot activo: @{bot_info.username}. Esperando mensajes... "
            "(Ctrl+C para detener)",
            flush=True,
        )
        # Mantiene el script ejecutándose a la escucha de nuevos mensajes.
        bot.infinity_polling()
    except KeyboardInterrupt:
        print("\nBot detenido.", flush=True)
