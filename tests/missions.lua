local path = 'docs/scripts/mission.lua'
local chunk = assert(loadfile(path))
local source = debug.getinfo(chunk, 'S').source
local executed, lines = {}, {}
local function inspect(fn)
  for line in pairs(debug.getinfo(fn, 'L').activelines) do
    if line > 0 then lines[line] = true end
  end
end
inspect(chunk)
debug.sethook(function(_,line)
  if debug.getinfo(2,'S').source == source then executed[line] = true end
end, 'l')
chunk()
inspect(mission)
for n=1,12 do
  assert(#mission(n,0,0)>2)
  assert(#mission(n,1,0)>15)
  for event=3,6 do assert(#mission(n,event,0)>15) end
  assert(mission(n,7,4095)=="")
  assert(mission(n,2,0)=='')
  assert(mission(n,2,1 << (n-1))=='lit')
  assert(mission(n,2,4095)=='lit')
end
assert(mission(13,0,0)=='')
debug.sethook()
local all, hits = 0,0
for line in pairs(lines) do
  all = all+1
  if executed[line] then hits=hits+1 else print('Missed', line) end
end
print(('Lua lines: %d / %d'):format(hits,all))
assert(all>0 and hits/all>=.95)
