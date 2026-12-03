# /// script
# requires-python = ">=3.10,<3.14"
# dependencies = ["faster-whisper==1.2.1", "av==15.1.0"]
# ///
"""로컬 한국어 음성 정렬기. 녹음·대본은 메모리에서만 처리한다."""
import base64
import io
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
from faster_whisper import WhisperModel
from faster_whisper.audio import decode_audio
from faster_whisper.tokenizer import Tokenizer


def word_starts(model, tokenizer, text, encoded):
    samples = decode_audio(io.BytesIO(base64.b64decode(encoded, validate=True)))
    if not 0 < samples.size <= 30 * 16000:
        return None
    groups = [tokenizer.encode(" " + word) for word in text.split()]
    if not groups or any(not group for group in groups):
        return None
    tokens = [token for group in groups for token in group]
    if len(tokens) > 400:
        return None
    features = model.feature_extractor(samples, padding=0)
    frames = features.shape[-1]
    if frames < 2:
        return None
    # 인코더에 짝수 프레임을 전달하고 실제 음성 길이까지만 정렬한다.
    features = np.pad(features, ((0, 0), (0, frames % 2)))
    encoded_audio = model.encode(features)
    result = model.model.align(encoded_audio, tokenizer.sot_sequence, [tokens], frames)[0]
    alignment = np.array(result.alignments)
    jumps = np.r_[True, np.diff(alignment[:, 0]) != 0]
    times = alignment[jumps, 1] / model.tokens_per_second
    starts = times[np.cumsum([0] + [len(group) for group in groups[:-1]])]
    if np.any(np.diff(starts) <= 0) or starts[-1] >= samples.size / 16000:
        return None
    return starts.tolist()


class AlignmentHandler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        if self.path != "/align":
            return self.send_error(404)
        size = int(self.headers.get("Content-Length") or 0)
        if not 0 < size <= 4100000:
            return self.send_error(413)
        if not self.server.slot.acquire(blocking=False):
            return self.send_error(503)
        try:
            data = json.loads(self.rfile.read(size))
            lines, clips = data["lines"], data["clips"]
            if not 0 < len(lines) == len(clips) <= 12:
                return self.send_error(400)
            marks = [word_starts(self.server.model, self.server.tokenizer, line, clip)
                     for line, clip in zip(lines, clips)]
            body = json.dumps(marks).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            self.send_error(422)
        finally:
            self.server.slot.release()


if __name__ == "__main__":
    model = WhisperModel(os.getenv("AR_ALIGN_MODEL", "small"), device="cpu",
                         compute_type="int8", cpu_threads=2, local_files_only=True)
    server = ThreadingHTTPServer(("127.0.0.1", 18764), AlignmentHandler)
    server.model = model
    server.tokenizer = Tokenizer(model.hf_tokenizer, model.model.is_multilingual, "transcribe", "ko")
    server.slot = threading.Lock()
    server.serve_forever()
