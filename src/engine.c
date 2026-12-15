#include "engine.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

Preset bank[PRESETS];
Score draft, active;
int total;
static int rate;
static char buffer[65536], error[128];
char *input(void) { return buffer; }
static bool valid;
static bool between(int n, int a, int b) { return n >= a && n <= b; }
static const char *spaces(const char *p) {
  while (*p == ' ' || *p == '\t')
    p++;
  return p;
}

int setup(const char *text, int hz) {
  total = 0;
  rate = hz;
  stop();
  if (!between(hz, 8000, 192000))
    return 0;
  while (*text) {
    Preset a = {0};
    int used = 0;
    if (sscanf(text, "%23[a-z0-9_] %f %f %f %f %f %f %f %d%n", a.name,
               &a.attack, &a.decay, &a.tone, &a.ratio, &a.spread, &a.send,
               &a.gain, &a.kind, &used) != 9 ||
        total >= PRESETS ||
        !(a.attack >= 0 && a.attack <= 3 && a.decay > .01 && a.decay <= 12 &&
          a.tone >= 0 && a.tone <= 4 && a.ratio >= 0 && a.ratio <= 12 &&
          a.spread >= 0 && a.spread <= .1 && a.send >= 0 && a.send <= 1 &&
          a.gain > 0 && a.gain <= 1 && between(a.kind, 0, 4)))
      return 0;
    for (int j = 0; j < total; j++)
      if (!strcmp(a.name, bank[j].name))
        return 0;
    bank[total++] = a;
    text += used;
    text += strspn(text, " \t\r\n");
  }
  return total;
}

static int number(const char **at) {
  const char *p = spaces(*at);
  int n = 0;
  if (*p < '0' || *p > '9')
    return -1;
  while (*p >= '0' && *p <= '9') {
    if (n > 100000)
      return -1;
    n = n * 10 + *p++ - '0';
  }
  *at = p;
  return n;
}
static int pitch(const char **at) {
  const char *p = *at;
  if (*p < 'A' || *p > 'G')
    return 0;
  int n = (int[]){9, 11, 0, 2, 4, 5, 7}[*p++ - 'A'];
  if (*p == '#') {
    n++;
    p++;
  } else if (*p == 'b') {
    n--;
    p++;
  }
  if (!between(*p, '1', '7'))
    return 0;
  *at = p + 1;
  return n + 12 * (*p - '0' + 1);
}
#define FAIL(msg)                                                              \
  do {                                                                         \
    snprintf(error, sizeof(error), "Line %d · %s", line, msg);                 \
    return error;                                                              \
  } while (0)
// Declarations are literals only. Resolve references before handing the
// bounded score to the audio thread, retaining byte offsets into the source.
enum { PATTERNS = 32 };
static struct {
  int id, length;
  Track row;
} patterns[PATTERNS];
static int definitions;
static int lookup(const char *s, const char *name, int length) {
  for (int i = 0; i < definitions; i++)
    if (patterns[i].length == length &&
        !strncmp(name, s + patterns[i].id, length))
      return i;
  return -1;
}

const char *parse(const char *s) {
  valid = false;
  definitions = 0;
  int line = 1;
  if (strlen(s) > MAX_TEXT)
    FAIL("Score exceeds 16 KiB");
  draft = (Score){.seed = 1};
  const char *p = s;
  while (*p) {
    const char *start = p;
    p = spaces(p);
    if (*p && !strchr("#\n\r", *p)) {
      if (!draft.tempo) {
        if (strncmp(p, "tempo", 5) || !strchr(" \t", p[5]))
          FAIL("Start with tempo 80");
        p = spaces(p + 5);
        draft.tempoPos = p - s;
        draft.tempo = number(&p);
        if (!between(draft.tempo, 40, 240))
          FAIL("Tempo must be 40–240 BPM");
        p = spaces(p);
        if (!strncmp(p, "seed ", 5)) {
          p += 5;
          draft.seed = number(&p);
          if (!between(draft.seed, 1, 999999))
            FAIL("Use seed 1–999999");
        }
      } else {
        const char *alphabet = "abcdefghijklmnopqrstuvwxyz0123456789_";
        bool define = !strncmp(p, "pattern ", 8) || !strncmp(p, "pattern\t", 8);
        Track *t;
        if (define) {
          if (draft.count)
            FAIL("Put pattern definitions before the playing layers");
          if (definitions == PATTERNS)
            FAIL("Maximum 32 pattern definitions");
          p = spaces(p + 8);
          int n = strspn(p, alphabet);
          if (*p < 'a' || *p > 'z' || n > 32 ||
              (n == 7 && !strncmp(p, "pattern", 7)) ||
              (n == 5 && !strncmp(p, "tempo", 5)))
            FAIL("Choose a lowercase pattern name, e.g. drift");
          if (lookup(s, p, n) >= 0)
            FAIL("Pattern name already defined");
          patterns[definitions].id = p - s;
          patterns[definitions].length = n;
          t = &patterns[definitions++].row;
          p = spaces(p + n);
          if (*p != '=')
            FAIL("Expected = after the pattern name");
          p = spaces(p + 1);
        } else {
          if (draft.count == TRACKS)
            FAIL("Maximum 12 layers");
          t = &draft.rows[draft.count++];
        }
        int len = strspn(p, alphabet);
        const char *after = spaces(p + len);
        if (*after != '[') {
          if (define)
            FAIL("Define a pattern with a voice and [notes]");
          int i = lookup(s, p, len);
          if (i < 0)
            FAIL("Unknown pattern · define it first or add [notes]");
          *t = patterns[i].row;
          t->link = i + 1;
          p = after;
        } else {
          *t = (Track){.division = 1,
                       .at = -1,
                       .gain = 100,
                       .chance = 100,
                       .name = p - s};
          int k = 0;
          while (k < total && (strlen(bank[k].name) != (size_t)len ||
                               strncmp(p, bank[k].name, len)))
            k++;
          if (k == total)
            FAIL("Unknown voice · choose one from Library");
          t->preset = k;
          p = spaces(after + 1);
          while (*p != ']') {
            if (!*p || *p == '\n' || *p == '\r' || *p == '#')
              FAIL("Close this phrase with ]");
            if (t->length == STEPS)
              FAIL("Maximum 64 cells");
            Cell *c = &t->cells[t->length];
            c->from = p - s;
            if (*p == '.' || *p == '-') {
              if (*p == '-') {
                if (!t->length || !(c - 1)->count)
                  FAIL("A hold needs a preceding note");
                c->count = -1;
              }
              p++;
            } else if (*p == 'x') {
              c->note[0] = 60;
              c->count = 1;
              p++;
            } else {
              for (;;) {
                int n = pitch(&p);
                if (!n || c->count == 4)
                  FAIL("Use D4, C#3, A3+C4, . or -");
                c->note[c->count++] = n;
                if (*p != '+')
                  break;
                p++;
              }
            }
            c->to = p - s;
            t->length++;
            if (*p != ']' && spaces(p) == p && *p && *p != '\n' && *p != '\r')
              FAIL("Separate notes with spaces");
            p = spaces(p);
          }
          if (!t->length)
            FAIL("Add a note or rest");
          t->close = p++ - s;
        }
        t->start = start - s;
        p = spaces(p);
        if (!strncmp(p, "step 1/", 7)) {
          p += 7;
          t->division = number(&p);
          if (!between(t->division, 1, 4))
            FAIL("Use 1/2, 1/3 or 1/4");
        }
        p = spaces(p);
        if (!strncmp(p, "vol ", 4)) {
          p += 4;
          t->gain = number(&p);
          if (!between(t->gain, 0, 100))
            FAIL("Volume must be 0–100");
          t->fade = t->target = 0;
          p = spaces(p);
          if (!strncmp(p, "to ", 3)) {
            p += 3;
            t->target = number(&p);
            p = spaces(p);
            if (!between(t->target, 0, 100) || strncmp(p, "over ", 5))
              FAIL("Try vol 20 to 80 over 8");
            p += 5;
            t->fade = number(&p);
            if (!between(t->fade, 1, 4096))
              FAIL("Fade over 1–4096 beats");
          }
        }
        p = spaces(p);
        if (!strncmp(p, "chance ", 7)) {
          p += 7;
          t->chance = number(&p);
          if (!between(t->chance, 0, 100))
            FAIL("Chance must be 0–100");
        }
        p = spaces(p);
        if (!strncmp(p, "transpose ", 10)) {
          p = spaces(p + 10);
          int sign = *p == '-' ? -1 : 1;
          if (*p == '+' || *p == '-')
            p++;
          int steps = number(&p);
          if (!between(steps, 0, 12))
            FAIL("Transpose by -12 to +12 semitones");
          t->transpose = sign * steps;
        }
        p = spaces(p);
        if (!strncmp(p, "at ", 3)) {
          if (define)
            FAIL("Place the pattern use with at bar.beat");
          p += 3;
          int bar = number(&p);
          if (!between(bar, 1, 25000) || *p != '.')
            FAIL("Use at bar.beat, e.g. at 6.1 (bars 1–25000)");
          p++;
          int beatInBar = number(&p);
          if (!between(beatInBar, 1, 4))
            FAIL("Use beat 1–4, e.g. at 6.1");
          t->at = (bar - 1) * 4 + beatInBar - 1;
        }
        t->end = p - s + strcspn(p, "\r\n");
      }
    }
    p = spaces(p);
    if (*p == '#')
      p += strcspn(p, "\r\n");
    if (*p && *p != '\r' && *p != '\n')
      FAIL("Unexpected text · check modifier order");
    if (*p == '\r')
      p++;
    if (*p == '\n')
      p++;
    line++;
  }
  if (!draft.count)
    FAIL("Add a phrase, e.g. glass [A4 . D5]");
  valid = true;
  return "";
}
int field(int row, int cell, int key) {
  if (row < 0 && key == 3)
    return cell < 0 ? definitions : cell < definitions ? patterns[cell].id : -1;
  if (row < 0)
    return key == 0 ? draft.count : key == 1 ? draft.tempo : draft.tempoPos;
  if (row >= draft.count)
    return -1;
  Track *t = &draft.rows[row];
  if (cell < 0)
    return ((int[]){t->start, t->end, t->name, t->preset, t->length, t->close,
                    t->division, t->gain, t->chance, t->transpose, t->at,
                    t->link, t->fade,
                    t->target})[between(key, 0, 13) ? key : 0];
  if (cell >= t->length)
    return -1;
  Cell *c = &t->cells[cell];
  if (key >= 2) {
    int tone = key - 2;
    return tone < c->count ? c->note[tone] + t->transpose : -1;
  }
  return key ? c->to : c->from;
}

enum { VOICES = 64, DELAY = 192000, TICKS = 12 };
typedef struct {
  float p, q, r, step, gain, pan, envelope, decay, rise;
  int age, hold, owner, release;
  int fadeFrames;
  float target;
  Preset *a;
} Voice;
static Voice voices[VOICES];
static float echo[2][DELAY], out[BLOCK * 2];
static Score next;
static int version, queued, reset, offset, head, beat, local, sub, events;
static int attacks, triggers, struck[TRACKS];
int attack_slot(int row) {
  return row >= 0 && row < TRACKS && (attacks & (1 << row)) ? struck[row] : -1;
}
static int64_t clockUnits;
static int echoAge;
static uint32_t noise;
static bool playing;
void stop(void) {
  version = queued = beat = local = sub = head = events = 0;
  attacks = triggers = 0;
  noise = 123;
  playing = false;
  valid = false;
  clockUnits = 0;
  echoAge = -1;
  memset(voices, 0, sizeof voices);
  memset(echo, 0, sizeof echo);
}
void cancel(void) { queued = 0; }
void commit(int id, int restart, int origin) {
  if (!valid || id <= 0 || !between(origin, 0, 10000000))
    return;
  next = draft;
  queued = id;
  reset = restart;
  offset = origin;
}
int state(int key) {
  return ((int[]){version, queued, beat, local, events, active.tempo, attacks,
                  triggers})[between(key, 0, 7) ? key : 0];
}
double phase(void) { return playing ? (double)clockUnits / (rate * 60.0) : 0; }
// Decay from the most recent rendered attack on each row. At a cell
// boundary phase() can reach the next step before its first sample runs.
double pulse(void) {
  double peak = 0;
  int64_t span = (int64_t)rate * 60;
  for (int i = 0; i < active.count; i++) {
    if (!(triggers & (1 << i)))
      continue;
    Track *row = &active.rows[i];
    int step = (sub - 1) / (TICKS / row->division);
    // Subtract in clock units before converting to floating point. A fused
    // multiply-add on a rounded 2/3 beat otherwise leaves a residual pulse.
    int64_t remaining = (step + 1) * span - clockUnits * row->division;
    double left = (double)remaining / span;
    double level = left * left * left * row->gain * .01;
    if (level > peak)
      peak = level;
  }
  return peak;
}
// Ceiling division matches render's first sample at or beyond the beat.
int frames_left(void) {
  if (!playing)
    return 0;
  return (int)((rate * 60 - clockUnits + active.tempo - 1) / active.tempo);
}
#ifdef MUSIK_TRACE
extern void trace_event(int frame, int note);
static int trace_frame;
#endif
static void onset(Track *t, int slot, int index, int owner) {
  Cell *c = &t->cells[slot];
  Preset *a = &bank[t->preset];
  int duration = 1;
  while (slot + duration < t->length && t->cells[slot + duration].count < 0)
    duration++;
  int hold = (int)(duration * (60.0 * rate / active.tempo) / t->division * .94);
  Voice *v = voices;
  // Prefer free voices, then the outgoing song, before stealing a new note.
  for (int i = 1; i < VOICES && v->a; i++) {
    Voice *candidate = &voices[i];
    if (!candidate->a || candidate->release > v->release ||
        (candidate->release == v->release && candidate->envelope < v->envelope))
      v = candidate;
  }
  int pitchNumber = c->note[index] + t->transpose;
  float freq = 440.f * exp2f((pitchNumber - 69) / 12.f);
  *v = (Voice){.a = a,
               .step = freq / rate,
               .hold = a->kind == 0 ? hold : 0,
               .rise = 1.f / (1 + a->attack * rate),
               .decay = expf(-5.f / (a->decay * rate)),
               .gain = t->gain * .0028f * a->gain / sqrtf(c->count),
               .pan = .5f + .18f * sinf(1.7f * owner + slot * 2.7f),
               .envelope = a->attack == 0 ? 1.f : .0001f,
               .owner = owner};
  if (t->fade) {
    // A seek or late launch joins the fade at its musical position. Each
    // voice keeps its own trajectory through holds and section releases.
    double elapsed = local - (t->at < 0 ? 0 : t->at) + (double)sub / TICKS;
    double left = fmax(0., t->fade - elapsed);
    v->target = t->target * .0028f * a->gain / sqrtf(c->count);
    v->gain = v->target + (v->gain - v->target) * (float)(left / t->fade);
    v->fadeFrames = (int)ceil(left * 60 * rate / active.tempo);
  }
#ifdef MUSIK_TRACE
  trace_event(trace_frame, pitchNumber);
#endif
  events++;
}
static void tick(void) {
  if (!sub && queued) {
    bool transition = version && reset == SONG;
    if (transition)
      echoAge = 0;
    for (int i = 0; i < VOICES; i++) {
      Voice *v = &voices[i];
      if (transition && v->a)
        v->release = rate / 40;
      if (v->a && (reset || v->owner >= next.count ||
                   next.rows[v->owner].preset != active.rows[v->owner].preset))
        v->hold = 0;
    }
    attacks = triggers = 0;
    active = next;
    version = queued;
    queued = 0;
    if (reset)
      local = offset;
  }
  for (int i = 0; i < active.count; i++) {
    Track *t = &active.rows[i];
    if (sub % (TICKS / t->division))
      continue;
    triggers &= ~(1 << i);
    if (local < t->at)
      continue;
    int elapsed = local - (t->at < 0 ? 0 : t->at);
    if (t->fade && elapsed >= t->fade ? !t->target : !t->gain && !t->target)
      continue;
    unsigned pos = (unsigned)elapsed * t->division + sub * t->division / TICKS;
    if (t->at >= 0 && pos >= (unsigned)t->length)
      continue;
    uint32_t h = pos * 0x9e3779b9u + active.seed * 331u + i * 101u;
    h = (h ^ (h >> 16)) * 0x7feb352du;
    h ^= h >> 15;
    if (h % 100 >= (unsigned)t->chance)
      continue;
    int slot = pos % t->length;
    if (t->cells[slot].count > 0) {
      struck[i] = slot;
      attacks |= 1 << i;
      triggers |= 1 << i;
    }
    for (int j = 0; j < t->cells[slot].count; j++)
      onset(t, slot, j, i);
  }
  sub++;
}
static float wave(float p) {
  p -= floorf(p);
  p = p * 2 - 1;
  float x = 4 * p * (1 - fabsf(p));
  return -x * (.775f + .225f * fabsf(x));
}
static float sound(Voice *v) {
  Preset *a = v->a;
  v->age++;
  if (v->age * v->rise < 1)
    v->envelope = v->age * v->rise;
  else if (v->age <= v->hold)
    v->envelope = 1;
  else
    v->envelope *= v->decay;
  if (v->envelope < .00005f && v->age > v->hold && v->age * v->rise >= 1) {
    v->a = NULL;
    v->envelope = 0;
    return 0;
  }
  v->p += v->step;
  v->q += v->step * (1 + a->spread);
  v->r += v->step * a->ratio;
  float result = wave(v->p + .11f * a->tone * v->envelope * wave(v->r)) * .62f +
                 wave(v->q) * .38f;
  if (a->kind == 2) {
    noise = noise * 1664525u + 1013904223u;
    result = (float)noise / 2147483648.f - 1;
  }
  if (a->kind == 3)
    result = wave(v->p * .17f + .5f * wave(.3f * v->envelope));
  if (a->kind == 4)
    result = .6f * wave(v->p) + .4f * wave(v->r);
  float gain = v->gain;
  if (v->fadeFrames) {
    if (v->age > v->fadeFrames) {
      v->fadeFrames = 0;
      gain = v->gain = v->target;
    } else {
      gain += (v->target - gain) * ((float)(v->age - 1) / v->fadeFrames);
    }
  }
  return result * v->envelope * gain;
}
float *render(int n) {
  if (!between(n, 1, BLOCK))
    return NULL;
  attacks = 0;
  int span = rate * 60;
  for (int f = 0; f < n; f++) {
    if (!playing && queued)
      playing = true;
    if (!playing) {
      out[2 * f] = out[2 * f + 1] = 0;
      continue;
    }
    if (clockUnits >= span) {
      beat++;
      local++;
      sub = 0;
      clockUnits -= span;
    }
#ifdef MUSIK_TRACE
    trace_frame = f;
#endif
    if (clockUnits * TICKS >= sub * span)
      tick();
    float l = 0, r = 0, a = 0, b = 0;
    for (int i = 0; i < VOICES; i++) {
      Voice *v = &voices[i];
      if (!v->a)
        continue;
      float x = sound(v);
      bool outgoing = v->release > 0;
      if (outgoing) {
        x *= (float)v->release / (rate / 40);
        if (!--v->release)
          v->a = NULL;
      }
      float left = x * (1 - v->pan), right = x * v->pan;
      l += left;
      r += right;
      if (v->a && !outgoing) {
        a += left * v->a->send;
        b += right * v->a->send;
      }
    }
    float u = echo[0][(head + DELAY - rate * 37 / 100) % DELAY],
          v = echo[1][(head + DELAY - rate * 49 / 100) % DELAY];
    // Fade each old delay tap for 25 ms. Never feed it back into the
    // incoming song. Let new sends through as soon as they reach each tap.
    bool oldLeft = echoAge >= 0 && echoAge < rate * 37 / 100;
    bool oldRight = echoAge >= 0 && echoAge < rate * 49 / 100;
    echo[0][head] = a + (oldRight ? 0 : .54f * v);
    echo[1][head] = b + (oldLeft ? 0 : .55f * u);
    if (oldRight) {
      float gain = echoAge < rate / 40 ? 1.f - (float)echoAge / (rate / 40) : 0;
      if (oldLeft)
        u *= gain;
      v *= gain;
      echoAge++;
    }
    head = (head + 1) % DELAY;
    l += u * .6f;
    r += v * .6f;
    out[2 * f] = l / (1 + fabsf(l));
    out[2 * f + 1] = r / (1 + fabsf(r));
    clockUnits += active.tempo;
  }
  return out;
}
