import unittest

import main
from main import command_name, command_reply, keyboard_for, menu_button_payload


class BotCommandTests(unittest.TestCase):
    def test_command_name(self):
        self.assertEqual(command_name('/start'), 'start')
        self.assertEqual(command_name('/help@ExampleBot'), 'help')
        self.assertEqual(command_name('  /contact details'), 'contact')
        self.assertIsNone(command_name('hello'))

    def test_known_commands(self):
        self.assertIn('/help', command_reply('start'))
        self.assertIn('/contact', command_reply('help'))

        # Ответ /contact зависит от SUPPORT_URL — проверяем оба варианта независимо от окружения.
        original = main.SUPPORT_URL
        try:
            main.SUPPORT_URL = ''
            self.assertIn('не настроены', command_reply('contact').lower())
            main.SUPPORT_URL = 'https://clutch.gg/support'
            self.assertIn('https://clutch.gg/support', command_reply('contact'))
        finally:
            main.SUPPORT_URL = original

    def test_app_command_with_and_without_webapp_url(self):
        original = main.WEBAPP_URL
        try:
            main.WEBAPP_URL = 'https://clutch.gg'
            self.assertIn('Открыть приложение', command_reply('app'))
            main.WEBAPP_URL = 'http://localhost:5173'
            self.assertIn('https://', command_reply('app'))
            main.WEBAPP_URL = ''
            self.assertIn('BOT_WEBAPP_URL', command_reply('app'))
        finally:
            main.WEBAPP_URL = original

    def test_commands_menu_contains_app(self):
        names = [name for name, _ in main.COMMANDS]
        self.assertIn('app', names)
        self.assertIn('diag', names)

    def test_diagnostics(self):
        text = main.diagnostics()
        self.assertIn('режим:', text)
        self.assertIn('Mini App:', text)

    def test_unknown_command(self):
        self.assertIn('Неизвестная команда', command_reply('unknown'))


class KeyboardTests(unittest.TestCase):
    def test_callback_and_url_buttons(self):
        markup = keyboard_for(
            [
                [
                    {'text': 'Принять', 'action': 'accept:m1'},
                    {'text': 'Сайт', 'action': 'url:https://clutch.gg'},
                ]
            ]
        )
        row = markup['inline_keyboard'][0]
        self.assertEqual(row[0]['callback_data'], 'accept:m1')
        self.assertEqual(row[1]['url'], 'https://clutch.gg')

    def test_empty_buttons(self):
        self.assertIsNone(keyboard_for([]))

    def test_webapp_buttons(self):
        # https → кнопка запуска Mini App, http → обычная ссылка.
        markup = keyboard_for(
            [
                [{'text': 'Открыть', 'action': 'web_app:https://clutch.gg'}],
                [{'text': 'Плохой', 'action': 'web_app:http://localhost:5173'}],
            ]
        )
        rows = markup['inline_keyboard']
        self.assertEqual(rows[0][0]['web_app'], {'url': 'https://clutch.gg'})
        self.assertEqual(rows[1][0]['url'], 'http://localhost:5173')

    def test_open_action_uses_webapp_url(self):
        original = main.WEBAPP_URL
        try:
            main.WEBAPP_URL = 'https://clutch.gg'
            markup = keyboard_for([[{'text': 'Открыть CLUTCH.GG', 'action': 'open'}]])
            self.assertEqual(markup['inline_keyboard'][0][0]['web_app'], {'url': 'https://clutch.gg'})
        finally:
            main.WEBAPP_URL = original

    def test_menu_button_payload(self):
        self.assertEqual(
            menu_button_payload('https://clutch.gg'),
            {'type': 'web_app', 'text': 'CLUTCH.GG', 'web_app': {'url': 'https://clutch.gg'}},
        )
        self.assertEqual(menu_button_payload('http://localhost:5173'), {'type': 'default'})
        self.assertIsNone(menu_button_payload(''))


if __name__ == '__main__':
    unittest.main()