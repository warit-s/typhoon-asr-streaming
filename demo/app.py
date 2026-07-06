"""Gradio demo: Typhoon ASR Streaming.

Companion to the SLT 2026 demo paper "Typhoon ASR Streaming: Steerable Low-Latency
Thai Speech Recognition with Real-Time Shallow Fusion".

Two modes (Typhoon-playground style):
  * Realtime — stream from the microphone and watch the Thai transcript grow word by word
    as you speak (true cache-aware streaming, encoder cache carried across chunks).
  * Upload   — transcribe a file end to end.

Both support decode-time vocabulary steering (phrase boosting) with a custom term list, and
show live latency / real-time-factor metrics.

Run (pick a free GPU):
    CUDA_VISIBLE_DEVICES=0 python demo/app.py
"""

from __future__ import annotations

import gradio as gr

from asr_engine import StreamingASR, StreamingSession, MODELS, LATENCY_TO_CHUNK

ENGINE = StreamingASR()
PAPER_URL = "https://warit-s.github.io/typhoon-asr-streaming/"  # interactive demo / project page
LAT_CHOICES = [("1040 ms (most accurate)", 1040), ("480 ms", 480), ("80 ms (lowest latency)", 80)]
DEFAULT_MODEL = "typhoon-asr-streaming-115m"


def _metrics_md(algo_ms, first_token_s, rtf, audio_s) -> str:
    rtf_s = f"{rtf:.3f}" if rtf is not None else "…"
    ft = f"{first_token_s:.2f} s" if first_token_s is not None else "…"
    speed = f"{1.0 / rtf:.0f}× faster than real time" if (rtf and rtf > 0) else "…"
    return (
        f"| metric | value |\n|---|---|\n"
        f"| Algorithmic latency (look-ahead) | **{algo_ms} ms** |\n"
        f"| Time to first token (wall) | {ft} |\n"
        f"| Real-time factor | **{rtf_s}** ({speed}) |\n"
        f"| Audio so far | {audio_s:.1f} s |\n"
    )


# ---------- Upload (file) ----------
def run_stream(audio_path, model_key, latency_label, steering, terms, alpha):
    if not audio_path:
        yield "Please record or upload audio first.", ""
        return
    latency_ms = dict(LAT_CHOICES).get(latency_label, 1040)
    yield "_Loading model… (first run only)_", ""
    last = None
    for u in ENGINE.stream(audio_path, model_key, latency_ms, steering, terms or "", alpha):
        last = u
        yield u.text or "_…listening…_", _metrics_md(u.algo_latency_ms, u.first_token_s, u.rtf, u.audio_s)
    if last is not None:
        yield last.text or "_(no speech detected)_", _metrics_md(
            last.algo_latency_ms, last.first_token_s, last.rtf, last.audio_s)


def run_ab(audio_path, model_key, latency_label, terms, alpha):
    if not audio_path:
        return "Please record or upload audio first.", "", ""
    latency_ms = dict(LAT_CHOICES).get(latency_label, 1040)
    off = on = ""
    for u in ENGINE.stream(audio_path, model_key, latency_ms, False, "", alpha):
        off = u.text
    for u in ENGINE.stream(audio_path, model_key, latency_ms, True, terms or "", alpha):
        on = u.text
    note = ("Both passes use the **same model and latency**; only decode-time phrase boosting "
            "differs. Added terms surface when they are actually spoken, at the same latency.")
    return off or "_(no speech)_", on or "_(no speech)_", note


# ---------- Realtime (microphone, stateful streaming) ----------
def live_start(model_key, latency_label, steering, terms, alpha):
    latency_ms = dict(LAT_CHOICES).get(latency_label, 1040)
    sess = StreamingSession(ENGINE, model_key, latency_ms, steering, terms or "", alpha)
    return sess, "", "_Listening… speak now._"


def live_tick(new_chunk, sess):
    if sess is None or new_chunk is None:
        return sess, gr.update(), gr.update()
    sr, data = new_chunk
    text = sess.add_audio(sr, data)
    return sess, text or "_…listening…_", _metrics_md(sess.latency_ms, sess.first_token_s,
                                                       sess.rtf, sess.audio_s)


def live_stop(sess):
    if sess is None:
        return sess, gr.update(), gr.update()
    text = sess.finalize()
    return sess, text or "_(no speech detected)_", _metrics_md(
        sess.latency_ms, sess.first_token_s, sess.rtf, sess.audio_s)


ABOUT = """
## Typhoon ASR Streaming — steerable low-latency Thai ASR

Most open Thai speech models read the **whole** utterance before producing text, so they
cannot caption or power voice agents in real time. The popular *real-time* model is in fact
trained with full context and **collapses** when streamed (62.8% CER at 1040 ms look-ahead).

This system fixes both problems:

1. **Cache-aware recognition** — a streaming FastConformer-Transducer that keeps a usable
   character error rate at low latency (best model: **14.1% CER at 1040 ms**, a 4.5× error
   reduction over the streamed full-context baseline).
2. **Real-time shallow fusion** — a phrase-boosting tree (and optional *n*-gram language
   model) applied **inside** the streaming decoder, so you can steer the vocabulary toward
   names and domain terms at decode time, with **<3%** change in the real-time factor.

Released models (Hugging Face `typhoon-ai/…`): `typhoon-asr-streaming-115m`,
`typhoon-asr-streaming-nemotron-0.6b`, and their paired n-gram fusion LMs.
"""

# --- Typhoon brand (dark), from the official design system ---
VIOLET, LAVENDER, RUSSIAN_VIOLET, RHYTHM = "#726BDF", "#A77BE8", "#28204B", "#7C7399"

THEME = gr.themes.Base(
    primary_hue=gr.themes.Color(
        c50="#f3f2fd", c100="#e7e5fb", c200="#cdc9f6", c300="#b0aaf0", c400="#928ae8",
        c500=VIOLET, c600="#5b53c9", c700="#4a43a6", c800="#393485", c900=RUSSIAN_VIOLET,
        c950="#0a0624"),
    neutral_hue="slate",
    font=[gr.themes.GoogleFont("Inter"), "system-ui", "sans-serif"],
    font_mono=[gr.themes.GoogleFont("IBM Plex Mono"), "monospace"],
).set(
    # force a dark look (set base tokens, not just *_dark)
    body_background_fill="#0a0624",
    background_fill_primary="#15102e",
    background_fill_secondary="#1b1540",
    block_background_fill="#15102e",
    block_border_color="#2c2658",
    border_color_primary="#2c2658",
    block_label_text_color="#cdc9f6",
    block_title_text_color="#e6e3f5",
    body_text_color="#ece9f8",
    body_text_color_subdued="#9b95bf",
    input_background_fill="#1b1540",
    input_border_color="#2c2658",
    button_primary_background_fill=VIOLET,
    button_primary_background_fill_hover="#5b53c9",
    button_primary_text_color="#ffffff",
    button_secondary_background_fill="#241d4d",
    button_secondary_text_color="#cdc9f6",
    block_radius="14px",
)

CSS = """
@import url('https://fonts.googleapis.com/css2?family=Rubik:wght@600;700&display=swap');
.gradio-container { max-width: 1000px !important; margin: 0 auto !important; background:#0a0624; }
#tp-header { display:flex; align-items:center; gap:14px; padding:16px 22px;
  background: linear-gradient(100deg,#0a0624 0%,#241a52 70%,#3b2f74 100%);
  border:1px solid #2c2658; border-radius:16px; margin-bottom:16px; }
#tp-header .tp-mark { font-family:'Rubik',sans-serif; font-weight:700; font-size:21px;
  color:#fff; letter-spacing:.5px; }
#tp-header .tp-mark span { color:#A77BE8; }
#tp-header .tp-tag { color:#b9b3da; font-size:12.5px; margin-top:3px; }
#tp-header .tp-pill { margin-left:auto; background:rgba(167,123,232,.16); color:#cdb9f5;
  border:1px solid rgba(167,123,232,.35); padding:5px 12px; border-radius:999px; font-size:12px; }
.tp-rec .record, .tp-rec button[aria-label="Record"] { background:#726BDF !important; }
#tp-footer { text-align:center; color:#7C7399; font-size:12px; padding:14px 0 4px; margin-top:10px;
  border-top:1px solid #2c2658; }
#tp-footer a { color:#A77BE8; text-decoration:none; }
.tp-transcript textarea { font-size:16px !important; line-height:1.7 !important; color:#f3f1fb !important; }
"""

HEADER = """
<div id="tp-header">
  <div>
    <div class="tp-mark">TYPHOON <span>ASR</span></div>
    <div class="tp-tag">Streaming Thai speech recognition · real-time vocabulary steering</div>
  </div>
  <div class="tp-pill">cache-aware · low latency</div>
</div>
"""
FOOTER = (f'<div id="tp-footer">Powered by Typhoon · cache-aware streaming + shallow fusion · '
          f'<a href="{PAPER_URL}" target="_blank">opentyphoon.ai</a><br/>'
          f'© 2026 SCB DataX Co., Ltd. — research demo.</div>')


def _config_controls():
    """Shared configuration controls (returns the component handles)."""
    model_key = gr.Dropdown(list(MODELS), value=DEFAULT_MODEL, label="Model")
    latency = gr.Dropdown([c[0] for c in LAT_CHOICES], value=LAT_CHOICES[0][0], label="Latency")
    steering = gr.Checkbox(False, label="Vocabulary steering (phrase boosting)")
    terms = gr.Textbox(label="Custom terms (one per line or comma-separated)",
                       placeholder="เศรษฐกิจ\nธนาคารแห่งประเทศไทย\nNVIDIA", lines=3)
    alpha = gr.Slider(0.0, 2.0, value=1.0, step=0.1, label="Boosting strength (β)")
    return model_key, latency, steering, terms, alpha


def build():
    with gr.Blocks(title="Typhoon ASR — Streaming Thai", theme=THEME, css=CSS,
                   js="() => { document.querySelector('body').classList.add('dark'); }") as demo:
        gr.HTML(HEADER)

        with gr.Tab("Realtime"):
            with gr.Row(equal_height=False):
                with gr.Column(scale=5):
                    gr.Markdown("#### Configuration")
                    rt_model, rt_lat, rt_steer, rt_terms, rt_alpha = _config_controls()
                    rt_audio = gr.Audio(sources=["microphone"], streaming=True, type="numpy",
                                        label="Microphone", elem_classes="tp-rec")
                with gr.Column(scale=6):
                    gr.Markdown("#### Response")
                    rt_out = gr.Textbox(label="", lines=9, show_copy_button=True,
                                        show_label=False, elem_classes="tp-transcript",
                                        placeholder="Press record and start speaking…")
                    rt_metrics = gr.Markdown()
            rt_state = gr.State()
            rt_audio.start_recording(live_start,
                                     [rt_model, rt_lat, rt_steer, rt_terms, rt_alpha],
                                     [rt_state, rt_out, rt_metrics])
            rt_audio.stream(live_tick, [rt_audio, rt_state], [rt_state, rt_out, rt_metrics],
                            stream_every=0.5, show_progress="hidden")
            rt_audio.stop_recording(live_stop, [rt_state], [rt_state, rt_out, rt_metrics])

        with gr.Tab("Upload"):
            with gr.Row(equal_height=False):
                with gr.Column(scale=5):
                    gr.Markdown("#### Configuration")
                    up_model, up_lat, up_steer, up_terms, up_alpha = _config_controls()
                    up_audio = gr.Audio(sources=["upload"], type="filepath", label="Audio file")
                    with gr.Row():
                        up_go = gr.Button("Transcribe", variant="primary", scale=2)
                        up_ab = gr.Button("Compare off vs on", scale=1)
                with gr.Column(scale=6):
                    gr.Markdown("#### Response")
                    up_out = gr.Textbox(label="", lines=8, show_copy_button=True,
                                        show_label=False, elem_classes="tp-transcript")
                    up_metrics = gr.Markdown()
                    with gr.Accordion("A/B comparison (steering off vs on)", open=False):
                        up_off = gr.Textbox(label="Steering OFF", lines=4)
                        up_on = gr.Textbox(label="Steering ON", lines=4)
                        up_note = gr.Markdown()
            up_go.click(run_stream, [up_audio, up_model, up_lat, up_steer, up_terms, up_alpha],
                        [up_out, up_metrics])
            up_ab.click(run_ab, [up_audio, up_model, up_lat, up_terms, up_alpha],
                        [up_off, up_on, up_note])

        with gr.Tab("About"):
            gr.Markdown(ABOUT)
            gr.Image("assets/fig1_system.png", show_label=False, container=False)

        gr.HTML(FOOTER)
    return demo


if __name__ == "__main__":
    build().queue().launch(server_name="0.0.0.0", server_port=7860, show_error=True)
