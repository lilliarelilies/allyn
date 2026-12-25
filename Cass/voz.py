import io, sys
from faster_whisper import WhisperModel
model = WhisperModel("/opt/whisper", device="cpu", compute_type="int8", cpu_threads=2)
segments, _ = model.transcribe(io.BytesIO(sys.stdin.buffer.read()), language="pt", beam_size=2, vad_filter=True)
print(" ".join(s.text.strip() for s in segments))
