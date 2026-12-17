"""Unit tests for tools/python_tracer.py."""

import unittest
from python_tracer import trace_python_code


class TestPythonTracer(unittest.TestCase):
    def test_nested_loops(self) -> None:
        code = (
            "matrix = [[1, 2], [3, 4]]\n"
            "total = 0\n"
            "for row in matrix:\n"
            "    for val in row:\n"
            "        total += val\n"
            "print(total)\n"
        )
        res = trace_python_code(code)
        self.assertEqual(res["status"], "ok")
        self.assertFalse(res["truncated"])
        self.assertGreater(res["totalSteps"], 5)
        last_step = res["steps"][-1]
        self.assertEqual(last_step["stdout"].strip(), "10")

    def test_recursion_call_stack(self) -> None:
        code = (
            "def fact(n):\n"
            "    if n <= 1:\n"
            "        return 1\n"
            "    return n * fact(n - 1)\n"
            "ans = fact(3)\n"
        )
        res = trace_python_code(code)
        self.assertEqual(res["status"], "ok")
        max_depth = max(len(s["callStack"]) for s in res["steps"])
        self.assertGreaterEqual(max_depth, 4)  # <module> + fact(3) + fact(2) + fact(1)

    def test_infinite_loop_truncation(self) -> None:
        code = "x = 0\nwhile True:\n    x += 1\n"
        res = trace_python_code(code, max_steps=25)
        self.assertEqual(res["status"], "truncated")
        self.assertTrue(res["truncated"])
        self.assertEqual(res["totalSteps"], 25)

    def test_syntax_error(self) -> None:
        code = "def broken(:\n    pass\n"
        res = trace_python_code(code)
        self.assertEqual(res["status"], "error")
        self.assertEqual(res["error"]["type"], "SyntaxError")

    def test_runtime_exception(self) -> None:
        code = "a = 10\nb = 0\nc = a / b\n"
        res = trace_python_code(code)
        self.assertEqual(res["status"], "error")
        self.assertEqual(res["error"]["type"], "ZeroDivisionError")
        self.assertEqual(res["error"]["line"], 3)


if __name__ == "__main__":
    unittest.main()

