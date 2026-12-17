#include "catalog.h"
#include <SDL3/SDL.h>
#include <string.h>
#include <yyjson.h>

const char *categories[TYPES] = {"All",    "Voice",  "Melody",
                                 "Chords", "Rhythm", "Scene"};

static yyjson_doc *read_pack(const char *file) {
  char *data = load_asset(file, false);
  yyjson_doc *doc = data ? yyjson_read(data, strlen(data), 0) : NULL;
  SDL_free(data);
  return doc;
}
static const char *value(yyjson_val *obj, const char *key) {
  return yyjson_get_str(yyjson_obj_get(obj, key));
}
static void add(Catalog *lib, yyjson_val *meta, const char *type,
                const char *name, const char *source, const char *stars) {
  if (!type || !name || !*name || !source || strlen(name) > 80 ||
      lib->count >= ITEMS)
    return;
  int k = 1;
  while (k < TYPES && strcmp(type, categories[k]))
    k++;
  if (k == TYPES)
    return;
  Item *item = &lib->items[lib->count];
  SDL_zero(*item);
  item->type = k;
  strcpy(item->name, name);
  SDL_snprintf(item->id, sizeof item->id, "\n%s/%s\n", type, name);
  item->favorite = stars && strstr(stars, item->id);
  int n = SDL_snprintf(item->source, sizeof item->source, "%s%s",
                       k == 5 ? "" : "tempo 80\n", source);
  if (n < 0 || n >= (int)sizeof item->source || *parse(item->source))
    return;
  Track *row = &draft.rows[0];
  item->steps = row->length;
  item->division = row->division;
  item->tempo = draft.tempo;
  for (int j = 0; j < row->length; j++)
    if (row->cells[j].count > 0)
      item->hits |= UINT64_C(1) << j;
  char group[81];
  strcpy(group, k == 1 && !strchr(name, '_') ? "Dawn" : name);
  group[strcspn(group, " _")] = 0;
  group[0] = (char)SDL_toupper((unsigned char)group[0]);
  const char *style = value(yyjson_obj_get(meta, "collections"), group);
  const char *desc =
      value(yyjson_obj_get(meta, "descriptions"), bank[row->preset].name);
  SDL_snprintf(item->style, sizeof item->style, "%s %s  %s", group,
               style ? style : "Other", desc ? desc : "");
  lib->count++;
}
void build_catalog(Catalog *lib, const char *favorites) {
  char *stars = SDL_LoadFile(favorites, NULL);
  lib->count = 0;
  yyjson_doc *doc = read_pack("assets/collections.json");
  yyjson_val *meta = yyjson_doc_get_root(doc),
             *examples = yyjson_obj_get(meta, "examples");
  for (int i = 0; i < total; i++) {
    const char *name = bank[i].name, *sep = strrchr(name, '_');
    const char *phrase = value(examples, sep ? sep + 1 : name);
    if (!phrase)
      phrase = value(examples, "default");
    char line[1024];
    SDL_snprintf(line, sizeof line, "%s %s", name,
                 phrase ? phrase : "[D4 . A4 .]");
    add(lib, meta, "Voice", name, line, stars);
  }
  for (int pack = 0; pack < 2; pack++) {
    yyjson_doc *data =
        read_pack(pack ? "assets/lagoon.json" : "assets/library.json");
    yyjson_val *root = yyjson_doc_get_root(data), *v;
    size_t i, n;
    yyjson_val *entries = pack ? yyjson_obj_get(root, "entries") : root;
    yyjson_arr_foreach(entries, i, n, v)
        add(lib, meta, yyjson_get_str(yyjson_arr_get(v, 0)),
            yyjson_get_str(yyjson_arr_get(v, 1)),
            yyjson_get_str(yyjson_arr_get(v, 2)), stars);
    yyjson_arr_foreach(yyjson_obj_get(root, "songs"), i, n, v) {
      const char *title = value(v, "title");
      char name[81];
      SDL_snprintf(name, sizeof name, "Lagoon %s", title ? title : "");
      add(lib, meta, "Scene", name,
          value(yyjson_arr_get(yyjson_obj_get(v, "clips"), 1), "text"), stars);
    }
    yyjson_doc_free(data);
  }
  yyjson_doc_free(doc);
  SDL_free(stars);
  search_catalog(lib);
}
void search_catalog(Catalog *lib) {
  lib->found = 0;
  char query[sizeof lib->search], *words[25], *next;
  strcpy(query, lib->search);
  int count = 0;
  for (char *p = SDL_strtok_r(query, " ", &next); p;
       p = SDL_strtok_r(NULL, " ", &next))
    words[count++] = p;
  for (int i = 0; i < lib->count; i++) {
    Item *item = &lib->items[i];
    if ((lib->type && lib->type != item->type) ||
        (lib->starred && !item->favorite) ||
        (lib->beats &&
         (item->type == 5 || item->steps != item->division * lib->beats)))
      continue;
    int k = 0;
    while (k < count && (SDL_strcasestr(item->id, words[k]) ||
                         SDL_strcasestr(item->style, words[k]) ||
                         SDL_strcasestr(item->source, words[k])))
      k++;
    if (k == count)
      lib->results[lib->found++] = i;
  }
}
bool star_item(Catalog *lib, Item *item, const char *path) {
  char *data = SDL_malloc((size_t)lib->count * sizeof item->id);
  if (!data)
    return false;
  size_t len = 0;
  item->favorite = !item->favorite;
  for (int i = 0; i < lib->count; i++)
    if (lib->items[i].favorite) {
      size_t n = strlen(lib->items[i].id);
      memcpy(data + len, lib->items[i].id, n);
      len += n;
    }
  char tmp[4096];
  SDL_snprintf(tmp, sizeof tmp, "%s.tmp", path);
  bool ok = *path && SDL_SaveFile(tmp, data, len) && SDL_RenamePath(tmp, path);
  SDL_free(data);
  if (!ok)
    item->favorite = !item->favorite;
  search_catalog(lib);
  return ok;
}
