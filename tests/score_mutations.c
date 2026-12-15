// Deterministic truncation and byte mutation corpus for the C parser.
#include "engine.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
int main(void) {
  static char bankdata[64000];
  FILE *f = fopen("docs/assets/voices.txt", "rb");
  if (!f)
    return 1;
  bankdata[fread(bankdata, 1, 63999, f)] = 0;
  fclose(f);
  if (setup(bankdata, 48000) != 128)
    return 2;
  const char *score =
      "tempo 137 seed 71\r\npattern drift = glass [A4 . E5] step 1/3 vol 0 to "
      "80 over 4\r\ndrift\r\ndrift transpose 7 move cutoff 50 900 4 sine every "
      "3 shuffle pick 0 -7 12\r\nhaze [D3+F#3 - - -] vol 99 "
      "\t # "
      "tail\r\nglass [A4 . E5] step 1/3 chance 75 transpose -7 at 6.1 "
      "wave sine env 12 20 40 400 high 400 80 pan +50 delay 375 45 60 room 40 "
      "solo\r\n";
  const int len = strlen(score);
  unsigned seed = 1223, accepted = 0;
  for (int i = 0; i < 100000; i++) {
    char *s = input();
    strcpy(s, score);
    for (int j = 0; j <= i % 5; j++) {
      seed = seed * 1664525u + 1013904223u;
      int k = seed % len;
      s[k] = i % 4 ? seed >> 24 : 0;
    }
    if (!*parse(s)) {
      for (int r = 0; r < draft.count; r++) {
        Track *t = &draft.rows[r];
        if (t->length > STEPS || t->start < 0 || t->end > (int)strlen(s))
          return 3;
        for (int j = 0; j < t->length; j++)
          if (t->cells[j].from < t->name || t->cells[j].to > t->end)
            return 4;
      }
      accepted++;
    }
  }
  printf("100000 score mutations, %u accepted\n", accepted);
}
