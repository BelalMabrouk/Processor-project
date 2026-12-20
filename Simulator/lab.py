"""RV32I local replay and simulation host. Only serve the bundled UI."""
import csv, json, re, shutil, sys, tempfile, threading, webbrowser, zipfile
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
builds = [ROOT / path for path in ('obj_dir/Vtb_core', 'obj_dir/Vtb_core.exe', 'obj_local/Vtb_core.exe')]
evidence = zipfile.Path(ROOT / 'Results/evidence.zip')
ARCHIVE = evidence / 'Phase-3'
OUTPUT = HERE.parent / 'Results/GUI'
SOURCES = {p.stem:p for p in (ROOT/'tb/programs').glob('*.s')}
sys.path.insert(0, str(ROOT/'sw'))
import regress

MODES = ['static','dynamic','dynamic-cache','dynamic-tlb','dynamic-cache-tlb']
LOCK = threading.Lock()
with (ROOT/'Results/Phase-3/metrics.csv').open(encoding='utf8') as f:
    rows = {(r['mode'], r['test']):r for r in csv.DictReader(f)}
fresh = {}
for mode, name in rows:
    path = OUTPUT/mode/name/'row.json'
    if path.exists():
        fresh[mode,name] = json.loads(path.read_text())

fields = """clk rst_n if_pc ifid_valid_q ifid_pc_q idex_valid_q idex_pc_q
exmem_valid_q exmem_pc4_q memwb_valid_q retire_pc stall_if bubble_ex
fwd_a_sel fwd_b_sel rs1_fwd rs2_fwd resolve_branch jump_taken_ex
idex_next_q actual_pc mispredict redirect redirect_pc trap_ex halt_ex
mem_wait request tlb_hit tlb_miss walking physical cache_miss beat resp_ready
req_we req_size exmem_store_data_q exmem_alu_result_q mem_rdata
wb_rd_we wb_rd_addr wb_rd_data""".split()

def edges(path):
    keys, state, frames = {}, {}, []
    with path.open('r',encoding='utf8') as stream:
        for line in stream:
            if '$var ' in line:
                parts = line.split()
                keys.setdefault(parts[4],parts[3])
            if '$enddefinitions' in line:
                break
        ids = {k: keys[k] for k in fields}
        for line in stream:
            s = line.strip()
            if not s:
                continue
            if s.startswith('#'):
                time = int(s[1:])
                before = state.copy()
            elif s[0] in '01':
                if s[1:] == ids['clk'] and s[0]=='1' and before.get(ids['rst_n']):
                    frame = {k:before[v] for k,v in ids.items()}
                    frame['ns'] = time/1000
                    frames.append(frame)
                state[s[1:]] = int(s[0])
            elif s[0]=='b':
                value, key = s[1:].split()
                state[key] = int(value,2)
    return frames

def simulate(mode, name):
    sim = max((p for p in builds if p.is_file()), key=lambda p:p.stat().st_mtime, default=None)
    if not __debug__ or sim is None or any(p.stat().st_mtime > sim.stat().st_mtime
            for folder in ('rtl','tb') for p in (ROOT/folder).glob('*.sv*')):
        raise RuntimeError('Rebuild with make build from the repository root before running live tests.')
    OUTPUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT) as temp:
        src = Path(temp)/SOURCES[name].name
        shutil.copyfile(SOURCES[name],src)
        row = regress.run(sim,src,mode,Path(temp))
        dest = OUTPUT/mode/name
        dest.mkdir(parents=True,exist_ok=True)
        for p in (Path(temp)/mode/name).iterdir():
            p.replace(dest/p.name)
        src.replace(dest/src.name)
        (dest/'row.json').write_text(json.dumps(row))
        fresh[mode,name] = row
    return row

def replay(mode, name, latest=False):
    key = mode,name
    is_new = latest and key in fresh
    folder = (OUTPUT if is_new else ARCHIVE)/mode/name
    row = fresh[key] if is_new else rows[key]
    source = (folder/(name+'.s') if is_new else evidence/'Assembly'/(name+'.s')).read_text(encoding='utf8')
    code = []
    for line in source.splitlines():
        line = re.split('#|//',line)[0].split(':')[-1].strip()
        if line:
            code.append(line)
    if len(code)!=len(regress.assemble(source)):
        raise ValueError('Multiword pseudo-instruction. Check the assembly listing.')
    frames = edges(folder/'dump.vcd')
    trace = (folder/'retire_log.txt').read_text().splitlines()
    expected = (folder/'expected.txt').read_text().splitlines()
    log = (folder/'simulation.log').read_text(encoding='utf8',errors='replace')
    if len(frames)!=int(row['cycles']) or trace!=expected or 'EBREAK retired' not in log:
        raise ValueError(f'Inconsistent replay for {name}: {len(frames)} edges vs {row["cycles"]} cycles')
    return dict(row=row,code=code,frames=frames,trace=trace,expected=expected,new=is_new,
                compare=[(fresh.get((m,name)) if latest else rows[m,name]) for m in MODES])

class Handler(BaseHTTPRequestHandler):
    def send(self, data, mime='application/json', status=200):
        if not isinstance(data,bytes):
            data=json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get('Host')!=HOST:
            return self.send({},status=403)
        path = urlsplit(self.path).path
        files={'/':('index.html','text/html'),'/lab.css':('lab.css','text/css'),'/lab.js':('lab.js','text/javascript')}
        if path in files:
            file,mime=files[path]
            return self.send((HERE/file).read_bytes(),mime)
        if path.startswith(('/trace/','/latest/')):
            return self.action(path,False)
        self.send({},status=404)

    def do_POST(self):
        if self.headers.get('Host')!=HOST or self.headers.get('Origin')!='http://'+HOST:
            return self.send({},status=403)
        self.action(self.path,True)

    def action(self,path,run):
        try:
            _,op,mode,name=path.split('/')
            if (mode,name) not in rows or op not in (('run',) if run else ('trace','latest')):
                return self.send({},status=404)
            with LOCK:
                data = simulate(mode,name) if run else replay(mode,name,op=='latest')
            self.send(data)
        except Exception as exc:
            self.send({'error':str(exc) or repr(exc)},status=500)

if __name__=='__main__':
    HOST='127.0.0.1:8732'
    try:
        server=ThreadingHTTPServer(('127.0.0.1',8732),Handler)
    except OSError:
        from urllib.request import urlopen
        with urlopen('http://'+HOST, timeout=2) as page:
            if b'<title>RV32I Lab</title>' not in page.read():
                raise
        webbrowser.open('http://'+HOST)
        sys.exit(0)
    print('RV32I Lab at http://'+HOST+'   |   Ctrl+C to stop',flush=True)
    if '--no-browser' not in sys.argv:
        webbrowser.open('http://'+HOST)
    server.serve_forever()
