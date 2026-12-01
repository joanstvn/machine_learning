import os
from pathlib import Path
import telebot


def load_env(env_path: Path) -> None:
    """Load key=value pairs from a .env file into os.environ if unset."""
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
TOKEN = os.getenv('TELEGRAM_BOT_TOKEN', 'TU_TOKEN_AQUI')
bot = telebot.TeleBot(TOKEN)


# Manejador para los comandos /start y /help
@bot.message_handler(commands=['start', 'help'])
def enviar_bienvenida(message):
    bot.reply_to(
        message,
        "¡Hola! Soy tu nuevo chatbot básico programado en Python. ¿En qué puedo ayudarte hoy?",
    )


# Manejador para cualquier otro mensaje de texto que no sea un comando
@bot.message_handler(func=lambda message: True)
def responder_texto(message):
    texto_recibido = message.text
    respuesta = f"Dijiste: '{texto_recibido}'. ¡Mensaje recibido con éxito!"
    bot.reply_to(message, respuesta)


if __name__ == '__main__':
    if TOKEN == 'TU_TOKEN_AQUI':
        print("Error: configura tu token en la variable TELEGRAM_BOT_TOKEN o en bot.py")
        raise SystemExit(1)
    print("Iniciando el bot...")
    # Mantiene el script ejecutándose a la escucha de nuevos mensajes
    bot.infinity_polling()
