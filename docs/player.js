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
        e.stop();
        this.timeline = null;
        return;
      }
      if (data.cancel) {
        e.cancel();
        this.timeline = null;
        return;
      }
      this.timeline = data.timeline;
      this.submit(this.timeline ? this.timeline.shift() : data);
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
    if (!e.state(0) && !e.state(1)) return true;
    e.render(l.length);
    for (let i = 0; i < l.length; i++) {
      l[i] = this.samples[i * 2];
      r[i] = this.samples[i * 2 + 1];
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
    if (changed || beat !== this.beat || ++this.count % 10 === 0) {
      this.beat = beat;
      this.port.postMessage({
        id,
        beat,
        local: e.state(3),
        fraction: e.phase(),
        tempo: e.state(5),
        events: e.state(4),
        queued: e.state(1),
        time: currentTime,
      });
    }
    return true;
  }
}
registerProcessor("musik", Player);
