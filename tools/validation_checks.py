"""Negative level mutations and legacy/v2 report compatibility; no dependencies."""
from copy import deepcopy
import json
from pathlib import Path
from validate_level import validate, InvalidLevel
from playtest_report import report

level=json.loads(Path('levels/expansion.json').read_text(encoding='utf-8'))
passed=[]
def reject(name, change):
    bad=deepcopy(level);change(bad)
    try: validate(bad)
    except InvalidLevel: passed.append(name);return
    raise AssertionError('Accepted invalid mutation: '+name)
reject('duplicate node', lambda d:d['nodes'].append(deepcopy(d['nodes'][0])))
reject('cycle', lambda d:d['nodes'][0]['deps'].append('H'))
reject('bad spawn', lambda d:d['spawn'].update(x=20,y=20))
reject('bad rectangle', lambda d:d['sources'][0]['rect'].update(width=-1))
reject('unknown target', lambda d:d['nodes'][0]['requiredTargets'].append('missing'))
reject('unknown room', lambda d:d['sources'][0].update(room='missing'))
reject('unknown pattern', lambda d:d['targets'][0]['accepts'][0].update(pattern='missing'))
reject('cross-room reset dependency', lambda d:d['sources'][0].update(when={'targets':['G.pair']}))
reject('unproducible material', lambda d:d['patterns'][d['targets'][0]['accepts'][0]['pattern']]['pieces'][0].update(kind='missing'))
reject('pattern bounds', lambda d:d['targets'][0]['rect'].update(width=199))
reject('self-locking source', lambda d:d['sources'][0].update(when={'anchors':['A']}))
reject('door self-lock', lambda d:d['doors'][0]['requires'].append('H'))
reject('three-piece pattern', lambda d:d['patterns'][d['targets'][0]['accepts'][0]['pattern']]['pieces'].extend([deepcopy(d['patterns'][d['targets'][0]['accepts'][0]['pattern']]['pieces'][0])]*2))
reject('F source missing', lambda d:d['sources'].__setitem__(slice(None),[s for s in d['sources'] if s['room']!='F']))
reject('terminal bypass', lambda d:d.update(completionNode='E'))
assert len(validate(level)['orders'])==6
passed.append('six valid orders')
legacy={'activatedOrder':list('ABCDE'),'elapsedMs':1000,'completedAt':10,'events':[{'type':'bridge-placed','target':'x','elapsedMs':100}]}
failed={'levelId':'expansion','activatedOrder':['A'],'elapsedMs':3000,'completedAt':None,'events':[{'type':'room-entered','room':'A','elapsedMs':0},{'type':'target-placed','targetId':'x','originRoom':'B','room':'C','elapsedMs':150},{'type':'bridge-placed','target':'x','elapsedMs':150},{'type':'photo-place-rejected','reason':'count','elapsedMs':200},{'type':'room-reset','elapsedMs':250}]}
r=report([legacy,failed]); assert r['summary']['main']['completion_rate']==1 and r['summary']['expansion']['completion_rate']==0
assert r['runs'][1]['placements']==1 and r['runs'][1]['first_cross_ms']==150 and r['runs'][1]['room_ms']['A']==3000
assert r['summary']['expansion']['rejected_reasons']=={'count':1} and r['summary']['expansion']['resets']==1
passed.extend(['legacy/v2 success/failure rate','placement event deduplication','cross-room and room duration','reject and reset metrics'])
return_level=json.loads(Path('levels/return.json').read_text(encoding='utf-8'))
assert len(validate(return_level)['orders'])==6
self_locked=deepcopy(return_level)
for source in self_locked['sources']:
    if source['id'].startswith('I.'): source['when']={'anchors':['I']}
try: validate(self_locked)
except InvalidLevel: passed.append('I source cannot depend on its own activation')
else: raise AssertionError('Accepted self-locked return finale')
print(str(len(passed))+' checks passed: '+', '.join(passed))
