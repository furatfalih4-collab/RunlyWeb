import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import serve


BODY = {
    "model": "runly-auto",
    "messages": [{"role": "user", "content": "Translate good morning into Arabic."}],
    "max_tokens": 256,
    "stream": True,
    "stream_options": {"include_usage": True},
}
URL = "/v1/chat/completions"


class FreeInferenceTest(unittest.TestCase):
    def setUp(self):
        # Tests the ASGI application behind Modal's proxy with no cloud calls.
        self.client = TestClient(serve.gateway.get_raw_f()())

    def test_routing(self):
        self.assertEqual(serve.prepare(BODY)["model"], serve.CHAT)
        code = {"role": "user", "content": "Debug the Python script"}
        self.assertEqual(serve.prepare(dict(BODY, messages=[code]))["model"], serve.CODE)
        self.assertEqual(serve.prepare(dict(BODY, tools=[{"type": "function"}]))["model"], serve.CODE)
        for model in serve.REVISIONS:
            self.assertEqual(serve.prepare(dict(BODY, model=model))["model"], model)

    @patch("serve.Worker")
    def test_rejects_before_gpu_start(self, worker):
        for changes in (
            {"model": "gpt-6-luna"}, {"model": "../model"}, {"messages": []},
            {"stream": False}, {"stream_options": {}}, {"max_tokens": 32768},
            {"max_tokens": True}, {"chat_template": "untrusted"}, {"n": 2},
        ):
            response = self.client.post(URL, json={**BODY, **changes})
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.get("/v1/models").status_code, 404)
        worker.assert_not_called()

    @patch("serve.Worker")
    def test_stream_is_unchanged(self, worker):
        frames = [
            b'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"id"}]}}]}\n\n',
            b'data: {"id":"test","choices":[],"usage":{"prompt_tokens":31,"completion_tokens":8}}\n\n',
            b"data: [DONE]\n\n",
        ]

        async def stream(body):
            self.assertEqual(body, dict(BODY, model=serve.CHAT))
            for frame in frames:
                yield frame

        worker.return_value.stream.remote_gen.aio = stream
        response = self.client.post(URL, json=BODY)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.headers["content-type"].startswith("text/event-stream"))
        self.assertEqual(response.content, b"".join(frames))
        worker.assert_called_once_with(model=serve.CHAT)


if __name__ == "__main__":
    unittest.main()
