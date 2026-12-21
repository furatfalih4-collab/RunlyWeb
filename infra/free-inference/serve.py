"""Runly Free. Only the CPU gateway is reachable over HTTPS."""

import re
import subprocess
import time

import modal

app = modal.App("runly-free")
CHAT = "Qwen/Qwen2.5-7B-Instruct"
CODE = "Qwen/Qwen2.5-Coder-7B-Instruct"
REVISIONS = {
    CHAT: "a09a35458c702b33eeacc393d103063234e8bc28",
    CODE: "c03e6d358207e414f1eca0bb1891e29f1db0e242",
}
CONTEXT = 32768
LOCAL_URL = "http://127.0.0.1:8000"


def route(body):
    """Select a private GPU pool without sending the prompt to a classifier."""
    model = body.get("model")
    if model in REVISIONS:
        return model
    if model != "runly-auto":
        raise ValueError("Unknown Free model")
    if body.get("tools"):
        return CODE
    prompt = next((m["content"] for m in reversed(body["messages"]) if m["role"] == "user"), "")
    code = r"```|\b(code|coding|debug|refactor|implement|python|typescript|javascript|sql|api|stacktrace|repository)\b"
    return CODE if re.search(code, prompt, re.I) else CHAT


def download(revisions):
    from huggingface_hub import snapshot_download

    for name, revision in revisions.items():
        snapshot_download(
            repo_id=name, revision=revision, local_dir=f"/models/{name}",
            allow_patterns=["*.json", "*.safetensors", "*.txt", "*.jinja", "LICENSE"],
        )


gpu_image = (
    modal.Image.from_registry("nvidia/cuda:12.9.0-devel-ubuntu22.04", add_python="3.12")
    .entrypoint([])
    .uv_pip_install("vllm==0.21.0", "transformers==5.8.1", "httpx==0.28.1")
    .run_function(download, args=(REVISIONS,))
    .env({"HF_HUB_OFFLINE": "1", "VLLM_NO_USAGE_STATS": "1"})
)


@app.cls(
    image=gpu_image, gpu="L4", min_containers=0, buffer_containers=0,
    max_containers=2, scaledown_window=60, startup_timeout=120,
    timeout=140, retries=0, block_network=True,
)
@modal.concurrent(max_inputs=4, target_inputs=2)
class Worker:
    # Each distinct value gets its own autoscaling pool.
    model: str = modal.parameter()

    @modal.enter()
    def start(self):
        import httpx

        if self.model not in REVISIONS:
            raise ValueError("Unknown Free model")
        self.server = subprocess.Popen([
            "vllm", "serve", f"/models/{self.model}", "--served-model-name", self.model,
            "--host", "127.0.0.1", "--port", "8000", "--load-format", "safetensors",
            "--max-model-len", str(CONTEXT), "--max-num-seqs", "4", "--enforce-eager",
            "--enable-auto-tool-choice", "--tool-call-parser", "hermes",
            "--no-enable-prefix-caching", "--no-enable-log-requests",
        ])
        with httpx.Client(trust_env=False, timeout=1) as client:
            while self.server.poll() is None:
                try:
                    if client.get(f"{LOCAL_URL}/health").is_success:
                        return
                except httpx.TransportError:
                    pass
                time.sleep(0.5)
        raise RuntimeError("vLLM exited at startup")

    @modal.method()
    async def stream(self, body):
        import httpx

        async with httpx.AsyncClient(trust_env=False, timeout=135) as client:
            async with client.stream("POST", f"{LOCAL_URL}/v1/chat/completions", json=body) as response:
                response.raise_for_status()
                async for chunk in response.aiter_bytes():
                    yield chunk


def prepare(body):
    # Permit only the text + tool request shape sent by server/providers.ts.
    allowed = {"model", "messages", "max_tokens", "tools", "stream", "stream_options"}
    if not isinstance(body, dict) or body.keys() - allowed:
        raise ValueError
    if body.get("stream") is not True or body.get("stream_options") != {"include_usage": True}:
        raise ValueError
    if type(body.get("max_tokens")) is not int or not 0 < body["max_tokens"] < CONTEXT:
        raise ValueError
    messages = body.get("messages")
    if not isinstance(messages, list) or not messages:
        raise ValueError
    for message in messages:
        if not isinstance(message, dict) or message.get("role") not in ("system", "assistant", "tool", "user"):
            raise ValueError
        if not isinstance(message.get("content"), str):
            raise ValueError
    return {**body, "model": route(body)}


@app.function(
    image=modal.Image.debian_slim(python_version="3.12").pip_install("fastapi==0.115.12"),
    min_containers=0, max_containers=2, scaledown_window=60, timeout=145,
)
@modal.concurrent(max_inputs=16)
@modal.asgi_app(requires_proxy_auth=True)
def gateway():
    from fastapi import FastAPI, HTTPException, Request
    from fastapi.responses import StreamingResponse

    api = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @api.post("/v1/chat/completions")
    async def completions(request: Request):
        try:
            body = prepare(await request.json())
        except (ValueError, TypeError, KeyError):
            raise HTTPException(400, "Invalid Free inference request") from None
        # Preserve vLLM's SSE frames, including tool deltas and final usage.
        stream = Worker(model=body["model"]).stream.remote_gen.aio(body)
        return StreamingResponse(stream, media_type="text/event-stream")

    return api
