"""Проверка интеграции бота с платформой без сетевых вызовов (httpx.MockTransport)."""

import asyncio
import unittest

import httpx

import main


def run(coro):
    return asyncio.run(coro)


class BackendIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.original_http = main._http
        self.original_backend = main.BACKEND_URL
        self.original_key = main.SERVICE_KEY
        self.original_integrated = main.INTEGRATED
        self.original_webapp = main.WEBAPP_URL
        main.BACKEND_URL = 'http://backend.test'
        main.SERVICE_KEY = 'service-key'
        main.INTEGRATED = True
        main.WEBAPP_URL = 'https://clutch.gg'

        def handler(request: httpx.Request) -> httpx.Response:
            self.calls.append(
                {
                    'method': request.method,
                    'path': request.url.path,
                    'service_key': request.headers.get('x-service-key'),
                    'body': request.content.decode() if request.content else '',
                }
            )
            if request.url.path.endswith('/bot/outbox'):
                return httpx.Response(
                    200,
                    json={
                        'messages': [
                            {
                                'id': 'msg_1',
                                'telegramId': '42',
                                'text': 'МАТЧ НАЙДЕН',
                                'buttons': [[{'text': 'ПРИНЯТЬ', 'action': 'accept:m1'}]],
                            }
                        ]
                    },
                )
            return httpx.Response(200, json={'ok': True})

        main._http = httpx.AsyncClient(transport=httpx.MockTransport(handler))

    def tearDown(self):
        if main._http is not None:
            run(main._http.aclose())
        main._http = self.original_http
        main.BACKEND_URL = self.original_backend
        main.SERVICE_KEY = self.original_key
        main.INTEGRATED = self.original_integrated
        main.WEBAPP_URL = self.original_webapp

    def test_update_forwarded_to_backend(self):
        run(main.handle_update({'update_id': 1, 'message': {'text': '/start login_abc', 'from': {'id': 42}, 'chat': {'id': 42}}}))

        forwarded = [call for call in self.calls if call['path'].endswith('/bot/update')]
        self.assertEqual(len(forwarded), 1, 'апдейт должен уйти во внутренний API')
        self.assertEqual(forwarded[0]['service_key'], 'service-key')
        self.assertIn('login_abc', forwarded[0]['body'])
        self.assertFalse(
            [call for call in self.calls if 'api.telegram.org' in call['path']],
            'в integrated-режиме бот не отвечает сам',
        )

    def test_outbox_delivery_marks_sent(self):
        payload = run(main.backend_api('GET', '/bot/outbox?limit=5'))
        self.assertEqual(payload['messages'][0]['id'], 'msg_1')
        markup = main.keyboard_for(payload['messages'][0]['buttons'])
        self.assertEqual(markup['inline_keyboard'][0][0]['callback_data'], 'accept:m1')

        run(main.backend_api('POST', '/bot/outbox/msg_1/sent'))
        sent = [call for call in self.calls if call['path'].endswith('/bot/outbox/msg_1/sent')]
        self.assertEqual(len(sent), 1)
        self.assertEqual(sent[0]['method'], 'POST')

    def test_help_handled_locally_in_integrated_mode(self):
        self.calls.clear()
        run(main.handle_update({'update_id': 9, 'message': {'text': '/help', 'from': {'id': 7}, 'chat': {'id': 7}}}))
        backend = [call for call in self.calls if call['path'].startswith('/api/v1')]
        self.assertEqual(backend, [], '/help обрабатывает сам бот, а не платформа')
        telegram = [call for call in self.calls if 'sendMessage' in call['path']]
        self.assertEqual(len(telegram), 1)
        self.assertIn('/contact', telegram[0]['body'])

    def test_app_command_handled_locally(self):
        self.calls.clear()
        run(main.handle_update({'update_id': 10, 'message': {'text': '/app', 'from': {'id': 42}, 'chat': {'id': 42}}}))
        backend = [call for call in self.calls if call['path'].startswith('/api/v1')]
        self.assertEqual(backend, [], '/app отдаёт транспорт: кнопка Mini App из BOT_WEBAPP_URL')
        telegram = [call for call in self.calls if 'sendMessage' in call['path']]
        self.assertEqual(len(telegram), 1)
        self.assertIn('Открыть приложение', telegram[0]['body'])

    def test_diag_command_handled_locally(self):
        self.calls.clear()
        run(main.handle_update({'update_id': 11, 'message': {'text': '/diag', 'from': {'id': 42}, 'chat': {'id': 42}}}))
        telegram = [call for call in self.calls if 'sendMessage' in call['path']]
        self.assertEqual(len(telegram), 1)
        self.assertIn('диагностика', telegram[0]['body'])

    def test_standalone_mode_replies_locally(self):
        main.INTEGRATED = False
        self.calls.clear()
        run(
            main.handle_update(
                {'update_id': 2, 'message': {'text': '/help', 'from': {'id': 7}, 'chat': {'id': 7}}}
            )
        )
        backend_calls = [call for call in self.calls if call['path'].startswith('/api/v1')]
        self.assertEqual(backend_calls, [], 'без интеграции платформа не вызывается')
        telegram_calls = [call for call in self.calls if 'sendMessage' in call['path']]
        self.assertEqual(len(telegram_calls), 1, 'в standalone-режиме бот отвечает сам')
        self.assertIn('/help', telegram_calls[0]['body'])


if __name__ == '__main__':
    unittest.main()
