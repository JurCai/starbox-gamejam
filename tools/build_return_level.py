"""Build TASK_I02 candidate and independent solution fixtures from stable eight-room data."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
level = json.loads((root / 'levels/expansion.json').read_text(encoding='utf-8'))
level.update(id='return', contentVersion=2, completionNode='I',
             completionText='世界没有回到唯一的顺序。它重新学会了如何错位，并继续。')
rooms = {r['id']: r for r in level['rooms']}
nodes = {n['id']: n for n in level['nodes']}
sources = {s['id']: s for s in level['sources']}
targets = {t['id']: t for t in level['targets']}
patterns = level['patterns']

def rect(x, y, width, height):
    return dict(x=x, y=y, width=width, height=height)

def piece(kind, width, height, mark, x=0, y=0):
    return dict(kind=kind, mark=mark, x=x, y=y, width=width, height=height)

def target(tid, room, shape, pieces, turns=0, **fields):
    pattern = tid + '.pattern'
    patterns[pattern] = dict(pieces=pieces)
    targets[tid] = dict(id=tid, room=room, rect=shape,
                        accepts=[dict(pattern=pattern, quarterTurns=turns)], **fields)

# A: first material is reused in I, rather than replaced by all-new final sources.
sources['A.source']['rect'] = rect(60, 380, 120, 40)
target('A.bridge', 'A', rect(60, 260, 120, 40), [piece('a-surface',120,40,'A')], mark='A')
rooms['A']['storyActive'] = '片段已经归位，原来的轮廓仍然可以取景。'

# B: original horizontal material is used here at 90 degrees and later in C at 0.
sources.pop('B.echo')
sources['B.source'].update(kind='b-surface', rect=rect(810,380,160,40), directional=True)
target('B.bridge','B',rect(970,240,40,160),[piece('b-surface',40,160,'B')],1,mark='B',directional=True)
nodes['B']['anchor'] = dict(x=990,y=320)
rooms['B']['story'] = ['横向的片段，对着一道纵向裂隙。刻印仍指向同一段来路。']

target('C.bridge','C',rect(310,310,160,40),[piece('b-surface',160,40,'B')],mark='B',directional=True)
nodes['C']['anchor'] = dict(x=410,y=260)
rooms['C']['story'] = ['这里缺的是 B 的片段。用过一次，并不代表它已经消失。']
# Explicit owner decision: keep a C output only for E, not a dedicated B echo for C.
sources['C.echo']['rect'] = rect(350,190,60,40)

# D: a local visibility chain followed by another rotated placement.
sources['D.source-1']['rect'] = rect(1060,410,160,40)
target('D.bridge-1','D',rect(1060,350,160,40),[piece('d-first',160,40,'D')],mark='D')
sources['D.source-2'].update(rect=rect(1060,290,160,40),directional=True)
target('D.bridge-2','D',rect(1220,240,40,160),[piece('d-second',40,160,'D')],1,mark='D',directional=True)
nodes['D']['anchor'] = dict(x=1240,y=320)
sources['D.echo']['rect'] = rect(1160,180,60,40)

# E opens after A, but still needs C and D to activate. C is delivered on the right.
next(d for d in level['doors'] if d['id']=='door-E')['requires'] = ['A']
target('E.target-C','E',rect(680,300,60,40),[piece('echo-c',60,40,'C')],mark='C')
target('E.target-D','E',rect(580,300,60,40),[piece('echo-d',60,40,'D')],mark='D')
rooms['E']['story'] = ['两条来路在这里交换了左右。位置服从刻印，不服从地图。']

# F offers two independent materials and two arrow directions, all with >=24px gaps.
sources.pop('F.bar')
targets.pop('F.turn')
patterns.pop('F.turn.pattern')
for suffix, y, x, turns, mark in [('cw',980,392,1,'F'),('ccw',1060,456,3,'D')]:
    kind = 'turn-bar-' + suffix
    sid, tid = 'F.bar-' + suffix, 'F.turn-' + suffix
    sources[sid] = dict(id=sid,room='F',kind=kind,rect=rect(200,y,160,40),mark=mark,directional=True)
    target(tid,'F',rect(x,1160,40,160),[piece(kind,40,160,mark)],turns,mark=mark,directional=True)
nodes['F']['requiredTargets'] = ['F.turn-cw','F.turn-ccw']
nodes['F']['anchor'] = dict(x=440,y=1340)
rooms['F']['story'] = ['两道竖槽有相似的轮廓。刻印与箭头却没有指向同一个答案。']

rooms['G']['story'] = ['三块碎片里，只有一对能补全上方的轮廓。']
rooms['G']['storyRepaired'] = '被保留下来的不是相邻，而是关系。'
rooms['H']['storyActive'] = '组合完成，但回应停在半路。带走新显影的 I 刻印，回到上层最左侧的 A。'
sources['H.seed'] = dict(id='H.seed',room='H',kind='origin-seed',rect=rect(810,1280,40,40),
                          mark='I',concealed=True,when=dict(anchors=['H']))

# No duplicate room or overlapping door. I is a new phase of the physical room A.
nodes['I'] = dict(id='I',room='A',deps=['H'],when=dict(anchors=['H']),replaces='A',
                  anchor=dict(nodes['A']['anchor']),requiredTargets=['I.seed','I.restore'],mark='I')
sources['I.first'] = dict(id='I.first',room='A',kind='initial-echo',rect=rect(180,300,40,40),
                         mark='I',concealed=True,when=dict(targets=['I.seed']))
target('I.seed','A',rect(200,410,40,40),[piece('origin-seed',40,40,'I')],
       mark='I',when=dict(anchors=['H']))
target('I.restore','A',rect(60,170,120,160),[
    piece('a-surface',40,120,'A'),piece('initial-echo',40,40,'I',80,120)],1,
    mark='I',directional=True,when=dict(anchors=['H'],targets=['I.seed']))
rooms['A']['phases'] = [
    dict(when=dict(anchors=['H']),label='A / I',labelOffsetY=-28,
         story=['I 刻印的空位正在入口旁等待。把 H 中显影的种子带到这里。'],
         storyRepaired='错位的因果被纠正。世界重新认识了自己。',
         storyActive='最初的片段与新的线索共同完成了这幅画面。'),
    dict(when=dict(anchors=['H'],targets=['I.seed']),label='A / I',labelOffsetY=-28,
         story=['最初的片段仍在。让它与新的轮廓一起进入相框，再对照方向。'],
         storyRepaired='错位的因果被纠正。世界重新认识了自己。',
         storyActive='最初的片段与新的线索共同完成了这幅画面。')]
level['walls'] = [rect(180,260,80,40),rect(970,160,40,80),rect(970,400,40,60),
                  rect(470,310,40,40),rect(1220,160,40,80),rect(1220,400,40,60),
                  rect(560,300,20,40),rect(640,300,40,40),rect(740,300,20,40)]
level['tutorial']['hints'] = [
    dict(room='B',event='preview',key='rotate',text='↻ 轮廓的箭头指向不同方向。持照片时按 Q 转向。'),
    dict(room='G',event='enter',key='group',text='相框最多能留下两片，也会保留它们之间的距离。')]
level['beats'] += [
    dict(id='return-to-origin',event='activation',anchors=['H'],
         text='组合完成，但回应停在半路。带走新显影的 I 刻印，回到上层最左侧的 A。'),
    dict(id='seed-revealed',event='placement',room='A',when=dict(targets=['I.seed']),
         text='新轮廓只显出了答案的一半。最后一幅画面，还缺你最初见过的材料。')]
level['nodes'] = list(nodes.values())
level['sources'] = list(sources.values())
level['targets'] = list(targets.values())

solutions = dict(orders=[s+'I' for s in ['ABCDEFGH','ABCDEGFH','ABDCEFGH','ABDCEGFH','ADBCEFGH','ADBCEGFH']],placements={})
def solution(tid, sid, from_point, place_from, turns=0, frame=None):
    source = sources[sid]
    t = targets[tid]['rect']
    solutions['placements'][tid] = dict(originRoom=source['room'],fromPoint=dict(zip(['x','y'],from_point)),
        frame=frame or source['rect'],target=tid,placeFrom=dict(zip(['x','y'],place_from)),
        point=dict(x=t['x']+t['width']/2,y=t['y']+t['height']/2),quarterTurns=turns)
solution('A.bridge','A.source',(160,420),(160,420))
solution('B.bridge','B.source',(910,420),(910,420),1)
solution('C.bridge','B.source',(910,420),(410,478))
solution('D.bridge-1','D.source-1',(1160,430),(1160,430))
solution('D.bridge-2','D.source-2',(1160,310),(1160,310),1)
solution('E.target-C','C.echo',(410,260),(660,478))
solution('E.target-D','D.echo',(1160,220),(660,478))
solution('F.turn-cw','F.bar-cw',(280,1000),(340,1140),1)
solution('F.turn-ccw','F.bar-ccw',(280,1080),(340,1140),3)
solution('G.pair','G.alpha',(1080,1150),(1080,1140),frame=rect(984,1120,240,120))
solution('H.stitch','H.from-F',(700,1220),(700,1200),1,frame=rect(590,1200,180,120))
solution('I.seed','H.seed',(790,1280),(160,478))
solution('I.restore','A.source',(160,420),(160,420),1,frame=rect(48,288,184,144))
(root/'levels/return.json').write_text(json.dumps(level,ensure_ascii=False,indent=2)+chr(10),encoding='utf-8')
(root/'tools/fixtures/return_solutions.json').write_text(json.dumps(solutions,ensure_ascii=False,indent=2)+chr(10),encoding='utf-8')
print('Built I02 candidate: 8 rooms / 9 nodes / 13 placements / seed delivery + original A material.')
