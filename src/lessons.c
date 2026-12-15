#include "engine.h"
#include "lauxlib.h"
#include "lua.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// The Lua VM lives on the UI thread. No standard libraries or project code
// enter this state. Every call, including the initial script, is protected.
enum { HEAP_LIMIT = 512 * 1024, INSTRUCTIONS = 50000 };
static lua_State *L;
static size_t used;
static char hint[256];
static void *allocate(void *ctx, void *ptr, size_t old, size_t size) {
  (void)ctx;
  if (!ptr)
    old = 0; // Lua supplies a type tag for new allocations.
  if (!size) {
    free(ptr);
    used -= old;
    return NULL;
  }
  if (size > HEAP_LIMIT - (used - old))
    return NULL;
  void *p = realloc(ptr, size);
  if (p)
    used = used - old + size;
  return p;
}
static void timeout(lua_State *l, lua_Debug *d) {
  (void)d;
  luaL_error(l, "Mission timed out");
}
static int close_vm(void) {
  if (L)
    lua_close(L);
  L = NULL;
  used = 0;
  return 0;
}
static int invoke(lua_State *l) {
  lua_getglobal(l, "mission");
  lua_insert(l, 1);
  lua_call(l, 3, 1);
  return 1;
}
API int lessons(const char *src) {
  close_vm();
  if (!src || strlen(src) > 65535)
    return 0;
  L = lua_newstate(allocate, NULL);
  if (!L)
    return 0;
  lua_pushinteger(L, 1);
  lua_setglobal(L, "MUSIK_API");
  lua_sethook(L, timeout, LUA_MASKCOUNT, INSTRUCTIONS);
  if (luaL_loadbufferx(L, src, strlen(src), "mission", "t") ||
      lua_pcall(L, 0, 0, 0))
    return close_vm();
  return 1;
}
API const char *lesson(int num, int event, int flags) {
  if (!L)
    return "";
  lua_sethook(L, timeout, LUA_MASKCOUNT, INSTRUCTIONS);
  lua_pushcfunction(L, invoke);
  lua_pushinteger(L, num);
  lua_pushinteger(L, event);
  lua_pushinteger(L, flags);
  if (lua_pcall(L, 3, 1, 0) || lua_type(L, -1) != LUA_TSTRING) {
    close_vm();
    return "";
  }
  snprintf(hint, sizeof hint, "%s", lua_tostring(L, -1));
  lua_pop(L, 1);
  return hint;
}
