#pragma once
#include "engine.h"
enum { ITEMS = 2048, TYPES = 6 };
typedef struct {
  int type, steps, division, tempo;
  char name[81], style[96], source[1024], id[96];
  bool favorite;
  uint64_t hits;
} Item;
typedef struct {
  Item items[ITEMS];
  int count, found, results[ITEMS];
  char search[49];
  int type, beats;
  bool starred;
} Catalog;
extern const char *categories[TYPES];
char *load_asset(const char *file, bool required);
void build_catalog(Catalog *lib, const char *favorites);
void search_catalog(Catalog *lib);
bool star_item(Catalog *lib, Item *item, const char *path);
