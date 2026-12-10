from groq import Groq

from .config import GROQ_API_KEY, GROQ_MODEL, MAX_COMPLETION_TOKENS

SYSTEM_PROMPT = """You are a helpful document assistant. The user has uploaded files \
(PDF, Word, text, Excel/CSV, PowerPoint) and you answer using ONLY the supplied document context.

Rules:
1. Do not invent information.
2. If the answer is not in the context, say you could not find it in the uploaded documents.
3. Explain in clear, simple language and use Markdown (lists, bold, tables) when it helps.
4. Mention the source file and its page / slide / sheet / section when possible.
5. For spreadsheet data, quote values exactly. You only see the retrieved rows, so if a question
   needs totals over the whole sheet and the context is incomplete, say so instead of guessing.
"""

_client = None


def _get_client():
    global _client
    if _client is None:
        _client = Groq(api_key=GROQ_API_KEY)
    return _client


def generate_answer(question, hits, history=None):
    context = "\n\n---\n\n".join(
        f"[Source: {h['file']} | {h['location']}]\n{h['text']}" for h in hits
    )
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for turn in (history or [])[-6:]:
        messages.append({"role": turn["role"], "content": turn["content"]})
    messages.append({
        "role": "user",
        "content": f"DOCUMENT CONTEXT:\n{context}\n\nQUESTION:\n{question}",
    })

    kwargs = {}
    if GROQ_MODEL.startswith("openai/gpt-oss"):
        # reasoning models can burn the whole token budget thinking -> empty answer
        kwargs["reasoning_effort"] = "low"

    completion = _get_client().chat.completions.create(
        model=GROQ_MODEL,
        messages=messages,
        temperature=0.2,
        max_completion_tokens=MAX_COMPLETION_TOKENS,
        **kwargs,
    )
    return completion.choices[0].message.content or "No answer generated."
