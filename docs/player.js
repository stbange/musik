class Player extends AudioWorkletProcessor {
  constructor({ processorOptions: { module, bank } }) {
    super();
    const e = (this.e = new WebAssembly.Instance(module).exports);
    e._initialize();
    this.memory = new Uint8Array(e.memory.buffer, e.input(), 65536);
    this.samples = new Float32Array(e.memory.buffer, e.render(1), 4096);
    this.memory.set(bank);
    if (!e.setup(e.input(), sampleRate)) throw Error("Invalid instrument pack");
    this.port.onmessage = ({ data }) => {
      if (data.stop) {
        this.stopped = true;
        e.stop();
        this.timeline = null;
        return;
      }
      if (data.cancel) {
        if (e.state(1) === data.cancel) {
          e.cancel();
          this.timeline = null;
          this.port.postMessage({ id: data.cancel, cancelled: true });
        }
        return;
      }
      this.timeline = data.timeline;
      this.ending = false;
      this.submit(this.timeline ? this.timeline.shift() : data);
      if (!this.timeline && e.state(0) && e.state(1) === data.id)
        this.port.postMessage({ id: data.id, target: e.state(2) + 1 });
    };
    this.previous = 0;
    this.count = 0;
  }
  submit(d) {
    this.memory.set(d.bytes);
    const ptr = this.e.parse(this.e.input());
    if (new Uint8Array(this.e.memory.buffer, ptr, 1)[0]) return;
    this.e.commit(d.id, d.reset ? 1 : 0, d.offset || 0);
    this.span = d.span;
  }
  process(inputs, outputs) {
    const [l, r] = outputs[0],
      e = this.e;
    if (this.stopped) return false;
    if (!e.state(0) && !e.state(1)) return true;
    if (this.ending) return false;
    const finalBeat =
      this.timeline &&
      !this.timeline.length &&
      e.state(0) === this.previous &&
      e.state(0) &&
      !e.state(1) &&
      e.state(2) - this.start === this.span - 1;
    const left = finalBeat ? e.frames_left() : Infinity;
    const frames = Math.min(left, l.length);
    if (frames) e.render(frames);
    for (let i = 0; i < frames; i++) {
      const fade = Math.min(1, (left - i) / 128);
      l[i] = fade * this.samples[i * 2];
      r[i] = fade * this.samples[i * 2 + 1];
    }
    if (left <= l.length) {
      this.ending = true;
      this.port.postMessage({ ended: true, id: this.previous });
      return false;
    }
    const id = e.state(0),
      beat = e.state(2),
      changed = id !== this.previous;
    if (changed) {
      this.previous = id;
      this.start = beat;
    }
    if (
      this.timeline?.length &&
      beat - this.start === this.span - 1 &&
      !e.state(1)
    )
      this.submit(this.timeline.shift());
    const attacks = e.state(6);
    if (changed || attacks || beat !== this.beat || ++this.count % 10 === 0) {
      this.beat = beat;
      this.port.postMessage({
        id,
        beat,
        local: e.state(3),
        fraction: e.phase(),
        tempo: e.state(5),
        events: e.state(4),
        attacks,
        triggers: e.state(7),
        pulse: e.pulse(),
        evidence: attacks ? e.evidence() : 0,
        meeting: e.meeting_ticks(),
        queued: e.state(1),
        time: currentTime,
      });
    }
    return true;
  }
}
registerProcessor("musik", Player);
