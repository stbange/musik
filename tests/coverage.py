"""Run after ctest in a GCC build configured with -DCMAKE_C_FLAGS=--coverage."""
from pathlib import Path
import subprocess
import sys
import tempfile

build = Path(sys.argv[1]).resolve()
total = hit = 0
with tempfile.TemporaryDirectory() as output:
    for source in sorted(Path('src').glob('*.c')):
        target = 'check_host' if source.stem in ('native','stage','take','project','catalog') else 'core'
        file = build / f'CMakeFiles/{target}.dir/src/{source.name}.gcno'
        assert file.with_suffix('.gcda').exists(), f'Missing coverage for {source}'
        subprocess.run(['gcov', str(file)],cwd=output,check=True)
        for line in (Path(output) / (source.name+'.gcov')).read_text().splitlines():
            count = line.split(':')[0].strip()
            if count != '-':
                total += 1
                hit += count[0].isdigit() and int(count.rstrip('*'))>0
print(f'C line coverage {hit} / {total} = {100*hit/total:.2f}%')
if hit/total<.95:
    sys.exit('Below 95% C line coverage')
