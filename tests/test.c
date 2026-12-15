#include "engine.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define CHECK(x)                                                               \
  do {                                                                         \
    if (!(x)) {                                                                \
      fprintf(stderr, "%d: %s\n", __LINE__, #x);                               \
      exit(1);                                                                 \
    }                                                                          \
  } while (0)
extern int lessons(const char *);
extern const char *lesson(int, int, int);
static char file[65536];
static char *load(const char *path) {
  FILE *f = fopen(path, "rb");
  CHECK(f);
  file[fread(file, 1, sizeof file - 1, f)] = 0;
  fclose(f);
  return file;
}
static void frames(int n) {
  while (n > 0) {
    int k = n > 431 ? 431 : n;
    float *out = render(k);
    for (int i = 0; i < 2 * k; i++)
      CHECK(isfinite(out[i]) && fabsf(out[i]) <= 1);
    n -= k;
  }
}
static void song_changes(void) {
  stop();
  CHECK(!*parse("tempo 80\nhaze [D3 - - -]"));
  commit(1, SONG, 0);
  frames(12000);
  CHECK(!*parse("tempo 120\nbell [.]"));
  commit(2, SONG, 0);
  CHECK(frames_left() == 24000);
  frames(24000);
  CHECK(state(0) == 1 && state(5) == 80);
  float *tail = render(1200);
  CHECK(state(0) == 2 && state(5) == 120 && state(2) == 1 && state(3) == 0);
  CHECK(frames_left() == 22800 && state(4) == 1 && !state(7));
  float sum = 0;
  for (int i = 0; i < 2400; i++)
    sum += fabsf(tail[i]);
  CHECK(sum > .1f);
  // Old notes and delayed feedback must both be gone, even after a full
  // trip around the delay buffer.
  for (int k = 0; k < 100; k++) {
    float *silence = render(BLOCK);
    for (int i = 0; i < BLOCK * 2; i++)
      CHECK(silence[i] == 0);
  }
  stop();
  for (int n = 0; n <= 100; n++) {
    int tempo = n % 2 ? 120 : 80;
    CHECK(
        !*parse(tempo == 80 ? "tempo 80\nhaze [D3]" : "tempo 120\nglass [A4]"));
    commit(n + 1, SONG, 0);
    frames(1);
    CHECK(state(0) == n + 1 && state(2) == n && state(3) == 0 &&
          state(5) == tempo);
    CHECK(state(4) == n + 1 && state(6) == 1);
    frames(48000 * 60 / tempo - 1);
    CHECK(!frames_left() && state(4) == n + 1);
  }
  stop();
}
int main(void) {
  CHECK(!*lesson(1, 1, 1));
  CHECK(!lessons(NULL));
  CHECK(!lessons("bad"));
  CHECK(!lessons("io.open('unused')"));
  CHECK(!lessons("local x='1234' for i=1,20 do x=x..x end"));
  CHECK(lessons("function mission() while true do end end"));
  CHECK(!*lesson(1, 1, 1));
  CHECK(lessons("function mission() return 'v'..MUSIK_API end"));
  CHECK(!strcmp(lesson(1, 1, 1), "v1"));
  CHECK(lessons("function mission() return os.clock() end"));
  CHECK(!*lesson(1, 1, 1));
  CHECK(!lessons("while true do end"));
  CHECK(lessons("function mission() return nil end"));
  CHECK(!*lesson(1, 1, 0));
  CHECK(lessons(load("docs/scripts/mission.lua")));
  for (int i = 1; i <= 12; i++) {
    CHECK(*lesson(i, 0, 0) && *lesson(i, 1, 0));
    for (int j = 3; j <= 6; j++)
      CHECK(*lesson(i, j, 0));
    CHECK(!*lesson(i, 2, 0) && !strcmp(lesson(i, 2, 1 << (i - 1)), "lit"));
  }
  CHECK(!*lesson(13, 0, 0));
  CHECK(!setup("bad", 48000) && !setup("", 0));
  CHECK(!setup("x 0 1 1 1 0 0 1 0\nx 0 1 1 1 0 0 1 0", 48000));
  CHECK(setup(load("docs/assets/voices.txt"), 48000) == 128);
  song_changes();
  const char *bad[] = {"",
                       "tempo 2",
                       "tempo 99 seed -",
                       "tempo 99 seed 0",
                       "tempo 99 seed 1000000",
                       "tempo 55 seed 999999999",
                       "tempo 80\nhaze []",
                       "tempo 77\nbad [D4]",
                       "tempo 77\nhaze [D4",
                       "tempo 77\nhaze D4",
                       "tempo 77\nhaze [-]",
                       "tempo 77\nhaze [B]",
                       "tempo 80\nhaze [A3B4]",
                       "tempo 80\nhaze [X3]",
                       "tempo 80\nhaze [x] step 1/5",
                       "tempo 80\nhaze [x] vol 120",
                       "tempo 80\nhaze [x] chance -5",
                       "tempo 80\nhaze [x] transpose -13",
                       "tempo 80\nhaze [x] transpose +",
                       "tempo 80\nhaze [x] at 2",
                       "tempo 80\nhaze [x] at 0.1",
                       "tempo 80\nhaze [x] at 1.0",
                       "tempo 80\nhaze [x] at 1.5",
                       "tempo 80\nhaze [x] at 25001.1",
                       "tempo 80\nhaze [x] at 1.1.1",
                       "tempo 80\nhaze [x] junk",
                       "tempo 80\nhaze [C2+D2+D2+D2+D2]"};
  for (int i = 0; i < (int)(sizeof bad / sizeof bad[0]); i++)
    CHECK(*parse(bad[i]));
  memset(input(), 'a', MAX_TEXT + 1);
  input()[MAX_TEXT + 1] = 0;
  CHECK(*parse(input()));
  strcpy(file, "tempo 88\nhaze [");
  for (int i = 0; i < 65; i++)
    strcat(file, "x ");
  CHECK(*parse(file));
  strcpy(file, "tempo 88\n");
  for (int i = 0; i < 13; i++)
    strcat(file, "haze [x]\n");
  CHECK(*parse(file));
  commit(1, 1, 0);
  CHECK(!state(1));
  CHECK(!render(3000));
  CHECK(!phase());
  CHECK(!frames_left());
  frames(30);
  char before[MAX_TEXT + 1];
  strcpy(
      before,
      load("openspec/changes/add-first-live-loop/examples/first-loop.musik"));
  CHECK(!strcmp(before, load("docs/assets/start.musik")));
  char *s = before;
  CHECK(!*parse(s));
  CHECK(field(-1, 0, 0) == 2 && field(-1, 0, 1) == 80 && field(-1, 0, 2) > 0);
  CHECK(field(0, -1, 4) == 4 && field(2, 0, 0) < 0 && field(0, 4, 0) < 0);
  CHECK(!strncmp(s + field(1, 2, 0), "D5", 2) &&
        field(1, 2, 1) - field(1, 2, 0) == 2);
  commit(1, 1, 0);
  frames(48000);
  CHECK(frames_left() == 24000);
  CHECK(state(4) == 2 && state(2) == 1 && state(3) == 1 &&
        fabs(phase() - 1. / 3) < 1e-6);
  CHECK(!*parse("# Łódź\r\ntempo 80\r\nhaze [D3 - - -]\nglass [A4 . E5]"));
  CHECK(!*parse(load(
      "openspec/changes/add-first-live-loop/examples/after-launch.musik")));
  CHECK(draft.rows[1].cells[2].note[0] == 76);
  commit(2, 0, 0);
  commit(3, 0, 0);
  cancel();
  CHECK(!state(1));
  commit(4, 0, 0);
  CHECK(*parse("incomplete"));
  commit(5, 0, 0);
  frames(24000);
  CHECK(state(0) == 1 && state(1) == 4);
  frames(1);
  CHECK(state(0) == 4 && state(4) == 3 && state(3) == 2);
  CHECK(active.rows[1].cells[2].note[0] == 76);
  frames(432000 - 72001);
  CHECK(state(4) == 11);
  frames(1);
  CHECK(state(4) == 13);
  CHECK(!*parse("tempo 137 seed 3\nkick [x] step 1/2 vol 30\ndust [x .] step "
                "1/3\nharp [C#4+Bb3+F4] chance 0\nhalo [A3]"));
  commit(7, 1, 5);
  frames(140000);
  CHECK(state(0) == 7 && state(3) > 5);
  for (int i = 0; i < total; i++) {
    snprintf(file, sizeof file, "tempo 240\n%s [D4]", bank[i].name);
    CHECK(!*parse(file));
    stop();
    CHECK(!*parse(file));
    commit(1, 1, 0);
    float *out = render(2048);
    double energy = 0;
    for (int k = 0; k < 4096; k++)
      energy += out[k] * out[k];
    CHECK(energy > 0 && isfinite(energy));
  }
  // The source chord stays put. Transposition must sound exactly like
  // spelling the shifted pitches, even at a nonzero replay offset.
  stop();
  CHECK(!*parse("tempo 80\nglass [D4+F4] transpose +12 at 6.1"));
  CHECK(field(0, -1, 9) == 12 && field(0, -1, 10) == 20);
  CHECK(draft.rows[0].cells[0].note[0] == 62);
  commit(1, 1, 20);
  float chord[2 * BLOCK];
  memcpy(chord, render(BLOCK), sizeof chord);
  stop();
  CHECK(!*parse("tempo 80\nglass [D5+F5]"));
  CHECK(field(0, -1, 10) == -1);
  commit(2, 1, 0);
  CHECK(!memcmp(chord, render(BLOCK), sizeof chord));
  stop();
  CHECK(!*parse("tempo 80\nglass [D6+F6] transpose -12"));
  commit(3, 1, 0);
  CHECK(!memcmp(chord, render(BLOCK), sizeof chord));

  // Three triplets just once, retaining section phase through a revision.
  stop();
  CHECK(!*parse("tempo 80\nglass [C4 D4 E4] step 1/3 at 1.3"));
  commit(1, 1, 0);
  frames(36001);
  commit(2, 0, 0);
  frames(35999);
  CHECK(!state(4));
  for (int i = 1; i <= 3; i++) {
    frames(1);
    CHECK(state(4) == i);
    CHECK(pulse() > .99 && pulse() <= 1);
    frames(5999);
    CHECK(fabs(pulse() - .125) < 1e-6);
    frames(6000);
    CHECK(pulse() == 0);
  }
  frames(72000);
  CHECK(state(4) == 3);
  stop();
  CHECK(!*parse("tempo 80\nglass [C4] at 1.3"));
  commit(1, 1, 3);
  frames(36001);
  CHECK(!state(4));
  CHECK(!*parse("tempo 80\nglass [Bb3+D4+F4+A4 - .] transpose -2"));
  CHECK(field(0, 0, 2) == 56 && field(0, 0, 3) == 60 && field(0, 0, 4) == 63 &&
        field(0, 0, 5) == 67);
  CHECK(field(0, 0, 6) == -1 && field(0, 1, 2) == -1 && field(0, 2, 5) == -1 &&
        field(0, 0, INT32_MAX) == -1);
  // Attacks are emitted once, after chance, gain and placement checks.
  stop();
  CHECK(!*parse("tempo 80\nglass [E4 .] transpose 12\nhaze [x] chance 0\n"
                "glass [E5] vol 0\nharp [D4 -] at 1.2"));
  CHECK(field(0, 0, 2) == 76 && field(0, 1, 2) == -1);
  commit(1, 1, 0);
  frames(1);
  CHECK(state(6) == 1 && state(7) == 1);
  frames(35999);
  CHECK(!state(6) && state(7) == 1);
  frames(1);
  CHECK(state(6) == 8 && state(7) == 8);
  frames(35999);
  frames(1);
  CHECK(state(6) == 1 && state(7) == 1);
  stop();
  CHECK(!state(6) && !state(7) && !pulse());
  CHECK(!evidence());
  CHECK(attack_slot(-1) == -1 && attack_slot(TRACKS) == -1);
  CHECK(!*parse("tempo 80\nbell [C4] at 2.1\nhaze [C4 - - -]\nglass [A4 . E4] "
                "transpose 12"));
  commit(1, 1, 0);
  frames(1);
  CHECK(meeting_ticks() == 144 && evidence() == 16);
  frames(71999);
  frames(1);
  CHECK(attack_slot(2) == 2 && evidence() == 1);
  stop();
  CHECK(!*parse(
      "tempo 80\nbell [C4 . . .]\nharp [A4 . C4 . F4 . C4 .] step 1/2"));
  commit(2, 1, 0);
  frames(1);
  CHECK(meeting_ticks() == 48 && evidence() == (2 | 256));
  stop();
  CHECK(!*parse("tempo 80 seed 3\nhaze [D4+A4] vol 50 chance 65"));
  commit(3, 1, 0);
  frames(1);
  CHECK(!meeting_ticks() && evidence() == (32 | 64 | 128));
  CHECK(pulse() > .49 && pulse() < .5);
  stop();
  CHECK(setup(load("docs/assets/voices.txt"), 44100) == 128);
  CHECK(!*parse("tempo 137\nhaze [.]"));
  commit(1, 1, 0);
  frames(44100 * 30);
  CHECK(state(2) == 68 && fabs(phase() - .5) < 1e-6);
  puts("Clock, score, DSP, instruments, launch snapshots and Lua missions "
       "passed");
}
