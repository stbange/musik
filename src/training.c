#include "engine.h"
#include <string.h>

// Compare the same two loops used by the scene, in twelfths of a beat.
// One-time placements don't take part in a recurring meeting.
static int pair(int ids[2], int periods[2]) {
  int count = 0;
  for (int i = 0; i < active.count && count < 2; i++) {
    Track *t = &active.rows[i];
    if (t->at >= 0)
      continue;
    ids[count] = i;
    periods[count++] = t->length * (12 / t->division);
  }
  if (count < 2)
    return 0;
  int a = periods[0], b = periods[1];
  while (b) {
    int r = a % b;
    a = b;
    b = r;
  }
  return periods[0] / a * periods[1];
}

int meeting_ticks(void) {
  int ids[2], periods[2];
  return pair(ids, periods);
}

// Facts from the rendered block only. The host knows which version was
// deliberately launched. Never call Lua or touch the editor on the audio
// thread.
int evidence(void) {
  int flags = 0;
  if (!state(6))
    return 0;
  for (int i = 0; i < active.count; i++) {
    int slot = attack_slot(i);
    if (slot < 0)
      continue;
    Track *r = &active.rows[i];
    Cell *c = &r->cells[slot];
    if (slot == 2 && !strcmp(bank[r->preset].name, "glass") &&
        c->note[0] + r->transpose + attack_shift(i) == 76)
      flags |= 1;
    if (r->gain == 50)
      flags |= 32;
    if (r->chance == 65)
      flags |= 64;
    if (c->count > 1)
      flags |= 128;
    if (r->division == 2)
      flags |= 256;
  }
  int ids[2], p[2];
  int ticks = pair(ids, p);
  if (ticks && attack_slot(ids[0]) == 0 && attack_slot(ids[1]) == 0) {
    if (p[0] == 48 && p[1] == 48)
      flags |= 2;
    if (ticks == 144 && p[0] != p[1])
      flags |= 16;
  }
  return flags;
}

// Index by musical tick so different cell grids can express the same bar.
// Compare musical events directly. No audio buffers or draft text are retained.
typedef struct {
  int seed, tempo;
  struct {
    unsigned short duration;
    unsigned char preset, count, notes[4];
  } events[TRACKS][48];
} Bar;
static Bar first, current;
static int attempt, revision, result, finish, previous[TRACKS],
    firstShift[TRACKS];
static bool varied, began[TRACKS], peak[TRACKS][LANES], end[TRACKS][LANES];

static bool sweep_complete(int row, bool heard, double beat) {
  Track *r = &active.rows[row];
  double t = beat - (r->at < 0 ? 0 : r->at);
  if (t < 0)
    return false;
  if (heard && t < 1)
    began[row] = true;
  if (!began[row])
    return false;
  for (int j = 0; j < LANES; j++) {
    Lane *m = &r->lanes[j];
    if (m->beats < 4 || m->from == m->to)
      continue;
    if (heard && t >= m->beats * .5 - .5 && t < m->beats * .5 + .5)
      peak[row][j] = true;
    if (heard && t >= m->beats - 1 && t < m->beats)
      end[row][j] = true;
    bool loop = m->shape == SINE || m->shape == TRIANGLE;
    if (t >= m->beats && end[row][j] && (!loop || peak[row][j]))
      return true;
  }
  return false;
}
static void remember(int i, int pos, int slot, int shift) {
  Track *t = &active.rows[i];
  int tick = (t->at < 0 ? 0 : t->at) * 12 + pos * 12 / t->division;
  if (tick >= 48)
    return;
  if (t->choices > 1) {
    if (firstShift[i] == 100)
      firstShift[i] = shift;
    else if (firstShift[i] != shift)
      varied = true;
  }
  Cell *c = &t->cells[slot];
  current.events[i][tick].preset = t->preset;
  current.events[i][tick].duration = gate_steps(t, slot) * 12 / t->division;
  current.events[i][tick].count = c->count;
  for (int j = 0; j < c->count; j++)
    current.events[i][tick].notes[j] = c->note[j] + t->transpose + shift;
}

static int begin(int goal) {
  if (state(3) > 0 && goal != TURN)
    return NEED_RESTART;
  finish = 0;
  for (int i = 0; i < active.count; i++) {
    Track *t = &active.rows[i];
    if (t->sound.mute || !t->chance)
      continue;
    if (goal == TURN && t->every >= 2 && t->transform != SKIP)
      return LISTENING;
    if (goal == REPEAT_BAR && t->choices > 1)
      return LISTENING;
    if (goal == SWEEP)
      for (int j = 0; j < LANES; j++) {
        Lane *m = &t->lanes[j];
        int last = (t->at < 0 ? 0 : t->at) + m->beats;
        if (m->beats >= 4 && m->from != m->to && last > finish)
          finish = last;
      }
  }
  return finish ? LISTENING : NEED_RULE;
}

// Called after each rendered block of a deliberate cue. Selecting a mission
// or retrying changes the session, while a second cue keeps the reference.
int rehearse(int goal, int session) {
  if (goal < SWEEP || goal > REPEAT_BAR || !state(0))
    return WAITING;
  if (session != attempt || state(0) != revision) {
    if (session != attempt)
      first.seed = 0;
    attempt = session;
    revision = state(0);
    result = begin(goal);
    memset(began, 0, sizeof began);
    memset(peak, 0, sizeof peak);
    memset(end, 0, sizeof end);
    for (int i = 0; i < TRACKS; i++) {
      previous[i] = -1;
      firstShift[i] = 100;
    }
    memset(&current, 0, sizeof current);
    current.seed = active.seed;
    current.tempo = active.tempo;
    varied = false;
  }
  if (result != LISTENING)
    return result;
  double beat = state(3) + phase();
  for (int i = 0; i < active.count; i++) {
    int slot, shift;
    int pos = heard_step(i, &slot, &shift);
    if (goal == SWEEP && sweep_complete(i, pos >= 0, beat))
      return result = PASSED;
    if (pos < 0 || previous[i] == pos)
      continue;
    previous[i] = pos;
    Track *t = &active.rows[i];
    if (goal == TURN && t->every >= 2) {
      int pass = pos / t->length + 1;
      if (pass % t->every)
        began[i] = true;
      else if (began[i] && slot != pos % t->length)
        return result = PASSED;
    }
    if (goal == REPEAT_BAR)
      remember(i, pos, slot, shift);
  }
  if (goal == SWEEP && beat >= finish)
    return result = MISSED_SWEEP;
  if (goal == REPEAT_BAR && beat >= 4) {
    if (!varied)
      return result = NEED_VARIATION;
    if (first.seed)
      return result = memcmp(&current, &first, sizeof first) == 0
                          ? PASSED
                          : DIFFERENT_BAR;
    first = current;
    result = SAVED_BAR;
  }
  return result;
}
