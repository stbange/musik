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
for n=1,18 do
  assert(#mission(n,0,0)>2)
  for _,event in ipairs({21,23,24,25}) do assert(#mission(n,event,0)>15) end
  assert(#mission(n,1,0)>15)
  for event=3,6 do assert(#mission(n,event,0)>15) end
  local target=mission(n,7,0)
  if n==1 or n==2 or (n>=5 and n<=9) or n>=13 then
    assert(target:match("^tempo") and #target<256)
  else assert(target=="") end
  assert((#mission(n,8,0)>0)==(n>=13))
  assert((#mission(n,9,7)>0)==(n>=13))
  assert(#mission(n,9,8)>0)
  for code=1,6 do assert((#mission(n,9,code)>0)==(code>=2 and code<=5)) end
  assert((#mission(n,10,0)>0)==(n>=16))
  assert((#mission(n,11,0)>0)==(n>=16))
  assert(mission(n,2,0)=='')
  assert(mission(n,2,1 << (n-1))=='lit')
  assert(mission(n,2,262143)=='lit')
end
assert(mission(19,0,0)=='')
debug.sethook()
local all, hits = 0,0
for line in pairs(lines) do
  all = all+1
  if executed[line] then hits=hits+1 else print('Missed', line) end
end
print(('Lua lines: %d / %d'):format(hits,all))
assert(all>0 and hits/all>=.95)
