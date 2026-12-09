"""grsai 文本接口对上游瞬时错误的重试判断。"""
import unittest

from app.grsai import _chat_error_message, _is_transient_chat_error


class GrsaiRetryTest(unittest.TestCase):
    def test_rix_api_error_is_transient(self):
        body = '{"error":{"message":"openai api error, please try again","type":"rix_api_error"}}'
        self.assertTrue(_is_transient_chat_error(400, body))
        self.assertEqual(_chat_error_message(400, body), 'AI 服务暂时繁忙，请稍后重试')

    def test_server_error_is_transient(self):
        self.assertTrue(_is_transient_chat_error(502, "bad gateway"))

    def test_auth_error_is_not_transient(self):
        self.assertFalse(_is_transient_chat_error(401, '{"error":{"message":"invalid api key"}}'))


if __name__ == "__main__":
    unittest.main()
