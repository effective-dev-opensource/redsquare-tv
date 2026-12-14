import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

const pythonFixture = String.raw`
import importlib.util,json,copy
from pathlib import Path
spec=importlib.util.spec_from_file_location('catalog_import',Path('scripts/catalog-import.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
first='aaaaaaaaaaa';second='bbbbbbbbbbb'
taxonomy={'areas':[{'id':'software','categories':[{'id':'programming','name':'Programming'}]},{'id':'physics','categories':[{'id':'space','name':'Space'}]}]}
def row(vid,topics):
 return {'vid':vid,'url':'https://www.youtube.com/watch?v='+vid,'title':'Unique '+vid,'channel':'Fixture channel','summary':'Description','why_hn':'Source reason','tags':['test'],'categories':[{'id':topic,'area':area} for topic,area in topics],'score':1,'hn':{'mentions':1,'recommenders':0},'content_type':'news','shelf_life':'news'}
rows=[row(first,[('programming','software'),('space','physics')]),row(second,[('space','physics')])]
mentions=[{'vid':vid,'hn_comment_id':i+1,'hn_url':'https://news.ycombinator.com/item?id='+str(i+1),'author':'author','month':'2026-10','text':'A real citation','stance':'reference'} for i,vid in enumerate([first,second])]
def lines(rows): return b'\n'.join(json.dumps(row).encode() for row in rows)
source={'videos.jsonl':lines(rows),'mentions.jsonl':lines(mentions),'related.jsonl':lines([{'vid':first,'related':[{'vid':second,'shared_recommenders':1}]}]),'taxonomy.json':json.dumps(taxonomy).encode(),'DATA.md':b'fixture','embeddings.npy':b'fixture','embedding_ids.json':json.dumps([first,second]).encode()}
mapping={'version':1,'categories':{'engineering':{'areas':['software'],'topics':[],'aliases':['разработка']},'space':{'areas':[],'topics':['space'],'aliases':['космос']},'science':{'areas':['physics'],'topics':[],'aliases':['наука']},'films':{'areas':[],'topics':[],'aliases':[]}},'topicAliases':{'space':['астрономия']}}
overrides={'included':{},'excluded':{}}
cards,shards,index,manifest,candidates=m.build(source,mapping,overrides)
assert len(cards)==2
assert cards[0]['categoryIds']==['engineering','science','space']
assert manifest['counts']['categories']=={'engineering':1,'space':2,'science':2,'films':0}
assert manifest['counts']['zeroRecommenders']==2 and manifest['counts']['news']==2
assert cards[0]['citations']==1 and cards[0]['recommenders']==0
assert len(index['postings']['астрономия'])==2
assert index['postings']['unique'][0][1]==8
assert m.build(source,mapping,overrides)==m.build(source,mapping,overrides)
assert shards[m.digest(first.encode())[0]][first]['relatedIds']==[second]
assert shards[m.digest(first.encode())[0]][first]['mentions'][0]['recommendation'] is False
assert m.tokens('ЁЖ C++ C#')==['еж','c++','c#']
for broken in ['unknown-taxonomy','unknown-join','duplicate-mention','conflicting-duplicate']:
 bad=copy.deepcopy(source)
 if broken=='unknown-taxonomy':
  changed=copy.deepcopy(rows); changed[0]['categories'][0]['id']='missing';bad['videos.jsonl']=lines(changed)
 elif broken=='unknown-join':
  changed=copy.deepcopy(mentions);changed[0]['vid']='ccccccccccc';bad['mentions.jsonl']=lines(changed)
 elif broken=='duplicate-mention': bad['mentions.jsonl']=lines(mentions+[mentions[0]])
 else:
  changed=copy.deepcopy(rows[0]);changed['title']='Conflicting title';bad['videos.jsonl']=lines(rows+[changed])
 try: m.build(bad,mapping,overrides)
 except ValueError: pass
 else: raise AssertionError('Accepted '+broken)
print('import-fixture-ok')
`;

test("import applies overlapping memberships without caps and preserves citation-only/news records", () => {
  const result = spawnSync("python3", ["-c", pythonFixture], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /import-fixture-ok/);
});

test("versioned source accounting, search coverage and all detail shards validate offline", () => {
  const result = spawnSync("python3", ["scripts/catalog-check.py"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.counts.source, 6454);
  assert.equal(report.counts.selected, 3340);
  const manifest = JSON.parse(readFileSync("data/hackertube/manifest.json", "utf8"));
  assert.equal(report.indexed, manifest.catalog.total);
  assert.equal(report.details, manifest.catalog.total);
  assert.equal(report.counts.excludedOutsideMapping, 3114);
  assert.equal(report.playbackVerified, false);
});

test("failed source validation leaves existing generated outputs untouched", () => {
  const path = "src/data/generated/hackertube/cards.json";
  const before = readFileSync(path);
  const result = spawnSync("python3", ["scripts/catalog-import.py", "--source", "package.json"], { encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /checksum differs/);
  assert.deepEqual(readFileSync(path), before);
});
