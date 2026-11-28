import unittest

import main
from main import command_name, command_reply, keyboard_for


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


if __name__ == '__main__':
    unittest.main()