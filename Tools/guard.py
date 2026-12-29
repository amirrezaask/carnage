"""Run a local Unreal build or verification inside a resource budget."""
import os,subprocess,sys,time,signal,shutil

def stop(*args):
    raise InterruptedError("Interrupted")
signal.signal(signal.SIGTERM,stop)
signal.signal(signal.SIGINT,stop)
start=time.monotonic()
limit=1024**3
before=shutil.disk_usage('.').free
p=subprocess.Popen(sys.argv[1:],start_new_session=True)
peak=0
try:
    while p.poll() is None:
        ps=subprocess.check_output(['ps','-axo','pid=,ppid=,rss='],text=True)
        members={p.pid}
        rows=[tuple(map(int,l.split())) for l in ps.splitlines()]
        while True:
            children={i for i,parent,_ in rows if parent in members}
            if children.issubset(members):break
            members.update(children)
        mem=sum(size*1024 for i,_,size in rows if i in members)
        peak=max(peak,mem)
        free=shutil.disk_usage('.').free
        if mem>17*limit or free<50*limit or before-free>45*limit or time.monotonic()-start>1800:
            raise RuntimeError(f'Budget exceeded, {mem/limit:.1f} GiB resident, {free/limit:.1f} GiB free')
        try:p.wait(2)
        except subprocess.TimeoutExpired:pass
finally:
    if p.poll() is None:
        os.killpg(p.pid,signal.SIGTERM)
        try:p.wait(8)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid,signal.SIGKILL)
            p.wait()
    print(f'Elapsed {time.monotonic()-start:.1f}s, peak sampled RSS {peak/limit:.1f} GiB',flush=True)
sys.exit(p.returncode)
