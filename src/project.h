#pragma once
#include "take.h"
enum { SONGS = 24, SECTIONS = 128 };
typedef struct {
  char title[193], issue[96];
  int beats, tempo, count;
} Song;
const char *import_project(const char *path, Session *out);
int inspect_set(const char *json, Song *list, int index, Take *selection);
bool change_set(Session *s, int index, int move, const char *title,
                const Take *snapshot, const char *pack);
int section_at(const Session *s, int index, char *dest);
bool add_section(Session *s, const char *score);

int section_names(const Session *s, char labels[][65]);
