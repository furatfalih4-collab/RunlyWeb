# Runly Free inference

Deploy this separately from the account server into a dedicated Runly-owned Modal workspace. The only web route is `POST /v1/chat/completions`. Modal verifies the [proxy token](https://modal.com/docs/guide/webhook-proxy-auth) before invoking the CPU gateway. GPU workers run vLLM on loopback with outbound networking blocked. The image build downloads two pinned Apache-2.0 checkpoints from Hugging Face. No frontier API credentials are used.

| Account server `RUNLY_FREE_MODEL` | Behavior |
| --- | --- |
| `runly-auto` | Requests with tools, fenced code or programming keywords use Coder. Other requests use Chat. |
| `Qwen/Qwen2.5-7B-Instruct` | Always use [Chat](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct). |
| `Qwen/Qwen2.5-Coder-7B-Instruct` | Always use [Coder](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct). |

Use the same URL for all three settings. Restart the account server after changing the model. The public selection stays `free`. The account server enforces plan eligibility. Keep the token out of all clients.

## Local checks

From this directory in a Python 3.12 virtual environment, run these commands. Tests stub GPU calls.

```sh
python -m pip install -r requirements.txt
python -m unittest -v
node --check smoke.mjs
```

## Operator rollout

1. Set a workspace budget before deploying. Builds, storage and GPU runtime can incur costs. Run `modal setup`, check the workspace and environment, then run `modal deploy serve.py`. The first build fetches about 30 GB of weights.
2. Create a dedicated Modal proxy token. In a secure shell export `RUNLY_FREE_BASE_URL` as the printed HTTPS gateway URL with `/v1` appended and `RUNLY_FREE_API_KEY` as the token ID and secret joined by a period. Use the proxy token only, never the Modal CLI credential.
3. With the account site's npm dependencies installed, run `node smoke.mjs`. This checks unauthenticated rejection and starts both GPU pools to verify real model IDs and exact streamed usage. Check a tool round trip in staging. Confirm that the [Hermes parser](https://docs.vllm.ai/en/v0.21.0/features/tool_calling/) returns usable function arguments.
4. Configure those two secrets server-side along with `RUNLY_FREE_MODEL=runly-auto` and `RUNLY_FREE_CONTEXT_TOKENS=32768`. Set positive verified USD rates for `RUNLY_FREE_INPUT_PER_MILLION_USD` and `RUNLY_FREE_OUTPUT_PER_MILLION_USD`. Prefix caching is disabled. Use the same input rate for `RUNLY_FREE_CACHED_INPUT_PER_MILLION_USD`. vLLM reports exact token counts. Token tariffs are internal allocations and GPU invoices depend on runtime. Auto mode uses one shared tariff for both pools.
5. Only after verification set `RUNLY_FREE_INFERENCE_VERIFIED=true` and restart the account server. Check that a Free account can use Free and cannot select a paid model. Confirm that interrupted streams without terminal usage are recorded as unknown. To disable, reset the flag to false and restart. Revoke the proxy token and stop the Modal app to decommission it.

## Capacity

Each model [scales independently](https://modal.com/docs/guide/scale) from zero to two L4 containers, at most four GPUs overall. The target is two concurrent requests per worker with four allowed. The idle window is 60 seconds. Watch cold starts, queue time and GPU memory in the Modal dashboard. Check that idle worker counts return to zero without scheduled warmup traffic. Modal [limits web requests to 150 seconds](https://modal.com/docs/guide/webhook-timeouts). Test long requests under load before enabling production traffic. Requests that time out or exceed the 32,768-token combined context can fail. There is no retry against another model.
