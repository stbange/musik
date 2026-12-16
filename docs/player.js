class Player extends AudioWorkletProcessor {
  constructor({
    processorOptions: { module, bank, samples = [], receipts = false },
  }) {
    super();
    const e = (this.e = new WebAssembly.Instance(module).exports);
    e._initialize();
    this.memory = new Uint8Array(e.memory.buffer, e.input(), 65536);
    this.samples = new Float32Array(e.memory.buffer, e.render(1), 4096);
    this.memory.set(bank);
    if (!e.setup(e.input(), sampleRate)) throw Error("Invalid instrument pack");
    for (const { entry, wav } of samples) {
      this.memory.set(entry);
      this.memory.set(wav, entry.length);
      if (!e.sample_add(e.input(), e.input() + entry.length, wav.length))
        throw Error("Invalid sample");
    }
    this.receipts = receipts;
    this.outstanding = 0;
    this.port.onmessage = ({ data }) => {
      if (data.ack) {
        this.outstanding--;
        return;
      }
      if (data.resumeReports) {
        this.overflow = false;
        this.refresh = true;
        return;
      }
      if (data.stop) {
        this.stopped = true;
        e.stop();
        this.active = this.pending = null;
        return;
      }
      if (data.cancel) {
        if (
          this.pending?.timeline[0].id === data.cancel &&
          e.state(1) === data.cancel
        ) {
          e.cancel();
          this.pending = null;
          // A manual cue may have displaced the automatic next section.
          // Restore it before rendering even if only one sample remains.
          this.schedule();
          this.port.postMessage({ id: data.cancel, cancelled: true });
        }
        return;
      }
      const plan = data.timeline ? data : { timeline: [data], hold: true };
      const first = plan.timeline[0];
      if (!this.submit(first)) return;
      if (this.pending)
        this.port.postMessage({
          id: this.pending.timeline[0].id,
          superseded: true,
        });
      this.pending = plan;
      if (e.state(0))
        this.port.postMessage({ id: first.id, target: e.state(2) + 1 });
    };
    this.frames = 0;
    this.previous = 0;
    this.count = 0;
  }
  submit(d) {
    this.memory.set(d.bytes);
    const ptr = this.e.parse(this.e.input());
    if (new Uint8Array(this.e.memory.buffer, ptr, 1)[0]) return;
    this.e.commit(d.id, d.entry ? 2 : d.reset ? 1 : 0, d.offset || 0);
    return true;
  }
  schedule() {
    const next = this.active?.timeline[this.index + 1];
    if (
      next &&
      !this.e.state(1) &&
      this.e.state(2) - this.start === this.span - 1
    )
      this.submit(next);
  }
  process(inputs, outputs) {
    const [l, r] = outputs[0],
      e = this.e;
    if (this.stopped) return false;
    if (!e.state(0) && !e.state(1)) return true;
    if (this.ending) return false;
    const finalBeat =
      this.active &&
      !this.active.hold &&
      this.index + 1 === this.active.timeline.length &&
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
    this.frames += frames;
    // The boundary can fall inside an audio block. Retain the exact first
    // frame from the previous beat, then ask the mixer for the next one.
    if (beat !== this.beat) {
      this.firstFrame = this.nextFrame ?? 0;
      this.nextFrame = this.frames + e.frames_left();
    }
    if (changed) {
      if (this.pending) {
        this.active = this.pending;
        this.pending = null;
        this.index = 0;
      } else this.index++;
      this.span = this.active.timeline[this.index].span;
      this.previous = id;
      this.start = beat;
    }
    this.schedule();
    const cue = this.active.timeline[this.index];
    const drill = cue.goal ? e.rehearse(cue.goal, cue.sessionId) : 0;
    const attacks = e.state(6);
    const boundary = changed || beat !== this.beat;
    // Retain every subdivision even when UI meter updates are coalesced.
    const outgoing = changed ? this.layers : 0;
    this.layers = boundary ? attacks : this.layers | attacks;
    const event = attacks || drill !== this.drill;
    this.beat = beat;
    this.drill = drill;
    if (this.overflow) return true;
    if (boundary || event || this.refresh || ++this.count % 10 === 0) {
      // Reserve space for beat boundaries before dropping any capture data.
      // Scheduling and rendering above never depend on the editor's speed.
      if (this.receipts) {
        if (!boundary && this.outstanding >= (event ? 32 : 8)) return true;
        if (this.outstanding >= 64) {
          this.overflow = true;
          this.port.postMessage({ overflow: true });
          return true;
        }
        this.outstanding++;
      }
      this.refresh = false;
      this.port.postMessage({
        receipt: this.receipts,
        id,
        beat,
        firstFrame: this.firstFrame,
        nextFrame: this.nextFrame,
        sampleRate,
        local: e.state(3),
        fraction: e.phase(),
        tempo: e.state(5),
        events: e.state(4),
        attacks,
        outgoing,
        drill,
        triggers: e.state(7),
        slots: Array.from({ length: 12 }, (_, i) => e.state(8 + i)),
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
