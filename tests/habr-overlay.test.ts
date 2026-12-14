import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cardSourceLine } from "../src/lib/catalog-types.ts";

const fixture = String.raw`
import importlib.util,copy
from pathlib import Path
spec=importlib.util.spec_from_file_location('catalog_import',Path('scripts/catalog-import.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def baseline():
 cards=[{'id':'aaaaaaaaaaa','score':1,'categoryIds':['science'],'tags':[], 'playback':{'provider':'youtube','videoId':'bbbbbbbbbbb'}},
        {'id':'ccccccccccc','score':5,'categoryIds':['engineering'],'tags':['физика']}]
 shards={format(i,'x'):{} for i in range(16)}
 for c in cards: shards[m.digest(c['id'].encode())[0]][c['id']]={'id':c['id'],'mentions':[{'url':'https://news.ycombinator.com/item?id=1'}],'relatedIds':[]}
 return cards,shards
article={'id':'123','url':'https://habr.com/ru/articles/123/','title':'<script>source text</script>','score':-7}
row={'id':'ddddddddddd','providerTitle':'Точный заголовок','summaryRu':'','categoryIds':['space'],'tags':['физика'],
     'rankingScore':10,'channel':'Author','durationSeconds':181,'languageSelectionBasis':'title-cyrillic','missingDescriptionEvidence':True,
     'categoryUncertain':False,'articles':[article],'viewCount':1234567}
cards,shards=baseline();before=copy.deepcopy(cards)
result=m.apply_habr(cards,shards,{'videos':[row,{'id':'bbbbbbbbbbb','existingOnly':True,'rankingScore':10,'articles':[article]}]})
assert result['habrReferenceMedian']==3 and result['habrNew']==1 and result['habrMerged']==1
assert cards[:2]==before
assert cards[2]['viewCount']==1234567
assert cards[2]['score']==3 and cards[2]['title']==row['providerTitle'] and cards[2]['summary']==''
assert cards[2]['categoryIds']==['science','space'] and 'audioLanguage' not in cards[2]
detail=shards[m.digest(row['id'].encode())[0]][row['id']]
assert detail['habr']['articles']==[article] and detail['habr']['missingDescriptionEvidence']
assert detail['relatedIds'] and row['id'] not in detail['relatedIds']
matched=shards[m.digest('aaaaaaaaaaa'.encode())[0]]['aaaaaaaaaaa']
assert matched['habr']['articles']==[article] and len(matched['mentions'])==1
for failure in ['short','duplicate','url','category','missing-match','nan-score','bad-ranking']:
 bad=copy.deepcopy(row)
 if failure=='short':bad['durationSeconds']=180
 if failure=='url':bad['articles'][0]['url']='javascript:alert(1)'
 if failure=='category':bad['categoryIds']=['films']
 if failure=='missing-match':bad={'id':'eeeeeeeeeee','existingOnly':True,'rankingScore':10,'articles':[article]}
 if failure=='bad-ranking':bad['rankingScore']=float('nan')
 if failure=='nan-score':bad['articles'][0]['score']=float('nan')
 c,s=baseline()
 try:m.apply_habr(c,s,{'videos':[bad,bad] if failure=='duplicate' else [bad]})
 except ValueError:pass
 else:raise AssertionError('Accepted '+failure)
for seconds,expected in [(239,0),(240,1)]:
 c,s=baseline();candidate=copy.deepcopy(row);candidate['durationSeconds']=seconds
 result=m.apply_habr(c,s,{'selection':{'minimumDurationSeconds':240},'videos':[candidate]})
 assert result['habrNew']==expected and result['habrExcluded']==1-expected
c,s=baseline();candidate=copy.deepcopy(row);candidate['durationSeconds']=240
result=m.apply_habr(c,s,{'selection':{'minimumDurationSeconds':240,'excludedVideoIds':[candidate['id']]},'videos':[candidate]})
assert result['habrNew']==0 and result['habrExcludedVideoIds']==[candidate['id']]
c,s=baseline(); low=copy.deepcopy(row);high=copy.deepcopy(row)
low['rankingScore']=10; high['rankingScore']=100; high['id']='fffffffffff'
m.apply_habr(c,s,{'videos':[low,high]})
assert abs(c[2]['score']-30/55)<1e-10 and abs(c[3]['score']-300/55)<1e-10
assert c[:2]==baseline()[0]
print('habr-overlay-ok')
`;
test("Habr overlay merges actual dub identity, preserves existing fields and separates article ratings", () => {
  const result = spawnSync("python3", ["-c", fixture], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /habr-overlay-ok/);
});
test("Habr card source line carries no HN recommendation claim", () => {
  assert.equal(cardSourceLine({ source: "habr", recommenders: 0, citations: 0 } as Parameters<typeof cardSourceLine>[0]), "Упоминается на Хабре");
});
