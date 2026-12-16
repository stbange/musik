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

static bool playing;
static int number(const char **at);
// Canonical mono PCM16 WAV. Decode before playback, retaining only bounded
// sample data. The same loader runs in the editor, worklet and SDL host.
enum { SAMPLE_LIMIT = 8, SAMPLE_FRAMES = 32000 };
typedef struct {
  int length, loop, root, hz;
  int16_t pcm[SAMPLE_FRAMES];
} Sample;
static Sample samples[SAMPLE_LIMIT];
static int loaded;
static uint32_t le(const unsigned char *p) {
  return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24;
}
int sample_add(const char *entry, const unsigned char *wav, int size) {
  if (!entry || !wav || playing || total <= 0 || total >= PRESETS ||
      loaded == SAMPLE_LIMIT || size < 48 || size > 44 + 2 * SAMPLE_FRAMES ||
      size % 2 || memcmp(wav, "RIFF", 4) || le(wav + 4) != (unsigned)size - 8 ||
      memcmp(wav + 8, "WAVEfmt ", 8) || le(wav + 16) != 16 ||
      le(wav + 20) != 65537 || !between((int)le(wav + 24), 8000, 96000) ||
      le(wav + 28) != 2 * le(wav + 24) || le(wav + 32) != 0x100002 ||
      memcmp(wav + 36, "data", 4) || le(wav + 40) != (unsigned)size - 44)
    return 0;
  Preset a = {.gain = .8f, .decay = 1.5f, .attack = .04f, .send = .25f};
  const char *p = entry;
  size_t n = strspn(p, "abcdefghijklmnopqrstuvwxyz0123456789_");
  if (!n || n >= sizeof a.name || p[n] != ' ')
    return 0;
  memcpy(a.name, p, n);
  for (int i = 0; i < total; i++)
    if (!strcmp(a.name, bank[i].name))
      return 0;
  p += n;
  int root = number(&p), start = number(&p), end = number(&p);
  int frames = (size - 44) / 2;
  if (!between(root, 24, 107) || start < 0 || end < 0 || *spaces(p) ||
      (end ? end > frames || end - start < 2 : start != 0))
    return 0;
  Sample *s = &samples[loaded];
  s->root = root;
  s->loop = end ? start : -1;
  s->length = end ? end : frames;
  s->hz = le(wav + 24);
  for (int i = 0; i < s->length; i++) {
    int x = wav[44 + 2 * i] + 256 * wav[45 + 2 * i];
    s->pcm[i] = (int16_t)(x > 32767 ? x - 65536 : x);
  }
  if (!end) {
    a.attack = 0;
    a.decay = 12;
    a.kind = 1;
  }
  a.sample = ++loaded;
  bank[total++] = a;
  return 1;
}

int setup(const char *text, int hz) {
  loaded = total = 0;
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

// Fixed-size rules keep the audio thread independent of loop history.
static bool word(const char **p, const char *name) {
  const char *s = spaces(*p);
  size_t n = strlen(name);
  // Always follows a layer or token. Earlier parsing may have consumed the gap.
  if (!strchr(" \t", s[-1]) || strncmp(s, name, n) ||
      (s[n] && !strchr(" \t\r\n#", s[n])))
    return false;
  *p = s + n;
  return true;
}
static int signed_number(const char **p) {
  const char *s = spaces(*p);
  if (s == *p)
    return INT32_MIN;
  int sign = *s == '-' ? -1 : 1;
  if (*s == '-' || *s == '+')
    s++;
  if (*s < '0' || *s > '9')
    return INT32_MIN;
  int value = number(&s);
  if (value < 0)
    return INT32_MIN;
  *p = s;
  return sign * value;
}
static const char *evolution(Track *t, const char **p, const char *source) {
  for (;;) {
    int start = spaces(*p) - source, rule;
    if (word(p, "move")) {
      int id = word(p, "cutoff")  ? CUTOFF
               : word(p, "pan")   ? PAN
               : word(p, "level") ? LEVEL
               : word(p, "room")  ? ROOM
                                  : -1;
      if (id < 0)
        return "Move cutoff, pan, level or room";
      rule = id;
      Lane *m = &t->lanes[id];
      if (m->beats)
        return "Use each move target once";
      m->from = signed_number(p);
      m->to = signed_number(p);
      int lo = id == CUTOFF ? 20
               : id == PAN  ? -100
                            : 0,
          hi = id == CUTOFF ? 20000 : 100;
      if (!between(m->from, lo, hi) || !between(m->to, lo, hi))
        return id == CUTOFF ? "Cutoff range is 20–20000 Hz"
               : id == PAN  ? "Pan range is -100 to 100"
                            : "Level and room range is 0–100%";
      m->beats = number(p);
      if (!between(m->beats, 1, 4096))
        return "Move over 1–4096 beats";
      m->shape = word(p, "line")       ? LINE
                 : word(p, "ease")     ? EASE
                 : word(p, "sine")     ? SINE
                 : word(p, "triangle") ? TRIANGLE
                                       : 0;
      if (!m->shape)
        return "Choose line, ease, sine or triangle";
    } else if (word(p, "every")) {
      rule = PASS_RULE;
      if (t->every || t->at >= 0)
        return "Use every once on a looping layer";
      t->every = number(p);
      if (!between(t->every, 1, 64))
        return "Choose a pass interval from 1 to 64";
      t->transform = word(p, "reverse")   ? REVERSE
                     : word(p, "rotate")  ? ROTATE
                     : word(p, "shuffle") ? SHUFFLE
                     : word(p, "skip")    ? SKIP
                                          : 0;
      if (!t->transform)
        return "Choose reverse, rotate, shuffle or skip";
    } else if (word(p, "pick")) {
      rule = PITCH_RULE;
      if (t->choices)
        return "Use one pick list per layer";
      for (;;) {
        const char *start = spaces(*p);
        if (!*start || !strchr("0123456789+-", *start))
          break;
        int n = signed_number(p);
        if (t->choices == 8 || !between(n, -12, 12))
          return "Pick up to 8 shifts from -12 to 12";
        t->picks[t->choices++] = n;
      }
      if (!t->choices)
        return "Try pick 0 7 12";
    } else
      return NULL;
    t->ruleStart[rule] = start;
    t->ruleEnd[rule] = *p - source;
  }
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
          draft.seedPos = spaces(p) - s;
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
        // Sound belongs to a playing layer, so linked uses can differ.
        p = spaces(p);
        t->soundStart = p - s;
        Sound *fx = &t->sound;
        if (!strncmp(p, "wave ", 5)) {
          p = spaces(p + 5);
          const char *names[] = {"sine", "triangle", "saw", "square"};
          for (int i = 0; i < 4; i++) {
            size_t n = strlen(names[i]);
            if (!strncmp(p, names[i], n)) {
              fx->wave = i + 1;
              p += n;
              break;
            }
          }
          if (!fx->wave || (*p && !strchr(" \t\n\r#", *p)))
            FAIL("Choose wave sine, triangle, saw or square");
        }
        p = spaces(p);
        if (!strncmp(p, "env ", 4)) {
          p += 4;
          fx->attack = number(&p);
          fx->decay = number(&p);
          fx->sustain = number(&p);
          fx->release = number(&p);
          if (!between(fx->attack, 0, 5000) || !between(fx->decay, 0, 5000) ||
              !between(fx->sustain, 0, 100) || !between(fx->release, 1, 10000))
            FAIL("env: attack and decay 0–5000 ms, sustain 0–100%, release "
                 "1–10000 ms");
        }
        p = spaces(p);
        if (!strncmp(p, "low ", 4) || !strncmp(p, "high ", 5)) {
          fx->high = *p == 'h';
          p += fx->high ? 5 : 4;
          fx->cutoff = number(&p);
          fx->resonance = number(&p);
          if (!between(fx->cutoff, 20, 20000) ||
              !between(fx->resonance, 0, 100))
            FAIL("Filter needs 20–20000 Hz and resonance 0–100");
        }
        p = spaces(p);
        if (!strncmp(p, "pan ", 4)) {
          p = spaces(p + 4);
          int sign = *p == '-' ? -1 : 1;
          if (*p == '-' || *p == '+')
            p++;
          int amount = number(&p);
          if (!between(amount, 0, 100))
            FAIL("Pan from -100 (left) to 100 (right)");
          fx->pan = 100 + sign * amount;
          fx->fixedPan = true;
        }
        p = spaces(p);
        if (!strncmp(p, "delay ", 6)) {
          p += 6;
          fx->time = number(&p);
          fx->feedback = number(&p);
          fx->mix = number(&p);
          if (!between(fx->time, 1, 1000) || !between(fx->feedback, 0, 85) ||
              !between(fx->mix, 0, 100))
            FAIL("Delay needs 1–1000 ms, feedback 0–85% and send 0–100%");
        }
        p = spaces(p);
        if (!strncmp(p, "room ", 5)) {
          p += 5;
          fx->room = number(&p);
          if (!between(fx->room, 0, 100))
            FAIL("Room send must be 0–100%");
        }
        p = spaces(p);
        if (!strncmp(p, "mute", 4) || !strncmp(p, "solo", 4)) {
          fx->mute = *p == 'm';
          fx->solo = !fx->mute;
          p += 4;
        }
        t->soundEnd = p - s;
        while (t->soundEnd > t->soundStart && strchr(" \t", s[t->soundEnd - 1]))
          t->soundEnd--;
        if (define && t->soundEnd > t->soundStart)
          FAIL("Put sound controls on the playing layer");
        p = spaces(p);
        t->motionStart = p - s;
        const char *problem = evolution(t, &p, s);
        if (problem)
          FAIL(problem);
        t->motionEnd = p - s;
        if (define && t->motionEnd > t->motionStart)
          FAIL("Put motion on the playing layer");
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
static uint32_t mix_bits(uint32_t x) {
  x = (x ^ (x >> 16)) * 0x7feb352du;
  return x ^ (x >> 15);
}
// Reorder complete groups, retaining chord spelling, rests and holds.
// Seek directly to any pass without consuming mutable random state.
static int source_slot(const Track *t, unsigned pos, unsigned seed) {
  unsigned pass = pos / t->length + 1;
  int slot = pos % t->length;
  if (!t->every || pass % t->every)
    return slot;
  if (t->transform == SKIP)
    return -1;
  int start[STEPS + 1], order[STEPS], count = 0;
  for (int j = 0; j < t->length; j++)
    if (t->cells[j].count >= 0) {
      order[count] = count;
      start[count++] = j;
    }
  start[count] = t->length;
  if (t->transform == SHUFFLE) {
    for (int i = count - 1; i > 0; i--) {
      int j = mix_bits(seed * 331u + pass * 0x85ebca6bu + i * 101u) % (i + 1);
      int tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }
  }
  for (int k = 0; k < count; k++) {
    int i = t->transform == REVERSE  ? count - 1 - k
            : t->transform == ROTATE ? (k + 1) % count
                                     : order[k];
    int width = start[i + 1] - start[i];
    if (slot < width)
      return start[i] + slot;
    slot -= width;
  }
  return -1;
}
static int shift_at(const Track *t, unsigned pos, unsigned seed) {
  if (!t->choices)
    return 0;
  unsigned index =
      mix_bits(seed * 0x85ebca6bu + pos * 0x9e3779b9u) % t->choices;
  return t->picks[index];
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
                    t->link, t->fade, t->target, t->soundStart, t->soundEnd,
                    t->motionStart,
                    t->motionEnd})[between(key, 0, 17) ? key : 0];
  if (key == 16) {
    if (!valid)
      return -1;
    int slot = source_slot(t, cell, draft.seed);
    if (slot < 0 || (t->at >= 0 && cell >= t->length))
      return -1;
    return slot + STEPS * (shift_at(t, cell, draft.seed) + 12);
  }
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
  Lane lanes[LANES];
  int64_t elapsed;
  int tempo;
  float damping;
  bool high;
  double cursor, stride;
  float p, q, r, step, gain, pan, envelope, decay, rise;
  int age, hold, owner, release, revision, position;
  int fadeFrames;
  float target;
  int wave, attack, fall, tail;
  bool adsr;
  float sustain, send, tap, room;
  // Transposed direct form II biquad.
  float b0, b1, a1, a2, z1, z2;
  Preset *a;
} Voice;
static Voice voices[VOICES];
static float echo[2][DELAY], out[BLOCK * 2];
static Score next;
static int version, queued, reset, offset, head, beat, local, sub, events;
static int attacks, triggers, struck[TRACKS], slots[TRACKS], shifts[TRACKS];
static int position[TRACKS], sounding;
int heard_step(int row, int *slot, int *shift) {
  if (row < 0 || row >= active.count || !(sounding & (1 << row)))
    return -1;
  *slot = struck[row];
  *shift = shifts[row];
  return position[row];
}
int attack_shift(int row) { return attack_slot(row) < 0 ? 0 : shifts[row]; }
int attack_slot(int row) {
  return row >= 0 && row < TRACKS && (attacks & (1 << row)) ? struck[row] : -1;
}
static int64_t clockUnits;
static int echoAge;
static uint32_t noise;

static float lastWetL, lastWetR, fadeL, fadeR;
static int wetFade;
// Fixed storage. A tap becomes readable only after a full pass of new writes.
// This avoids clearing megabytes of delay memory in the audio callback.
typedef struct {
  float data[DELAY], feedback;
  int length, age;
} Tap;
static Tap taps[TRACKS];
static int sends[TRACKS], sendCount;
enum { ROOM_SIZE = 12000 };
static float room[4][ROOM_SIZE], damp[4];
static int paths[4], roomAge;
static bool roomActive;
static void reset_room(void) {
  roomAge = 0;
  memset(damp, 0, sizeof damp);
}
static void route(const Score *s, bool transition) {
  sendCount = 0;
  bool useRoom = false;
  for (int i = 0; i < TRACKS; i++) {
    Tap *tap = &taps[i];
    const Sound *fx = &s->rows[i].sound;
    bool enabled = i < s->count && !fx->mute;
    int length = enabled && fx->mix ? rate * fx->time / 1000 : 0;
    if (transition || tap->length != length)
      tap->age = 0;
    tap->length = length;
    tap->feedback = fx->feedback * .01f;
    if (length)
      sends[sendCount++] = i;
    useRoom |= enabled && (fx->room || s->rows[i].lanes[ROOM].beats);
  }
  if (transition || !roomActive)
    reset_room();
  roomActive = useRoom || (roomActive && !transition);
  for (int i = 0; i < 4; i++)
    paths[i] = rate * (int[]){297, 371, 419, 533}[i] / 10000;
}
// A damped, orthogonal four-line feedback network. The Hadamard rows
// have length 2, so the .41 multiplier gives a loop gain of .82.
static void reverb(float in, float *l, float *r) {
  for (int i = 0; i < 4; i++) {
    float x = roomAge < paths[i]
                  ? 0
                  : room[i][(head + ROOM_SIZE - paths[i]) % ROOM_SIZE];
    damp[i] += .55f * (x - damp[i]);
    if (fabsf(damp[i]) < 1e-12f)
      damp[i] = 0;
  }
  float a = damp[0] + damp[1], b = damp[0] - damp[1];
  float c = damp[2] + damp[3], d = damp[2] - damp[3];
  int k = head % ROOM_SIZE;
  room[0][k] = in + .41f * (a + c);
  room[1][k] = in + .41f * (b + d);
  room[2][k] = in + .41f * (a - c);
  room[3][k] = in + .41f * (b - d);
  *l += .22f * (a - d);
  *r += .22f * (b + c);
  if (roomAge < ROOM_SIZE)
    roomAge++;
}

void stop(void) {
  version = queued = beat = local = sub = head = events = 0;
  attacks = triggers = sounding = 0;
  noise = 123;
  playing = false;
  valid = false;
  clockUnits = 0;
  echoAge = -1;
  lastWetL = lastWetR = 0;
  wetFade = sendCount = 0;
  roomActive = false;
  for (int i = 0; i < TRACKS; i++)
    taps[i].age = 0;
  memset(voices, 0, sizeof voices);
  memset(echo, 0, sizeof echo);
}
void cancel(void) { queued = 0; }
void commit(int id, int restart, int origin) {
  if (valid)
    commit_score(&draft, id, restart, origin);
}
void commit_score(const Score *score, int id, int restart, int origin) {
  if (id <= 0 || !between(origin, 0, 10000000))
    return;
  next = *score;
  bool solo = false;
  for (int i = 0; i < next.count; i++)
    solo |= next.rows[i].sound.solo;
  if (solo)
    for (int i = 0; i < next.count; i++)
      next.rows[i].sound.mute = !next.rows[i].sound.solo;
  queued = id;
  reset = restart;
  offset = origin;
}
int state(int key) {
  if (between(key, 8, 8 + TRACKS - 1))
    return playing && key - 8 < active.count ? slots[key - 8] : -1;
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
int gate_steps(const Track *t, int slot) {
  int duration = 1;
  while (slot + duration < t->length && t->cells[slot + duration].count < 0)
    duration++;
  return duration;
}
static void onset(Track *t, int slot, int index, int owner, int shift) {
  Cell *c = &t->cells[slot];
  Preset *a = &bank[t->preset];
  int duration = gate_steps(t, slot);
  int hold = (int)(duration * (60.0 * rate / active.tempo) / t->division * .94);
  Voice *v = voices;
  // Prefer free voices, then the outgoing song, before stealing a new note.
  for (int i = 1; i < VOICES && v->a; i++) {
    Voice *candidate = &voices[i];
    if (!candidate->a || candidate->release > v->release ||
        (candidate->release == v->release && candidate->envelope < v->envelope))
      v = candidate;
  }
  int pitchNumber = c->note[index] + t->transpose + shift;
  float freq = 440.f * exp2f((pitchNumber - 69) / 12.f);
  *v = (Voice){.a = a,
               .step = freq / rate,
               .hold = a->kind == 0 ? hold : 0,
               .rise = 1.f / (1 + a->attack * rate),
               .decay = expf(-5.f / (a->decay * rate)),
               .gain = t->gain * .0028f * a->gain / sqrtf(c->count),
               .pan = .5f + .18f * sinf(1.7f * owner + slot * 2.7f),
               .envelope = a->attack == 0 ? 1.f : .0001f,
               .owner = owner,
               .revision = version,
               .position = position[owner]};
  const Sound *fx = &t->sound;
  if (a->sample) {
    Sample *s = &samples[a->sample - 1];
    v->stride = (double)s->hz / rate * exp2((pitchNumber - s->root) / 12.);
  }
  v->wave = fx->wave;
  v->send = fx->time ? 0 : a->send;
  v->tap = fx->mix * .01f;
  v->room = fx->room * .01f;
  if (fx->fixedPan)
    v->pan = fx->pan * .005f;
  if (fx->release) {
    v->adsr = true;
    v->hold = hold;
    v->attack = fx->attack * rate / 1000;
    v->fall = fx->decay * rate / 1000;
    v->sustain = fx->sustain * .01f;
    v->tail = fx->release * rate / 1000;
  }
  memcpy(v->lanes, t->lanes, sizeof v->lanes);
  v->tempo = active.tempo;
  v->elapsed =
      (int64_t)(local - (t->at < 0 ? 0 : t->at)) * rate * 60 + clockUnits;
  if (t->lanes[CUTOFF].beats) {
    v->high = fx->high;
    v->damping = 2.f / (1.414214f + .065f * fx->resonance);
  } else if (fx->cutoff) {
    // Limit the cutoff below Nyquist even on an 8 kHz output.
    float w = 6.283185307f * fminf(.45f, (float)fx->cutoff / rate);
    float c = cosf(w), alpha = sinf(w) / (1.414214f + .065f * fx->resonance);
    float inv = 1.f / (1 + alpha);
    v->b0 = .5f * (fx->high ? 1 + c : 1 - c) * inv;
    v->b1 = (fx->high ? -2 : 2) * v->b0;
    v->a1 = -2 * c * inv;
    v->a2 = (1 - alpha) * inv;
  }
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
    // Smooth discontinuities when changing delay times or clearing a song.
    bool clear = transition;
    for (int i = 0; i < active.count; i++) {
      Sound *fx = &next.rows[i].sound;
      if (taps[i].length &&
          (fx->mute || !fx->mix || taps[i].length != rate * fx->time / 1000))
        clear = true;
    }
    if (clear) {
      fadeL = lastWetL;
      fadeR = lastWetR;
      wetFade = rate / 250;
    }
    route(&next, transition);
    for (int i = 0; i < VOICES; i++) {
      Voice *v = &voices[i];
      if (v->a && (transition || next.rows[v->owner].sound.mute))
        v->release = rate / 40;
      if (v->a && (reset || v->owner >= next.count ||
                   next.rows[v->owner].preset != active.rows[v->owner].preset))
        v->hold = 0;
    }
    attacks = triggers = sounding = 0;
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
    slots[i] = -1;
    if (local < t->at)
      continue;
    int elapsed = local - (t->at < 0 ? 0 : t->at);

    unsigned pos = (unsigned)elapsed * t->division + sub * t->division / TICKS;
    if (t->at >= 0 && pos >= (unsigned)t->length)
      continue;
    int slot = slots[i] = source_slot(t, pos, active.seed);
    if (slot < 0 || t->sound.mute)
      continue;
    if (t->fade && elapsed >= t->fade ? !t->target : !t->gain && !t->target)
      continue;
    uint32_t h = mix_bits(pos * 0x9e3779b9u + active.seed * 331u + i * 101u);
    if (h % 100 >= (unsigned)t->chance)
      continue;
    int shift = shift_at(t, pos, active.seed);
    if (t->cells[slot].count > 0) {
      position[i] = pos;
      shifts[i] = shift;
      struck[i] = slot;
      sounding &= ~(1 << i);
      attacks |= 1 << i;
      triggers |= 1 << i;
    }
    for (int j = 0; j < t->cells[slot].count; j++)
      onset(t, slot, j, i, shift);
  }
  sub++;
}
static float wave(float p) {
  p -= floorf(p);
  p = p * 2 - 1;
  float x = 4 * p * (1 - fabsf(p));
  return -x * (.775f + .225f * fabsf(x));
}
// Smooth the discontinuities of saw and square waves over one sample.
static float edge(float x, float step) {
  if (x < step) {
    float z = 1 - x / step;
    return -z * z;
  }
  if (x > 1 - step) {
    float z = 1 + (x - 1) / step;
    return z * z;
  }
  return 0;
}
static float oscillator(Voice *v) {
  float step = fminf(.49f, v->step);
  v->p += step;
  if (v->p >= 1)
    v->p -= 1;
  float x = v->p;
  if (v->wave == 1)
    return wave(x);
  if (v->wave == 2)
    return 1 - 4 * fabsf(x - .5f);
  if (v->wave == 3)
    return 2 * x - 1 - edge(x, step);
  return (x < .5f ? 1.f : -1.f) + edge(x, step) -
         edge(x < .5f ? x + .5f : x - .5f, step);
}
static float envelope(Voice *v) {
  if (v->age > v->hold) {
    if (!v->tail) {
      v->a = NULL;
      return 0;
    }
    v->envelope *= (float)(v->tail - 1) / v->tail;
    v->tail--;
    return v->envelope;
  }
  if (v->age <= v->attack)
    return (float)v->age / v->attack;
  if (v->age <= v->attack + v->fall)
    return 1 + (v->sustain - 1) * ((float)(v->age - v->attack) / v->fall);
  return v->sustain;
}
static float preset(Voice *v) {
  Preset *a = v->a;
  if (a->sample) {
    Sample *s = &samples[a->sample - 1];
    if (v->cursor >= s->length) {
      if (s->loop < 0) {
        v->a = NULL;
        return 0;
      }
      v->cursor = s->loop + fmod(v->cursor - s->length, s->length - s->loop);
    }
    int i = (int)v->cursor;
    float fraction = (float)(v->cursor - i);
    int j = i + 1 < s->length ? i + 1 : s->loop;
    float next = j < 0 ? 0 : s->pcm[j];
    v->cursor += v->stride;
    return (s->pcm[i] + fraction * (next - s->pcm[i])) / 32768.f;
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
  return result;
}
// Time is stored in the same integer units as the beat clock. Each voice
// retains its own curves and rate through revisions and release tails.
static float value_at(const Lane *m, int64_t elapsed) {
  int64_t span = (int64_t)m->beats * rate * 60;
  if (m->shape == SINE || m->shape == TRIANGLE)
    elapsed %= span;
  else if (elapsed >= span)
    return (float)m->to;
  float t = (float)((double)elapsed / span);
  if (m->shape == SINE)
    t = .5f - .5f * cosf(6.283185307f * t);
  if (m->shape == TRIANGLE)
    t = 1 - fabsf(2 * t - 1);
  if (m->shape == EASE)
    t = t * t * (3 - 2 * t);
  return m->from + (m->to - m->from) * t;
}
// A state-variable filter keeps its integrator state as cutoff changes.
static float sweep(Voice *v, float x) {
  float hz = value_at(&v->lanes[CUTOFF], v->elapsed);
  float g = tanf(3.14159265f * fminf(.45f, hz / rate));
  float high =
      (x - (v->damping + g) * v->z1 - v->z2) / (1 + g * (g + v->damping));
  float band = g * high + v->z1;
  float low = g * band + v->z2;
  v->z1 = band + g * high;
  v->z2 = low + g * band;
  return v->high ? high : low;
}
static float sound(Voice *v) {
  v->age++;
  if (v->adsr) {
    v->envelope = envelope(v);
    if (!v->a)
      return 0;
  } else {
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
  }
  float result = v->wave ? oscillator(v) : preset(v);
  if (v->lanes[CUTOFF].beats)
    result = sweep(v, result);
  else if (v->b0) {
    float x = result;
    result = v->b0 * x + v->z1;
    v->z1 = v->b1 * x - v->a1 * result + v->z2;
    v->z2 = v->b0 * x - v->a2 * result;
  }
  float gain = v->gain;
  if (v->fadeFrames) {
    if (v->age > v->fadeFrames) {
      v->fadeFrames = 0;
      gain = v->gain = v->target;
    } else {
      gain += (v->target - gain) * ((float)(v->age - 1) / v->fadeFrames);
    }
  }
  if (v->lanes[PAN].beats)
    v->pan = (100 + value_at(&v->lanes[PAN], v->elapsed)) * .005f;
  if (v->lanes[ROOM].beats)
    v->room = value_at(&v->lanes[ROOM], v->elapsed) * .01f;
  if (v->lanes[LEVEL].beats)
    gain *= value_at(&v->lanes[LEVEL], v->elapsed) * .01f;
  v->elapsed += v->tempo;
  return result * v->envelope * gain;
}
float *render(int n) {
  if (!between(n, 1, BLOCK))
    return NULL;
  attacks = sounding = 0;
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
    float input[TRACKS] = {0}, space = 0;
    for (int i = 0; i < VOICES; i++) {
      Voice *v = &voices[i];
      if (!v->a)
        continue;
      float x = sound(v);
      // Ignore tails from earlier cues and earlier notes on this row.
      if (v->revision == version && v->position == position[v->owner] &&
          fabsf(x) > .00001f)
        sounding |= 1 << v->owner;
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
        a += left * v->send;
        b += right * v->send;
        input[v->owner] += x * v->tap;
        space += x * v->room;
      }
    }
    float wetL = 0, wetR = 0;
    for (int i = 0; i < sendCount; i++) {
      int id = sends[i];
      Tap *tap = &taps[id];
      float x = tap->age < tap->length
                    ? 0
                    : tap->data[(head + DELAY - tap->length) % DELAY];
      if (tap->age < tap->length)
        tap->age++;
      if (fabsf(x) < 1e-12f)
        x = 0;
      tap->data[head] = input[id] + tap->feedback * x;
      wetL += .5f * x;
      wetR += .5f * x;
    }
    if (roomActive)
      reverb(space, &wetL, &wetR);
    if (wetFade) {
      float t = (float)wetFade-- / (rate / 250);
      wetL += (fadeL - wetL) * t;
      wetR += (fadeR - wetR) * t;
    }
    lastWetL = wetL;
    lastWetR = wetR;
    l += wetL;
    r += wetR;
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
