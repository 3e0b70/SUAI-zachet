import json
import os
import unittest
from unittest.mock import patch

import httpx
from openai import OpenAI

from zachet_back import app


NOTE = "Вода замерзает при 0 °C при нормальном атмосферном давлении."
QUESTION = {
    "question": "При какой температуре замерзает вода при нормальном давлении?",
    "answers": ["0 °C", "10 °C", "50 °C", "100 °C"],
    "correct_answer": 0,
    "explanation": "В конспекте указано, что вода замерзает при 0 °C.",
}


class GenerateQuizTests(unittest.TestCase):
    def setUp(self):
        self.browser = app.test_client()
        self.upstream_status = 200
        self.finish_reason = "stop"
        self.kimi_content = json.dumps({"questions": [QUESTION]}, ensure_ascii=False)
        self.requests = []
        transport = httpx.MockTransport(self.reply)

        def sdk(**kwargs):
            return OpenAI(http_client=httpx.Client(transport=transport), **kwargs)

        sdk_patch = patch("zachet_back.OpenAI", side_effect=sdk)
        key_patch = patch.dict(os.environ, {"MOONSHOT_API_KEY": "test-key"})
        self.addCleanup(sdk_patch.stop)
        self.addCleanup(key_patch.stop)
        sdk_patch.start()
        key_patch.start()

    def reply(self, request):
        self.requests.append(request)
        if self.upstream_status != 200:
            return httpx.Response(self.upstream_status, json={"error": {"message": "internal details"}})
        return httpx.Response(200, json={
            "id": "test-completion",
            "object": "chat.completion",
            "created": 1,
            "model": "kimi-k3.1-pro",
            "choices": [{
                "index": 0,
                "finish_reason": self.finish_reason,
                "message": {"role": "assistant", "content": self.kimi_content},
            }],
        })

    def generate(self, text=NOTE):
        return self.browser.post("/api/tests/generate", json={"text": text})

    def test_sends_note_to_kimi_and_returns_quiz(self):
        response = self.generate()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json, {"questions": [QUESTION]})
        request, = self.requests
        self.assertEqual(str(request.url), "https://api.moonshot.ai/v1/chat/completions")
        self.assertEqual(request.headers["Authorization"], "Bearer test-key")
        payload = json.loads(request.content)
        self.assertEqual(payload["model"], "kimi-k3.1-pro")
        self.assertEqual(payload["response_format"], {"type": "json_object"})
        self.assertEqual(payload["messages"][-1], {"role": "user", "content": NOTE})

    def test_empty_note_and_oversize_body_are_rejected_without_using_api(self):
        self.assertEqual(self.generate(" ").status_code, 400)
        self.assertEqual(self.generate("А" * 20_001).status_code, 400)
        self.assertEqual(self.generate("x" * (512 * 1024)).status_code, 413)
        self.assertEqual(self.requests, [])

    def test_missing_platform_key_does_not_use_coding_key(self):
        with patch.dict(os.environ, {"MOONSHOT_API_KEY": "", "KIMI_API_KEY": "coding-key"}):
            self.assertEqual(self.generate().status_code, 503)
        self.assertEqual(self.requests, [])

    def test_kimi_can_signal_insufficient_material(self):
        self.kimi_content = '{"questions":[]}'
        self.assertEqual(self.generate().status_code, 422)

    def test_invalid_quiz_is_rejected(self):
        for question in [
            {**QUESTION, "answers": ["0 °C", "0 °c", "50 °C", "100 °C"]},
            {**QUESTION, "correct_answer": "0"},
            {**QUESTION, "explanation": " "},
        ]:
            with self.subTest(question=question):
                self.kimi_content = json.dumps({"questions": [question]}, ensure_ascii=False)
                self.assertEqual(self.generate().status_code, 502)
        self.kimi_content = "invalid JSON"
        self.assertEqual(self.generate().status_code, 502)

    def test_incomplete_response_is_rejected(self):
        self.finish_reason = "length"
        self.assertEqual(self.generate().status_code, 502)

    def test_api_access_error_does_not_expose_provider_details(self):
        self.upstream_status = 401
        response = self.generate()
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("internal details", response.json["error"])
        self.assertEqual(len(self.requests), 1)


if __name__ == "__main__":
    unittest.main()
