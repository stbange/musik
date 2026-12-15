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
static void patterns_and_fades(void) {
  const char *s =
      "tempo 137 seed 47\r\npattern drift = glass [A4 . D5] step 1/3 vol 0 to "
      "80 over 8 # motif\r\ndrift\r\ndrift step 1/2 vol 55 transpose 7 at 3.2";
  CHECK(!*parse(s));
  CHECK(field(-1, -1, 3) == 1 && !strncmp(s + field(-1, 0, 3), "drift", 5));
  CHECK(field(-1, 1, 3) == -1 && draft.count == 2);
  CHECK(field(0, -1, 11) == 1 && field(1, -1, 11) == 1);
  CHECK(field(0, -1, 12) == 8 && field(0, -1, 13) == 80);
  CHECK(field(1, -1, 12) == 0 && field(1, -1, 13) == 0);
  CHECK(field(0, 2, 0) == field(1, 2, 0) &&
        !strncmp(s + field(1, 2, 0), "D5", 2));
  CHECK(field(0, -1, 6) == 3 && field(1, -1, 6) == 2 && field(1, -1, 7) == 55);
  CHECK(field(0, 2, 2) == 74 && field(1, 2, 2) == 81 && field(1, -1, 10) == 9);
  CHECK(field(0, -1, 0) > field(0, -1, 5) && field(1, -1, 1) == (int)strlen(s));
  const char *bad[] = {
      "pattern 3a = glass [D4]\n3a",
      "pattern tempo = bell [D4]\ntempo",
      "pattern pattern = bell [D4]\npattern",
      "pattern very_long_long_long_name_longer_than_32 = bell [A4]",
      "pattern x bell [A4]",
      "pattern x = x\nx",
      "pattern a = b\npattern b = a\na",
      "pattern a = bell [D4]\npattern a = haze [D3]\na",
      "pattern a = haze [D3] at 1.1\na",
      "pattern a = bell [D4]",
      "bell [D4]\npattern a = bell [D4]\na",
      "drift",
      "bell [D4] vol 85 to 101 over 2",
      "bell [D4] vol 6 to 10",
      "bell [D4] vol 10 to 80 over 0",
      "bell [D4] vol 20 to 90 over 4097"};
  for (int i = 0; i < (int)(sizeof bad / sizeof *bad); i++) {
    snprintf(file, sizeof file, "tempo 80\n%s", bad[i]);
    CHECK(*parse(file));
  }
  strcpy(file, "tempo 80\n");
  for (int i = 0; i < 33; i++)
    sprintf(file + strlen(file), "pattern a%d = glass [A4]\n", i);
  CHECK(*parse(file));
  CHECK(!*parse("tempo 80\npattern\ta=bell[A4]\npattern ab=haze[D4]\nab\na"));
  CHECK(field(0, -1, 11) == 2 && field(1, -1, 11) == 1);
  // A pair of linked layers must render like their literal expansion.
  float ref[BLOCK * 2];
  stop();
  CHECK(!*parse(s));
  commit(1, SECTION, 9);
  memcpy(ref, render(BLOCK), sizeof ref);
  stop();
  CHECK(!*parse("tempo 137 seed 47\nglass [A4 . D5] step 1/3 vol 80\nglass [A4 "
                ". D5] step 1/2 vol 55 transpose 7 at 3.2"));
  commit(2, SECTION, 9);
  CHECK(!memcmp(ref, render(BLOCK), sizeof ref));

  // No sends. Undo the soft limiter to check every frame of a held note.
  CHECK(setup("tone 0 1 0 1 0 0 1 0", 8000) == 1);
  CHECK(!*parse("tempo 240\ntone [D4 -]"));
  commit(1, SECTION, 0);
  memcpy(ref, render(BLOCK), sizeof ref);
  for (int rise = 0; rise <= 1; rise++) {
    stop();
    CHECK(!*parse(rise ? "tempo 240\ntone [D4 -] vol 0 to 100 over 1 at 2.1"
                       : "tempo 240\ntone [D4 -] vol 100 to 0 over 1"));
    commit(1, SECTION, rise ? 4 : 0);
    float *out = render(BLOCK);
    for (int k = 0; k < 2 * BLOCK; k++) {
      float factor = fminf(1, (k / 2) / 2000.f);
      float dry = ref[k] / (1 - fabsf(ref[k]));
      float sample = out[k] / (1 - fabsf(out[k]));
      CHECK(fabsf(sample - dry * (rise ? factor : 1 - factor)) < .000001f);
    }
    frames(2000);
    CHECK(state(4) == 1);
  }
  stop();
  CHECK(!*parse("tempo 240\ntone [D4] vol 100 to 0 over 2"));
  commit(1, SECTION, 1);
  frames(2001);
  CHECK(state(4) == 1 && !state(7));
  stop();
}

static void play_sound(const char *options) {
  stop();
  snprintf(file, sizeof file, "tempo 240\ntone [A4] at 1.1 %s", options);
  CHECK(!*parse(file));
  commit(1, SECTION, 0);
}

static float linear(float value) { return value / (1 - fabsf(value)); }

static float energy(const char *options) {
  play_sound(options);
  float *samples = render(1600);
  float total = 0;
  for (int i = 400; i < 3200; i++)
    total += samples[i] * samples[i];
  return total;
}

static void test_sound(void) {
  CHECK(setup("tone 0 1 0 1 0 0 1 0", 8000) == 1);
  const char *invalid[] = {"wave brass",       "wave sineenv 20 30 55 60",
                           "env 5 0 20",       "env 0 0 101 12",
                           "env 5001 0 10 5",  "env 1 5001 10 5",
                           "env 1 0 10 10001", "low 19 50",
                           "high 20001 0",     "low 50 101",
                           "pan -101",         "pan +",
                           "delay 0 12 0",     "delay 1001 20 0",
                           "delay 1 86 0",     "delay 30 20 101",
                           "room 101",         "mute solo",
                           "room 30 pan 0",    "env 1 2 3 0"};
  for (int i = 0; i < (int)(sizeof invalid / sizeof *invalid); i++) {
    snprintf(file, sizeof file, "tempo 80\ntone [A3] %s", invalid[i]);
    CHECK(strstr(parse(file), "Line 2"));
  }
  CHECK(*parse("tempo 80\npattern p = tone [A4] solo\np"));
  const char *linked = "tempo 80\npattern p = tone [A4]\np wave sine high 400 "
                       "12 pan -100 solo  # private\np pan 100";
  CHECK(!*parse(linked));
  CHECK(!strncmp(linked + field(0, -1, 14), "wave", 4) &&
        !strcmp(linked + field(0, -1, 15), "  # private\np pan 100"));
  commit(1, SECTION, 0);
  float *block = render(100);
  CHECK(state(6) == 1 && state(4) == 1 && block[0] != 0 && block[1] == 0);
  CHECK(*parse("tempo 80\ntone [A4] delay 90 101 0"));
  commit(2, SECTION, 0);
  CHECK(state(0) == 1 && !state(1));
  CHECK(!*parse("tempo 80\ntone [D4] mute\ntone [D4] pan +100"));
  commit(3, REVISION, 0);
  frames(frames_left());
  block = render(500);
  CHECK(state(0) == 3 && state(6) == 2 && block[800] == 0 && block[801] != 0);

  // Compare the envelope to an otherwise identical steady oscillator.
  float ref[BLOCK * 2];
  stop();
  CHECK(!*parse("tempo 240\ntone [A4 -] wave sine"));
  commit(1, SECTION, 0);
  memcpy(ref, render(2048), sizeof ref);
  play_sound("wave sine env 50 50 25 10");
  block = render(2048);
  for (int i = 0; i < 2048; i++) {
    int n = i + 1;
    float level = n <= 400    ? n / 400.f
                  : n <= 800  ? 1 - .75f * (n - 400) / 400.f
                  : n <= 1880 ? .25f
                  : n <= 1960 ? .25f * (1960 - n) / 80
                              : 0;
    CHECK(fabsf(linear(block[2 * i]) - level * linear(ref[2 * i])) < .00001f);
  }
  CHECK(energy("wave triangle") > 0);
  CHECK(energy("wave square") > energy("wave saw"));
  CHECK(energy("wave sine low 80 0") < .01f * energy("wave sine low 1800 0"));
  CHECK(energy("wave sine high 2000 0") < .01f * energy("wave sine high 80 0"));
  CHECK(energy("low 440 90") > energy("low 440 0"));
  // A 1 ms burst gives two exact, isolated taps at 100 and 200 ms.
  play_sound("wave sine env 0 1 0 1 delay 100 50 100");
  memcpy(ref, render(2000), 4000 * sizeof(float));
  for (int i = 0; i < 400; i++) {
    CHECK(fabsf(linear(ref[1600 + i]) - linear(ref[i])) < .000001f);
    CHECK(fabsf(linear(ref[3200 + i]) - .5f * linear(ref[i])) < .000001f);
  }
  CHECK(ref[0] != 0 && ref[1598] == 0 && ref[1600] != 0);
  play_sound("wave saw env 0 1 0 1 room 80");
  block = render(2000);
  CHECK(block[472] == 0 && block[474] != 0);
  float early = 0;
  for (int i = 474; i < 4000; i++)
    early += fabsf(block[i]);
  CHECK(early > .1f);
  frames(8000);
  block = render(2000);
  float late = 0;
  for (int i = 0; i < 4000; i++)
    late += fabsf(block[i]);
  CHECK(late > 0 && late < early);

  // Saturate all 64 voices, then switch to an empty song. Even a new
  // room and delay reading the same slots must never revive the last mix.
  strcpy(file, "tempo 240");
  for (int i = 0; i < TRACKS; i++)
    strcat(file, "\ntone [C3+G3+C4+E4] step 1/4 wave square env 0 0 100 10000 "
                 "low 20000 100 delay 1000 85 100 room 100");
  stop();
  CHECK(!*parse(file));
  commit(1, SONG, 0);
  frames(12000);
  CHECK(state(4) == 24 * TRACKS * 4);
  CHECK(!*parse("tempo 120\ntone [.] delay 1000 85 100 room 100"));
  commit(2, SONG, 0);
  frames(200);
  for (int i = 0; i < 10; i++) {
    block = render(BLOCK);
    for (int j = 0; j < 2 * BLOCK; j++)
      CHECK(block[j] == 0);
  }
  stop();
  CHECK(!*parse("tempo 80\ntone [.] delay 1000 85 100 room 100"));
  commit(1, SECTION, 0);
  frames(8000);
  block = render(BLOCK);
  for (int j = 0; j < 2 * BLOCK; j++)
    CHECK(block[j] == 0);
  stop();
  CHECK(setup(load("docs/assets/voices.txt"), 48000) == 128);
  CHECK(!*parse(load("docs/assets/harbor.musik")));
  commit(1, SECTION, 0);
  frames(240000);
  CHECK(state(4) > 8);
  stop();
}

static void test_samples(void) {
  CHECK(setup(load("docs/assets/voices.txt"), 44100) == 128);
  unsigned char *wav = (unsigned char *)load("docs/assets/silk.wav");
  const int size = 44144;
  const char *entry = "silk 57 0 22050";
  CHECK(!sample_add(entry, wav, 3) && !sample_add(entry, wav, size - 2));
  for (int i = 0; i < 44; i++) {
    wav[i] ^= 1;
    CHECK(!sample_add(entry, wav, size));
    wav[i] ^= 1;
  }
  CHECK(!sample_add("../silk 57 0 22050", wav, size));
  CHECK(!sample_add("silk 57 0 22051", wav, size));
  CHECK(!sample_add("silk 57 5 5", wav, size));
  CHECK(!sample_add("silk 57 1 0", wav, size));
  CHECK(!sample_add("silk 0 0 0", wav, size));
  CHECK(!sample_add("silk 57 0 0 extra", wav, size));
  CHECK(!sample_add("glass 57 0 0", wav, size));
  CHECK(sample_add(entry, wav, size) && total == 129);
  CHECK(!sample_add(entry, wav, size));
  // Root note at twice the source sample rate interpolates halfway.
  // An octave higher must play two complete, identical loops per second.
  float ref[BLOCK * 2];
  CHECK(
      !*parse("tempo 80\nsilk [A4 - - -] at 1.1 env 0 0 100 1 delay 100 0 0"));
  commit(1, SECTION, 0);
  memcpy(ref, render(BLOCK), sizeof ref);
  CHECK(ref[2] != 0 && !sample_add("new 69 0 0", wav, size));
  frames(22050 - BLOCK);
  CHECK(!memcmp(ref, render(BLOCK), sizeof ref));
  stop();
  CHECK(
      !*parse("tempo 80\nsilk [A3 - - -] at 1.1 env 0 0 100 1 delay 100 0 0"));
  commit(1, SECTION, 0);
  float *block = render(BLOCK);
  for (int i = 0; i < BLOCK / 2; i++) {
    CHECK(block[4 * i] == ref[2 * i]);
    CHECK(fabsf(linear(block[4 * i + 2]) -
                .5f * (linear(ref[2 * i]) + linear(ref[2 * i + 2]))) <
          .000001f);
  }
  stop();
  wav = (unsigned char *)load("docs/assets/opal.wav");
  CHECK(sample_add("opal 69 0 0", wav, 61784));
  CHECK(!*parse("tempo 60\nopal [A4 -] at 1.1 delay 1 0 0"));
  commit(1, SECTION, 0);
  block = render(128);
  CHECK(block[40] != 0);
  frames(61740 - 128);
  block = render(BLOCK);
  for (int i = 0; i < 2 * BLOCK; i++)
    CHECK(block[i] == 0);
  stop();
  for (int i = 2; i < 8; i++) {
    char text[32];
    snprintf(text, sizeof text, "opal%d 69 0 0", i);
    CHECK(sample_add(text, wav, 61784));
  }
  CHECK(!sample_add("ninth 69 0 0", wav, 61784));
  CHECK(!*parse("tempo 240\nsilk [G7+A7+B7+C7] step 1/4 transpose 12 room "
                "80\nopal [A4+F4] step 1/4"));
  commit(1, SECTION, 0);
  frames(96000);
  stop();
}

static void automation(void) {
  stop();
  CHECK(setup("tone 0 1 0 1 0 0 1 0", 8000) == 1);
  const char *invalid[] = {"move gain 0 10 1 line",
                           "move cutoff 19 50 2 sine",
                           "move pan -101 20 1 line",
                           "move room 1 101 4 ease",
                           "move level 0 60 0 line",
                           "move level 0 60 4097 ease",
                           "move level 20 40 4 drift",
                           "move room 0 20 8 sine move room 0 10 2 line",
                           "move pan + 20 4 ease",
                           "move pan 0 10 2sine",
                           "move level 0 99999999999 4 ease",
                           "pick",
                           "pick 0 1 2 3 4 5 6 7 8",
                           "pick -13",
                           "pick 12 pick 0",
                           "pick 0+2",
                           "every 0 reverse",
                           "every 65 skip",
                           "every 2 repeat",
                           "every 2 skip every 4 rotate",
                           "at 1.1 every 1 skip"};
  for (size_t i = 0; i < sizeof invalid / sizeof *invalid; i++) {
    snprintf(file, sizeof file, "tempo 240\ntone [A4] %s", invalid[i]);
    CHECK(*parse(file));
  }
  CHECK(*parse("tempo 240\npattern p = tone [A4] pick 0\np"));
  CHECK(*parse("tempo 240\ntone [A4]move room 0 70 4 sine"));
  CHECK(!*parse(
      "tempo 240 seed 7\ntone [A4+C5 - . D5] every 2 reverse pick 0 7 12"));
  int slots[] = {0, 1, 2, 3, 3, 2, 0, 1};
  commit(1, SECTION, 0);
  for (int j = 0; j < 8; j++) {
    int step = field(0, j, 16), shift = step / STEPS - 12;
    CHECK(step % STEPS == slots[j] &&
          (shift == 0 || shift == 7 || shift == 12));
    frames(1);
    CHECK(state(8) == slots[j] && state(9) == -1);
    if (slots[j] == 0 || slots[j] == 3) {
      CHECK(state(6) == 1 && attack_slot(0) == slots[j] &&
            attack_shift(0) == shift);
    } else
      CHECK(!state(6));
    frames(1999);
  }
  CHECK(state(4) == 6 && !attack_shift(TRACKS));
  stop();
  CHECK(!*parse("tempo 240\ntone [A4 - . D5] every 1 rotate"));
  for (int j = 0; j < 4; j++)
    CHECK(field(0, j, 16) % STEPS == (j + 2) % 4);
  CHECK(!*parse("tempo 240\ntone [A4 - . D5] every 2 skip"));
  CHECK(field(0, 4, 16) == -1);
  commit(1, SECTION, 4);
  frames(8000);
  CHECK(state(8) == -1 && !state(4));
  frames(1);
  CHECK(state(8) == 0 && state(4) == 1);
  stop();
  int results[64];
  for (int k = 0; k < 3; k++) {
    snprintf(
        file, sizeof file,
        "tempo 240 seed %d\ntone [A4 - . E4] pick -12 0 +7 every 1 shuffle",
        k == 1 ? 11 : 7);
    CHECK(!*parse(file));
    int seen = 0, changed = 0;
    for (int j = 0; j < 64; j++) {
      int step = field(0, j, 16);
      if (!k)
        results[j] = step;
      changed += results[j] != step;
      seen |= 1 << (step % STEPS);
      if (step % STEPS == 0)
        CHECK(field(0, j + 1, 16) % STEPS == 1);
      if (j % 4 == 3) {
        CHECK(seen == 15);
        seen = 0;
      }
    }
    CHECK(!!changed == (k == 1));
  }
  // Sample-exact stereo and gain across the wrap of a held note.
  float ref[BLOCK * 2];
  CHECK(!*parse("tempo 240\ntone [A4 - - -] pan 0"));
  commit(1, SECTION, 0);
  memcpy(ref, render(BLOCK), sizeof ref);
  stop();
  CHECK(!*parse("tempo 240\ntone [A4 - - -] move pan -100 100 1 triangle move "
                "level 20 100 1 line"));
  commit(1, SECTION, 0);
  float *block = render(BLOCK);
  for (int i = 0; i < BLOCK; i++) {
    float t = i / 2000.f, pan = 1 - fabsf(2 * (t - floorf(t)) - 1);
    float v = 2 * linear(ref[i * 2]) * (.2f + .8f * fminf(1, t));
    CHECK(fabsf(linear(block[i * 2]) - v * (1 - pan)) < .00001f);
    CHECK(fabsf(linear(block[i * 2 + 1]) - v * pan) < .00001f);
  }
  stop();
  // Seek two beats into a placement. A revision must leave its held voice
  // alone.
  CHECK(!*parse("tempo 240\ntone [. . A4 -] at 2.1 move pan -100 100 8 sine "
                "move level 0 100 4 ease"));
  commit(1, SECTION, 6);
  CHECK(!*parse("tempo 240\ntone [. . A4 -] at 2.1 pan -100"));
  for (int k = 0; k < 2; k++) {
    if (k)
      commit(2, REVISION, 0);
    block = render(2000);
    for (int i = 0; i < 2000; i++) {
      float t = (4000 + k * 2000 + i) / 8000.f,
            pan = .5f - .5f * cosf(3.14159265f * t);
      float l = linear(block[2 * i]), r = linear(block[2 * i + 1]);
      CHECK(fabsf((l + r) * pan - r) < .00001f);
      if (!k)
        CHECK(fabsf(l + r - 2 * linear(ref[2 * i]) * t * t * (3 - 2 * t)) <
              .00001f);
    }
  }
  CHECK(state(0) == 2);
  stop();
  CHECK(energy("move cutoff 20 30 4 line") <
        .05f * energy("move cutoff 1000 20000 1 sine"));
  CHECK(energy("high 800 50 move cutoff 3000 3500 1 ease") <
        .05f * energy("high 800 50 move cutoff 20 100 1 triangle"));
  play_sound("wave saw env 0 1 0 1 move room 80 0 1 line");
  block = render(2000);
  CHECK(block[472] == 0 && block[474] != 0);
  stop();
}

static int play_blocks(int goal, int session, int n) {
  int result = 0;
  while (n > 0) {
    int k = n > 128 ? 128 : n;
    frames(k);
    result = rehearse(goal, session);
    n -= k;
  }
  return result;
}
static int cue_bar(const char *text, int goal, int session, int frames) {
  static int id = 20;
  while (frames_left())
    render(frames_left() > BLOCK ? BLOCK : frames_left());
  CHECK(!*parse(text));
  commit(++id, SECTION, 0);
  return play_blocks(goal, session, frames);
}
static void practice_bars(void) {
  stop();
  CHECK(!rehearse(SWEEP, 1));
  CHECK(!setup("", 8000));
  CHECK(setup(load("docs/assets/voices.txt"), 8000) == 128);
  for (int n = 1; n <= 15; n++) {
    const char *target = lesson(n, 7, 0);
    if (*target)
      CHECK(!*parse(target));
    if (n >= SWEEP)
      CHECK(!*parse(lesson(n, 8, 0)));
  }
  // 80 BPM at 8 kHz gives 24,000 frames per bar.
  CHECK(cue_bar(lesson(SWEEP, 7, 0), SWEEP, 2, 23999) == LISTENING);
  CHECK(play_blocks(SWEEP, 2, 1) == PASSED);
  CHECK(!rehearse(12, 2));
  CHECK(cue_bar("tempo 240\nglass [C5] at 1.2 move pan -50 50 4 triangle",
                SWEEP, 2, 10000) == PASSED);
  CHECK(cue_bar("tempo 240\nglass [C5] move room 0 80 4 sine", SWEEP, 2,
                8000) == PASSED);
  CHECK(cue_bar("tempo 240\nglass [C5] move level 80 20 8 line", SWEEP, 2,
                16000) == PASSED);
  CHECK(cue_bar("tempo 240\nglass [C5] move level 20 20 4 ease", SWEEP, 2,
                9000) == NEED_RULE);
  CHECK(cue_bar("tempo 240\nglass [C5] move level 20 80 1 ease", SWEEP, 2,
                9000) == NEED_RULE);
  CHECK(cue_bar("tempo 240\nglass [C5] mute move level 20 80 4 ease\nhaze [A3]",
                SWEEP, 2, 8000) == NEED_RULE);
  CHECK(cue_bar("tempo 240\nglass [C5] chance 0 move room 30 95 4 line", SWEEP,
                2, 8000) == NEED_RULE);
  CHECK(
      cue_bar("tempo 240\nglass [C5] at 1.1 env 0 1 0 1 move room 10 80 4 line",
              SWEEP, 2, 8000) == MISSED_SWEEP);
  CHECK(cue_bar(lesson(TURN, 7, 0), TURN, 3, 12000) == LISTENING);
  CHECK(play_blocks(TURN, 3, 128) == PASSED);
  CHECK(cue_bar("tempo 240\nreed [D4 - . E4] every 2 rotate", TURN, 3, 13000) ==
        PASSED);
  CHECK(cue_bar("tempo 240\nreed [D4 - . E4] every 2 skip", TURN, 3, 18000) ==
        NEED_RULE);
  CHECK(cue_bar("tempo 240\nglass [D4 -] every 2 reverse", TURN, 3, 12000) ==
        LISTENING);
  CHECK(cue_bar("tempo 240\nglass [D4 C5] every 1 reverse", TURN, 3, 12000) ==
        NEED_RULE);
  CHECK(
      cue_bar("tempo 240\nglass [D4 C5] move level 0 0 4 sine every 2 reverse",
              TURN, 3, 16000) == LISTENING);
  const char *pattern = "tempo 240 seed 29\nglass [D4+A4 E4] pick 0 0 7 12";
  CHECK(cue_bar(pattern, REPEAT_BAR, 4, 7999) == LISTENING);
  CHECK(play_blocks(REPEAT_BAR, 4, 1) == SAVED_BAR);
  CHECK(play_blocks(REPEAT_BAR, 4, 10000) == SAVED_BAR);
  CHECK(cue_bar("tempo 240 seed 42\nglass [D4+A4 E4] pick 0 0 7 12", REPEAT_BAR,
                4, 8000) == DIFFERENT_BAR);
  CHECK(cue_bar("tempo 240 seed 29\nglass [D4+G4 E4] pick 0 0 7 12", REPEAT_BAR,
                4, 8000) == DIFFERENT_BAR);
  CHECK(cue_bar("tempo 240 seed 29\nglass [D4+A4 E4] step 1/2 pick 0 0 7 12",
                REPEAT_BAR, 4, 8000) == DIFFERENT_BAR);
  CHECK(cue_bar("tempo 240 seed 29\nharp [D4+A4 E4] pick 0 0 7 12", REPEAT_BAR,
                4, 8000) == DIFFERENT_BAR);
  CHECK(cue_bar(pattern, REPEAT_BAR, 4, 8000) == PASSED);
  CHECK(
      cue_bar("tempo 240 seed 29\nglass [C5 D5] pick 0 0 7 12\nhaze [D3 - . .]",
              REPEAT_BAR, 40, 8000) == SAVED_BAR);
  CHECK(
      cue_bar("tempo 240 seed 29\nglass [C5 D5] pick 0 0 7 12\nhaze [D3 . . .]",
              REPEAT_BAR, 40, 8000) == DIFFERENT_BAR);
  CHECK(cue_bar("tempo 240 seed 29\nglass [C5 D5] pick 0 0 7 12\nhaze [D3 - - "
                "- . . . .] step 1/2",
                REPEAT_BAR, 40, 8000) == PASSED);
  CHECK(cue_bar(pattern, REPEAT_BAR, 5, 8000) == SAVED_BAR);
  CHECK(cue_bar("tempo 240 seed 29\nglass [D4 E4] pick 7 7", REPEAT_BAR, 5,
                8000) == NEED_VARIATION);
  CHECK(cue_bar("tempo 240 seed 29\nglass [D4 E4] at 3.1 pick 0 7", REPEAT_BAR,
                5, 8000) == NEED_VARIATION);
  commit(200, REVISION, 0);
  CHECK(play_blocks(REPEAT_BAR, 5, 128) == NEED_RESTART);
  CHECK(cue_bar(lesson(REPEAT_BAR, 7, 0), REPEAT_BAR, 6, 24000) == SAVED_BAR);
  CHECK(cue_bar(lesson(REPEAT_BAR, 7, 0), REPEAT_BAR, 6, 24000) == PASSED);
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
  for (int i = 1; i <= 15; i++) {
    CHECK(*lesson(i, 0, 0) && *lesson(i, 1, 0));
    for (int j = 3; j <= 6; j++)
      CHECK(*lesson(i, j, 0));
    CHECK(!*lesson(i, 2, 0) && !strcmp(lesson(i, 2, 1 << (i - 1)), "lit"));
  }
  CHECK(!*lesson(16, 0, 0));
  CHECK(!setup("bad", 48000) && !setup("", 0));
  CHECK(!setup("x 0 1 1 1 0 0 1 0\nx 0 1 1 1 0 0 1 0", 48000));
  CHECK(setup(load("docs/assets/voices.txt"), 48000) == 128);
  patterns_and_fades();
  test_sound();
  test_samples();
  automation();
  practice_bars();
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
