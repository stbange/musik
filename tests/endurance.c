// Compare every onset to a rational reference, independent of render
// boundaries.
#include "engine.h"
#include <stdio.h>
#include <stdlib.h>

enum { HZ = 44100, BPM = 137, BEATS = BPM * 30 };
static int base, expected[3], total_events;

void trace_event(int frame, int note) {
  const int pitches[] = {50, 69, 74}, periods[] = {4, 3, 3};
  int row = 0;
  while (row < 3 && pitches[row] != note)
    row++;
  if (row == 3 || expected[row] >= BEATS)
    exit(1);
  int64_t ideal = ((int64_t)expected[row] * HZ * 60 + BPM - 1) / BPM;
  if (base + frame != ideal) {
    fprintf(stderr, "Pitch %d on beat %d at frame %d, expected %lld\n", note,
            expected[row], base + frame, (long long)ideal);
    exit(1);
  }
  expected[row] += periods[row];
  total_events++;
}

static void trial(int irregular) {
  stop();
  if (*parse("tempo 137\nhaze [D3 - - -]\nglass [A4 . D5]"))
    exit(1);
  commit(1, 1, 0);
  total_events = expected[0] = expected[1] = 0;
  expected[2] = 2;
  const int end = HZ * 60 * 30;
  uint32_t seed = 123;
  base = 0;
  while (base < end) {
    seed = 1664525u * seed + 1013904223u;
    int n = irregular ? 1 + (int)(seed >> 21) : 128;
    if (n > end - base)
      n = end - base;
    if (!render(n))
      exit(1);
    base += n;
  }
  for (int j = 0; j < 3; j++)
    if (expected[j] < BEATS)
      exit(1);
  printf("%s buffers, %d onsets, %d frames, all within one frame\n",
         irregular ? "irregular" : "fixed", total_events, end);
}
int main(void) {
  char data[65536];
  FILE *f = fopen("docs/assets/voices.txt", "rb");
  if (!f)
    return 1;
  data[fread(data, 1, sizeof data - 1, f)] = 0;
  fclose(f);
  if (!setup(data, HZ))
    return 1;
  trial(0);
  trial(1);
}
