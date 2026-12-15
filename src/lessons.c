#include "engine.h"
#include "lauxlib.h"
#include "lua.h"
#include <stdio.h>
#include <string.h>
static lua_State *L;
static char hint[256];
static void timeout(lua_State *l, lua_Debug *d) {
  (void)d;
  luaL_error(l, "Mission timed out");
}
API int lessons(const char *src) {
  if (L)
    lua_close(L);
  L = luaL_newstate();
  if (!L)
    return 0;
  lua_sethook(L, timeout, LUA_MASKCOUNT, 50000);
  if (luaL_loadbufferx(L, src, strlen(src), "mission", "t") ||
      lua_pcall(L, 0, 0, 0)) {
    lua_close(L);
    L = NULL;
    return 0;
  }
  return 1;
}
API const char *lesson(int num, int event, int flags) {
  if (!L)
    return "";
  lua_getglobal(L, "mission");
  lua_pushinteger(L, num);
  lua_pushinteger(L, event);
  lua_pushinteger(L, flags);
  if (lua_pcall(L, 3, 1, 0) || !lua_isstring(L, -1))
    hint[0] = 0;
  else
    snprintf(hint, sizeof hint, "%s", lua_tostring(L, -1));
  lua_pop(L, 1);
  return hint;
}
