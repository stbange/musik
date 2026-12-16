#include "engine.h"
#include <SDL3/SDL.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#ifdef __EMSCRIPTEN__
#include <GLES3/gl3.h>
#define PROFILE "#version 300 es\nprecision highp float;\n"
#else
#include <SDL3/SDL_opengl.h>
#define PROFILE "#version 330 core\n"
// clang-format off
#define FUNCS(F) \
  F(CREATESHADER, CreateShader) \
  F(SHADERSOURCE, ShaderSource) \
  F(COMPILESHADER, CompileShader) \
  F(GETSHADERIV, GetShaderiv) \
  F(BINDVERTEXARRAY, BindVertexArray) \
  F(GETSHADERINFOLOG, GetShaderInfoLog) \
  F(CREATEPROGRAM, CreateProgram) \
  F(ATTACHSHADER, AttachShader) \
  F(LINKPROGRAM, LinkProgram) \
  F(USEPROGRAM, UseProgram) \
  F(GETPROGRAMIV, GetProgramiv) \
  F(GENVERTEXARRAYS, GenVertexArrays) \
  F(GENBUFFERS, GenBuffers) \
  F(BINDBUFFER, BindBuffer) \
  F(ENABLEVERTEXATTRIBARRAY, EnableVertexAttribArray) \
  F(VERTEXATTRIBPOINTER, VertexAttribPointer) \
  F(GETUNIFORMLOCATION, GetUniformLocation) \
  F(UNIFORM2F, Uniform2f) \
  F(UNIFORM4F, Uniform4f) \
  F(BUFFERDATA, BufferData)
// clang-format on
#define DECLARE(k, n) static PFNGL##k##PROC gl##n;
FUNCS(DECLARE)
#undef DECLARE
#endif
static GLuint program, vao, vbo;
static SDL_Window *window;
static SDL_GLContext context;
SDL_Window *stage_window(void) { return window; }
static GLuint shader(GLenum kind, const char *src) {
  GLuint s = glCreateShader(kind);
  const char *pieces[] = {PROFILE, src};
  glShaderSource(s, 2, pieces, NULL);
  glCompileShader(s);
  int ok;
  glGetShaderiv(s, GL_COMPILE_STATUS, &ok);
  if (!ok) {
    char msg[1024];
    glGetShaderInfoLog(s, sizeof msg, NULL, msg);
    SDL_Log("%s", msg);
    return 0;
  }
  return s;
}
API int rebuild(const char *, const char *);
API int stage(const char *vert, const char *frag) {
  if (!SDL_Init(SDL_INIT_VIDEO))
    return 0;
#ifdef __EMSCRIPTEN__
  // The browser editor owns typing, Tab navigation and performance shortcuts.
  SDL_SetHint(SDL_HINT_EMSCRIPTEN_KEYBOARD_ELEMENT, "#none");
  SDL_GL_SetAttribute(SDL_GL_CONTEXT_PROFILE_MASK, SDL_GL_CONTEXT_PROFILE_ES);
#else
  SDL_GL_SetAttribute(SDL_GL_CONTEXT_PROFILE_MASK, SDL_GL_CONTEXT_PROFILE_CORE);
  SDL_GL_SetAttribute(SDL_GL_CONTEXT_MINOR_VERSION, 3);
#endif
  SDL_GL_SetAttribute(SDL_GL_CONTEXT_MAJOR_VERSION, 3);
  window = SDL_CreateWindow("Musik", 1080, 600,
                            SDL_WINDOW_OPENGL | SDL_WINDOW_RESIZABLE);
  if (!window || !(context = SDL_GL_CreateContext(window)))
    return 0;
#ifndef __EMSCRIPTEN__
#define LOAD(k, n)                                                             \
  gl##n = (PFNGL##k##PROC)SDL_GL_GetProcAddress("gl" #n);                      \
  if (!gl##n)                                                                  \
    return 0;
  FUNCS(LOAD)
#endif
  return rebuild(vert, frag);
}
// WebGL restores the context but discards programs, buffers and arrays.
API int rebuild(const char *vert, const char *frag) {
  GLuint v = shader(GL_VERTEX_SHADER, vert),
         f = shader(GL_FRAGMENT_SHADER, frag);
  if (!v || !f)
    return 0;
  program = glCreateProgram();
  glAttachShader(program, v);
  glAttachShader(program, f);
  glLinkProgram(program);
  int ok;
  glGetProgramiv(program, GL_LINK_STATUS, &ok);
  if (!ok)
    return 0;
  glUseProgram(program);
  glGenVertexArrays(1, &vao);
  glBindVertexArray(vao);
  glGenBuffers(1, &vbo);
  glBindBuffer(GL_ARRAY_BUFFER, vbo);
  for (int i = 0; i < 2; i++) {
    glEnableVertexAttribArray(i);
    glVertexAttribPointer(i, 3, GL_FLOAT, GL_FALSE, 24,
                          (void *)(uintptr_t)(i * 12));
  }
  return 1;
}
typedef struct {
  float x, y, z, r, g, b;
} Point;
static Point points[64];
static int count;
static void satellite(float cx, float cy, float angle, float aspect, int style,
                      float scale) {
  Point ring[4];
  for (int i = 0; i < 4; i++) {
    float u = angle + i * 1.5707963f;
    ring[i] = (Point){cx + cosf(u) * .086f * scale / aspect,
                      cy + .025f * scale * sinf(u),
                      .1f * sinf(u),
                      0,
                      0,
                      0};
  }
  for (int i = 0; i < 4; i++)
    for (int pole = -1; pole <= 1; pole += 2) {
      Point tip = {cx, cy + .124f * scale * pole, 0, 0, 0, 0};
      for (int j = 0; j < 3; j++) {
        Point p = j == 0 ? tip : ring[(i + j - 1) % 4];
        float light = .68f + .19f * pole + .21f * cosf(angle + i * 1.57f);
        p.r = style ? light * 1.25f : .49f * light;
        p.g = style ? .76f * light : 1.28f * light;
        p.b = style ? .39f * light : 1.22f * light;
        points[count++] = p;
      }
    }
}
#ifndef __EMSCRIPTEN__
// SDL rasterizes the code on the UI thread. The stage shader composites
// this transparent panel in the same context as the landscape.
void set_panel(SDL_Surface *surface, int scale) {
  static GLuint texture;
  SDL_GL_MakeCurrent(window, context);
  glUniform2f(glGetUniformLocation(program, "panelSize"), scale, 0);
  if (!surface)
    return;
  if (!texture) {
    glGenTextures(1, &texture);
    glBindTexture(GL_TEXTURE_2D, texture);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_NEAREST);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_NEAREST);
  }
  glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, surface->w, surface->h, 0, GL_RGBA,
               GL_UNSIGNED_BYTE, surface->pixels);
}
void dark_stage(void) {
  SDL_GL_MakeCurrent(window, context);
  glClearColor(0, 0, 0, 1);
  glClear(GL_COLOR_BUFFER_BIT);
  SDL_GL_SwapWindow(window);
}
#endif
API void draw(int w, int h, double t, double pos, double a, double b,
              double energy) {
  if (!program || w < 1 || h < 1)
    return;
  SDL_GL_MakeCurrent(window, context);
  float aspect = (float)w / h;
  glViewport(0, 0, w, h);
  glEnable(GL_DEPTH_TEST);
  glClear(GL_DEPTH_BUFFER_BIT);
  glUniform2f(glGetUniformLocation(program, "size"), w, h);
  glUniform4f(glGetUniformLocation(program, "music"), t, a, b, energy);
  float scale = fminf(1.f, aspect / 1.55f);
  count = 0;
  points[count++] = (Point){-1, -1, .9f, -1, 0, 0};
  points[count++] = (Point){3, -1, .9f, -1, 0, 0};
  points[count++] = (Point){-1, 3, .9f, -1, 0, 0};
  for (int i = 0; i < 2; i++) {
    double phase = 6.283185307 * pos / (i ? b : a);
    float x = (i ? .61f : .45f) * cos(phase);
    satellite(2 * x * scale / aspect,
              .14f + scale * (.288f * sin(phase) + 2 * x * (i ? -.16f : .21f)),
              t * 1.35 + i, aspect, i, scale * (1.f + .17f * energy));
  }
  glBufferData(GL_ARRAY_BUFFER, sizeof(Point) * count, points, GL_STREAM_DRAW);
  glDrawArrays(GL_TRIANGLES, 0, count);
  SDL_GL_SwapWindow(window);
}
