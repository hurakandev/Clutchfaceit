import sys

sys.path.insert(0, "bot")
import main  # noqa: E402

print("integrated:", main.INTEGRATED)
print("backend:", main.BACKEND_URL)
print("service key set:", bool(main.SERVICE_KEY))
print("support url:", main.SUPPORT_URL)
print("token set:", bool(main.BOT_TOKEN))
