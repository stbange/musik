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
