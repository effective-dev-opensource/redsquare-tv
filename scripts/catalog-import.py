#!/usr/bin/env python3
"""Import the pinned public snapshot; never fetch provider metadata or media."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import unicodedata
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PIN = 'c61bd220d1f3899152f63e6b159eece612f4da49727cc9e970bebba70279892e'
SOURCE_URL = 'https://hackertube.org/download/hackertube-data.zip'
FILES = ('DATA.md', 'videos.jsonl', 'mentions.jsonl', 'taxonomy.json', 'related.jsonl', 'embeddings.npy', 'embedding_ids.json')
ID = re.compile(r'^[A-Za-z0-9_-]{11}$')


def tokens(text):
    text = unicodedata.normalize('NFKC', text).lower().replace('ё', 'е')
    return re.findall(r'[^\W_]+(?:[+#]+)?', text, re.UNICODE)


def digest(value):
    return hashlib.sha256(value).hexdigest()


def encode(value):
    return (json.dumps(value, ensure_ascii=False, separators=(',', ':'), sort_keys=True) + '\n').encode()


def read_source(source):
    source = Path(source)
    if source.is_file():
        raw = source.read_bytes()
        if digest(raw) != PIN:
            raise ValueError('Source checksum differs from the approved snapshot; review snapshot drift before import.')
        with zipfile.ZipFile(source) as archive:
            result = {}
            for name in FILES:
                matches = [entry for entry in archive.namelist() if entry.rsplit('/', 1)[-1] == name]
                if len(matches) != 1:
                    raise ValueError('Missing or ambiguous archive member: ' + name)
                result[name] = archive.read(matches[0])
        return result
    if not source.is_dir():
        raise ValueError('Source must be the pinned ZIP or an extracted source directory.')
    result = {name: (source / name).read_bytes() for name in FILES}
    manifest_path = ROOT / 'data/hackertube/manifest.json'
    if not manifest_path.exists():
        raise ValueError('Import the pinned ZIP first to establish individual extracted-file checksums.')
    expected = json.loads(manifest_path.read_text())['source']['files']
    if any(digest(data) != expected[name]['sha256'] for name, data in result.items()):
        raise ValueError('Extracted source does not match the pinned snapshot checksums.')
    return result


def parse_lines(data):
    return [json.loads(line) for line in data.splitlines() if line.strip()]


def median(values):
    ordered = sorted(values)
    return ordered[len(ordered) // 2] if ordered else 0


def apply_films(cards, shards, films):
    """IT films (data/films.json): new cards, updates of catalog films, and removals of unplayable ones."""
    by_id = {card['id']: card for card in cards}
    removed = {row['id'] for row in films.get('removed', [])}
    if removed - by_id.keys():
        raise ValueError('Film removal targets an unknown card.')
    removed_mentions = sum(len(rows[vid]['mentions']) for rows in shards.values() for vid in rows if vid in removed)
    cards = [card for card in cards if card['id'] not in removed]
    for rows in shards.values():
        for vid in list(rows):
            if vid in removed:
                del rows[vid]
            else:
                rows[vid]['relatedIds'] = [target for target in rows[vid]['relatedIds'] if target not in removed]
    by_id = {card['id']: card for card in cards}
    score = median(card['score'] for card in cards)
    film_ids = [film['id'] for film in films['films']]
    if len(set(film_ids)) != len(film_ids):
        raise ValueError('Duplicate film ID.')
    for film in films['films']:
        playback = film['playback']
        if playback['provider'] == 'youtube' and not ID.fullmatch(playback['videoId']):
            raise ValueError('Invalid film YouTube ID: ' + film['id'])
        if playback['provider'] == 'rutube' and not (re.fullmatch(r'[0-9a-f]{32}', playback['videoId']) and re.fullmatch(r'https://pic\.(rtbcdn|rutube)\.ru/\S+', playback.get('thumbnailUrl', ''))):
            raise ValueError('Invalid film RUTUBE playback: ' + film['id'])
        # Titles are always the provider's own title ; the curated list name stays as search text.
        fields = {
            'title': film['providerTitle'], 'originalTitle': film['titleRu'], 'audioLanguage': film['audioLanguage'],
            'durationSeconds': film['durationSeconds'], 'source': 'film', 'year': film.get('year'),
        }
        if not (playback['provider'] == 'youtube' and playback['videoId'] == film['id']):
            fields['playback'] = playback
            fields['channel'] = film.get('uploader') or ''
        detail_extra = {'film': {key: film.get(key) for key in ('year', 'kind', 'uploader', 'uploaderUrl', 'uploaderType', 'providerTitle', 'audioEvidence', 'checkedAt')}}
        if film['id'] in by_id:
            card = by_id[film['id']]
            if 'films' not in card['categoryIds']:
                raise ValueError('Existing film card is not in the films category: ' + film['id'])
            fields['originalTitle'] = film['titleRu']
            card.update(fields)
            if film.get('descriptionRu'):
                card['summary'] = film['descriptionRu']
        else:
            if not film['id'].startswith('film-'):
                raise ValueError('New film IDs must start with film-: ' + film['id'])
            card = {'id': film['id'], 'title': film['providerTitle'], 'channel': film.get('uploader') or '',
                    'summary': film.get('descriptionRu') or '', 'tags': [], 'topicIds': [], 'categoryIds': ['films'],
                    'score': score, 'recommenders': 0, 'citations': 0, **fields}
            cards.append(card)
            by_id[card['id']] = card
            shards[digest(card['id'].encode())[0]][card['id']] = {'id': card['id'], 'description': '', 'why': '', 'mentions': [], 'relatedIds': []}
        detail = shards[digest(card['id'].encode())[0]][card['id']]
        if film.get('descriptionRu'):
            detail['description'] = film['descriptionRu']
            detail['why'] = ''
        detail.update(detail_extra)
    # Films relate to other films first (random grid order is the site's job), then keep earlier links.
    ordered = sorted(film_ids, key=lambda vid: (-by_id[vid]['score'], vid))
    for vid in film_ids:
        detail = shards[digest(vid.encode())[0]][vid]
        detail['relatedIds'] = list(dict.fromkeys([target for target in ordered if target != vid] + detail['relatedIds']))[:20]
    return cards, {'films': len(film_ids), 'filmsRemoved': len(removed), 'mentionsRemoved': removed_mentions, 'filmsNew': sum(vid.startswith('film-') for vid in film_ids)}


def apply_swaps(cards, swaps):
    """Russian dubs (data/ru-swaps.json): swap only the playback target and the shown title in place."""
    by_id = {card['id']: card for card in cards}
    applied = 0
    for swap in swaps['swaps']:
        card = by_id.get(swap['id'])
        if card is None:
            raise ValueError('Dub swap targets an unknown card: ' + swap['id'])
        if not ID.fullmatch(swap['ruVideoId']) or not swap['ruTitle'].strip():
            raise ValueError('Invalid dub swap: ' + swap['id'])
        if not re.fullmatch(r'https://www\.youtube\.com/(channel/[A-Za-z0-9_-]+|@[\w.-]+)', swap['ruChannelUrl']):
            raise ValueError('Invalid dub channel URL: ' + swap['id'])
        card['originalTitle'] = card['title']
        card['originalChannel'] = card['channel']
        card['title'] = swap['ruTitle']
        card['channel'] = swap['ruChannel']
        card['playback'] = {'provider': 'youtube', 'videoId': swap['ruVideoId']}
        card['translation'] = {'channel': swap['ruChannel'], 'channelUrl': swap['ruChannelUrl'], 'kind': 'dub'}
        card['audioLanguage'] = 'ru'
        applied += 1
    return {'dubs': applied}



def apply_curated(cards, shards, curated):
    """curated Russian videos (data/ru-curated.json): new cards with YouTube stats and top comments."""
    existing = {card['id'] for card in cards}
    videos = curated['videos']
    ids = [video['id'] for video in videos]
    if len(set(ids)) != len(ids) or set(ids) & existing:
        raise ValueError('Curated IDs must be unique and new to the catalog.')
    for video in videos:
        if not ID.fullmatch(video['id']) or not video['title'].strip() or not set(video['categoryIds']) <= {'engineering', 'space', 'science'}:
            raise ValueError('Invalid curated video: ' + video['id'])
        if 'space' in video['categoryIds'] and 'science' not in video['categoryIds']:
            raise ValueError('Curated space video must also be in science: ' + video['id'])
        cards.append({
            'id': video['id'], 'title': video['title'].strip(), 'channel': video['channel'].strip(),
            'summary': video.get('summary') or '', 'tags': [], 'topicIds': [], 'categoryIds': sorted(video['categoryIds']),
            'score': video['score'], 'recommenders': 0, 'citations': 0, 'audioLanguage': 'ru', 'source': 'ru-curated',
            'durationSeconds': video.get('durationSeconds'),
        })
    # Related: the same channel within the subject first, then the subject, ties by score (no HN co-recommendations).
    by_subject = defaultdict(list)
    for video in videos:
        by_subject[video['subject']].append(video)
    for video in videos:
        peers = [peer for peer in by_subject[video['subject']] if peer['id'] != video['id']]
        peers.sort(key=lambda peer: (peer['channelId'] != video['channelId'], -peer['score'], -peer.get('ytScore', 0), peer['id']))
        shards[digest(video['id'].encode())[0]][video['id']] = {
            'id': video['id'], 'description': video.get('summary') or '', 'why': '', 'mentions': [],
            'relatedIds': [peer['id'] for peer in peers[:20]],
            'curated': {'channelUrl': video['channelUrl'], 'viewCount': video.get('viewCount'), 'likeCount': video.get('likeCount'),
                        'commentCount': video.get('commentCount'),
                        'comments': [{'author': comment['author'], 'text': comment['text'], 'likeCount': comment.get('likeCount') or 0} for comment in video.get('topComments', [])[:3]]},
        }
    return {'curated': len(videos)}


def apply_habr(cards, shards, overlay):
    import math
    from statistics import median as statistical_median
    rows = overlay['videos']
    ids = [row['id'] for row in rows]
    if len(ids) != len(set(ids)):
        raise ValueError('Duplicate Habr video IDs')
    selection = overlay.get('selection', {})
    minimum_duration = selection.get('minimumDurationSeconds', 181)
    excluded_ids = selection.get('excludedVideoIds', [])
    if type(minimum_duration) is not int or minimum_duration < 181 or len(excluded_ids) != len(set(excluded_ids)) or set(excluded_ids) - set(ids):
        raise ValueError('Invalid Habr selection policy')
    reference_score = statistical_median(card['score'] for card in cards if card['score'] > 0)
    identities = defaultdict(list)
    for card in cards:
        target = card.get('playback', {'provider': 'youtube', 'videoId': card['id']})
        identities[(target['provider'], target['videoId'])].append(card)
    added, merged, excluded = [], [], []
    for row in rows:
        vid = row['id']
        articles = row['articles']
        if type(row.get('rankingScore')) not in (int, float) or not math.isfinite(row['rankingScore']) or row['rankingScore'] < 0:
            raise ValueError('Invalid Habr ranking score')
        if not ID.fullmatch(vid) or not articles:
            raise ValueError('Invalid Habr identity/provenance')
        for article in articles:
            if (not isinstance(article['id'], str) or not re.fullmatch(r'\d+', article['id']) or
                    not re.fullmatch(r'https://habr\.com/ru/(?:articles|companies/[a-zA-Z0-9_-]+/blog)/' + article['id'] + r'/', article['url']) or
                    not isinstance(article['title'], str) or not article['title'].strip() or
                    type(article['score']) not in (int, float) or not math.isfinite(article['score'])):
                raise ValueError('Invalid public Habr article')
        matches = identities.get(('youtube', vid), [])
        if matches:
            for card in matches:
                detail = shards[digest(card['id'].encode())[0]][card['id']]
                existing = detail.get('habr', {}).get('articles', [])
                detail['habr'] = {'articles': list({a['id']: a for a in existing + articles}.values())}
                merged.append({'videoId': vid, 'cardId': card['id']})
            continue
        if row.get('existingOnly'):
            raise ValueError('Prepared existing Habr match no longer matches playback: ' + vid)
        categories = row['categoryIds']
        if (not categories or len(categories) != len(set(categories)) or
                not set(categories) <= {'engineering', 'space', 'science'} or
                not isinstance(row['providerTitle'], str) or not row['providerTitle'].strip() or
                type(row['durationSeconds']) is not int or row['durationSeconds'] <= 180 or
                row['languageSelectionBasis'] != 'title-cyrillic' or
                not isinstance(row['summaryRu'], str) or
                not isinstance(row['tags'], list) or any(not isinstance(tag, str) for tag in row['tags']) or
                type(row['missingDescriptionEvidence']) is not bool or type(row['categoryUncertain']) is not bool):
            raise ValueError('Invalid Habr enrichment: ' + vid)
        if 'viewCount' in row and (type(row['viewCount']) is not int or row['viewCount'] < 0):
            raise ValueError('Invalid Habr view count: ' + vid)
        if row['durationSeconds'] < minimum_duration or vid in excluded_ids:
            excluded.append(vid)
            continue
        if 'space' in categories and 'science' not in categories:
            categories = sorted(categories + ['science'])
        if any(card['id'] == vid for card in cards):
            raise ValueError('Habr stable ID collision: ' + vid)
        card = {'id': vid, 'title': row['providerTitle'], 'channel': row['channel'],
                'summary': row['summaryRu'], 'tags': row['tags'], 'topicIds': [],
                'categoryIds': categories, 'score': row['rankingScore'], 'source': 'habr',
                'recommenders': 0, 'citations': 0, 'durationSeconds': row['durationSeconds'],
                'languageSelectionBasis': 'title-cyrillic'}
        if 'viewCount' in row:
            card['viewCount'] = row['viewCount']
        cards.append(card)
        identities[('youtube', vid)].append(card)
        shards[digest(vid.encode())[0]][vid] = {'id': vid, 'description': row['summaryRu'],
            'why': '', 'mentions': [], 'relatedIds': [], 'habr': {'articles': articles,
            'languageSelectionBasis': 'title-cyrillic', 'missingDescriptionEvidence': row['missingDescriptionEvidence'],
            'categoryUncertain': row['categoryUncertain']}}
        added.append(vid)
    by_id = {card['id']: card for card in cards}
    positive_scores = [by_id[vid]['score'] for vid in added if by_id[vid]['score'] > 0]
    source_median = statistical_median(positive_scores) if positive_scores else 1
    # Normalize before the feed's logarithm; keep original catalog scores unchanged.
    for vid in added:
        by_id[vid]['score'] *= reference_score / source_median
    for vid in added:
        card = by_id[vid]
        tags = {tag.casefold() for tag in card['tags']}
        peers = [peer for peer in cards if peer['id'] != vid and set(peer['categoryIds']) & set(card['categoryIds'])]
        peers.sort(key=lambda peer: (-len(tags & {tag.casefold() for tag in peer['tags']}),
                                    -len(set(card['categoryIds']) & set(peer['categoryIds'])), -peer['score'], peer['id']))
        shards[digest(vid.encode())[0]][vid]['relatedIds'] = [peer['id'] for peer in peers[:20]]
    return {'habrInput': len(rows), 'habrNew': len(added), 'habrMerged': len(merged),
            'habrReferenceMedian': reference_score, 'habrSourceMedian': source_median, 'habrMerges': merged, 'habrExcluded': len(excluded), 'habrExcludedVideoIds': excluded}


def build(source, mapping, overrides, overlays=None):
    videos = parse_lines(source['videos.jsonl'])
    mentions = parse_lines(source['mentions.jsonl'])
    related = parse_lines(source['related.jsonl'])
    taxonomy = json.loads(source['taxonomy.json'])
    area_ids = {area['id'] for area in taxonomy['areas']}
    topic_area = {topic['id']: area['id'] for area in taxonomy['areas'] for topic in area['categories']}
    topic_names = {topic['id']: topic['name'] for area in taxonomy['areas'] for topic in area['categories']}
    for config in mapping['categories'].values():
        if set(config['areas']) - area_ids or set(config['topics']) - topic_area.keys():
            raise ValueError('Mapping contains unknown area/topic IDs.')
    if set(mapping['topicAliases']) - topic_area.keys():
        raise ValueError('Search aliases contain unknown topic IDs.')
    by_id = {}
    duplicate_rows = 0
    for video in videos:
        vid = video['vid']
        if not ID.fullmatch(vid) or video['url'] != 'https://www.youtube.com/watch?v=' + vid:
            raise ValueError('Invalid source video ID or URL.')
        if vid in by_id:
            if by_id[vid] != video:
                raise ValueError('Conflicting duplicate source video ID.')
            duplicate_rows += 1
            continue
        for category in video['categories']:
            if topic_area.get(category['id']) != category['area']:
                raise ValueError('Video contains an unknown taxonomy join.')
        if not video['title'] or not isinstance(video['score'], (int, float)):
            raise ValueError('Missing source title or score.')
        by_id[vid] = video
    included_films = overrides['included']
    if set(included_films) - by_id.keys():
        raise ValueError('Approved film is absent from source snapshot.')
    for vid, film in included_films.items():
        if film['upload'] != 'https://www.youtube.com/watch?v=' + vid or not film['source'].startswith('https://') or not film['evidence']:
            raise ValueError('Incomplete documentary evidence.')
    memberships = {}
    for vid, video in by_id.items():
        topics = {category['id'] for category in video['categories']}
        areas = {category['area'] for category in video['categories']}
        matched = [category for category, config in mapping['categories'].items()
                   if areas.intersection(config['areas']) or topics.intersection(config['topics'])]
        if vid in included_films:
            matched.append('films')
        if matched:
            memberships[vid] = sorted(set(matched))
    selected_ids = set(memberships)
    joined_mentions = defaultdict(list)
    seen_mentions = set()
    for mention in mentions:
        vid = mention['vid']
        key = (vid, mention['hn_comment_id'])
        if vid not in by_id or key in seen_mentions:
            raise ValueError('Invalid or duplicate HN mention join.')
        seen_mentions.add(key)
        if mention['hn_url'] != 'https://news.ycombinator.com/item?id=' + str(mention['hn_comment_id']):
            raise ValueError('Invalid HN URL.')
        if vid in selected_ids:
            joined_mentions[vid].append({
                'author': mention['author'], 'date': mention['month'], 'url': mention['hn_url'],
                'text': mention['text'], 'recommendation': mention['stance'] in ('rec', 'strong_rec'),
            })
    source_related = {}
    for row in related:
        if row['vid'] not in by_id or row['vid'] in source_related:
            raise ValueError('Invalid related-video source join.')
        if any(item['vid'] not in by_id for item in row['related']):
            raise ValueError('Invalid related-video target join.')
        source_related[row['vid']] = row['related']
    cards = []
    for vid in sorted(selected_ids):
        row = by_id[vid]
        if len(joined_mentions[vid]) != row['hn']['mentions']:
            raise ValueError('HN mention coverage mismatch for ' + vid)
        cards.append({
            'id': vid, 'title': row['title'], 'channel': row.get('channel') or '',
            'summary': row.get('summary') or '', 'tags': row['tags'],
            'topicIds': [topic['id'] for topic in row['categories']], 'categoryIds': memberships[vid],
            'score': row['score'], 'recommenders': row['hn']['recommenders'],
            'citations': sum(1 for mention in joined_mentions[vid] if not mention['recommendation']),
        })
    # Fallback candidates share an actual topic or tag; no fabricated source recommendation.
    topic_videos = defaultdict(set)
    tag_videos = defaultdict(set)
    for card in cards:
        for topic in card['topicIds']:
            topic_videos[topic].add(card['id'])
        for tag in card['tags']:
            tag_videos[tag.lower()].add(card['id'])
    shards = {format(index, 'x'): {} for index in range(16)}
    for card in cards:
        vid = card['id']
        row = by_id[vid]
        ranked = sorted(source_related.get(vid, []), key=lambda item: (-item['shared_recommenders'], item['vid']))
        selected_related = list(dict.fromkeys(item['vid'] for item in ranked if item['vid'] in selected_ids and item['vid'] != vid))[:20]
        similarity = Counter()
        for topic in card['topicIds']:
            similarity.update(topic_videos[topic])
        for tag in card['tags']:
            similarity.update(tag_videos[tag.lower()])
        for candidate in sorted(similarity, key=lambda candidate: (-similarity[candidate], -by_id[candidate]['score'], candidate)):
            if candidate != vid and candidate not in selected_related:
                selected_related.append(candidate)
            if len(selected_related) >= 20:
                break
        shards[digest(vid.encode())[0]][vid] = {
            'id': vid, 'description': row.get('summary') or '', 'why': row.get('why_hn') or '',
            'mentions': sorted(joined_mentions[vid], key=lambda item: (item['date'], item['url']), reverse=True),
            'relatedIds': selected_related,
        }
    overlay_counts = {}
    if overlays and overlays.get('films'):
        cards, counts_films = apply_films(cards, shards, overlays['films'])
        overlay_counts.update(counts_films)
    if overlays and overlays.get('swaps'):
        overlay_counts.update(apply_swaps(cards, overlays['swaps']))
    if overlays and overlays.get('curated'):
        overlay_counts.update(apply_curated(cards, shards, overlays['curated']))
    if overlays and overlays.get('habr'):
        overlay_counts.update(apply_habr(cards, shards, overlays['habr']))
    cards.sort(key=lambda card: card['id'])
    postings = defaultdict(dict)
    for card in cards:
        fields = [(card['title'], 8), (card.get('originalTitle', ''), 6), (card['channel'], 3), (card['summary'], 1), (' '.join(card['tags']), 4)]
        for topic in card['topicIds']:
            fields.append((topic + ' ' + topic_names[topic] + ' ' + ' '.join(mapping['topicAliases'].get(topic, [])), 6))
        for category in card['categoryIds']:
            fields.append((' '.join(mapping['categories'][category]['aliases']), 5))
        if card.get('translation'):
            fields.append((card['translation']['channel'] + ' ' + card.get('originalChannel', ''), 3))
        for value, weight in fields:
            for token in set(tokens(value)):
                postings[token][card['id']] = max(postings[token].get(card['id'], 0), weight)
    search = {'version': 1, 'postings': {token: sorted(ids.items()) for token, ids in sorted(postings.items())}, 'aliases': mapping['topicAliases']}
    candidates = [{'id': vid, 'title': video['title'], 'categoryIds': memberships.get(vid, []),
                   'status': 'included' if vid in included_films else ('excluded' if vid in overrides['excluded'] else 'pending-evidence')}
                  for vid, video in sorted(by_id.items()) if video['content_type'] == 'documentary']
    selected_count = len(selected_ids)
    counts = {
        'source': len(videos), 'sourceUnique': len(by_id), 'duplicateRows': duplicate_rows,
        'selected': selected_count, 'excludedOutsideMapping': len(by_id) - selected_count,
        'categories': {category: sum(category in memberships[vid] for vid in selected_ids) for category in mapping['categories']},
        'zeroRecommenders': sum(by_id[vid]['hn']['recommenders'] == 0 for vid in selected_ids),
        'news': sum(by_id[vid]['shelf_life'] == 'news' for vid in selected_ids),
        'newsContentType': sum(by_id[vid]['content_type'] == 'news' for vid in selected_ids),
        'mentions': sum(len(value) for value in joined_mentions.values()),
        'documentaryCandidates': len(candidates), 'pendingDocumentaries': sum(row['status'] == 'pending-evidence' for row in candidates),
        'selectedDocumentaryCandidates': sum(bool(row['categoryIds']) for row in candidates),
        'selectedPendingDocumentaries': sum(bool(row['categoryIds']) and row['status'] == 'pending-evidence' for row in candidates),
    }
    catalog = {
        'total': len(cards),
        'categories': {category: sum(category in card['categoryIds'] for card in cards) for category in mapping['categories']},
        'russian': sum(card.get('audioLanguage') == 'ru' for card in cards),
        **overlay_counts,
    }
    mapping_hash = digest(encode(mapping) + encode(overrides) + encode(overlays or {}))
    snapshot = PIN[:16] + ('-v3-' if overlays else '-v1-') + mapping_hash[:12]
    manifest = {'schemaVersion': 1, 'mappingVersion': mapping['version'], 'mappingSha256': mapping_hash,
                'snapshot': snapshot, 'counts': counts, 'catalog': catalog,
                'source': {'url': SOURCE_URL, 'exportDate': '2026-10-31', 'sha256': PIN,
                           'files': {name: {'bytes': len(data), 'sha256': digest(data)} for name, data in source.items()}},
                'attribution': ['https://hackertube.org', 'https://huggingface.co/datasets/open-index/hacker-news'],
                'policy': 'Source classifications and HN recommendations are not playback or factual-accuracy verification.'}
    return cards, shards, search, manifest, candidates


def atomic_write(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as handle:
        handle.write(data)
        temporary = handle.name
    os.replace(temporary, path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True)
    args = parser.parse_args()
    source = read_source(args.source)
    mapping = json.loads((ROOT / 'data/hackertube/category-map.json').read_text())
    overrides = json.loads((ROOT / 'data/hackertube/documentary-overrides.json').read_text())
    overlays = {}
    for name, path in (('films', 'data/films.json'), ('swaps', 'data/ru-swaps.json'), ('curated', 'data/ru-curated.json'), ('habr', 'data/habr-videos.json')):
        if (ROOT / path).exists():
            overlays[name] = json.loads((ROOT / path).read_text())
    cards, shards, search, manifest, candidates = build(source, mapping, overrides, overlays)
    expected = {'source': 6454, 'selected': 3340, 'categories': {'engineering': 2276, 'space': 253, 'science': 1358, 'films': 4}}
    for key, value in expected.items():
        if manifest['counts'][key] != value:
            raise ValueError('Approved mapping count changed: ' + key)
    generated = ROOT / 'src/data/generated/hackertube'
    outputs = {generated / 'cards.json': encode(cards), generated / 'search-index.json': encode(search),
               generated / 'runtime-manifest.json': encode(manifest),
               ROOT / 'data/hackertube/manifest.json': encode(manifest),
               ROOT / 'data/hackertube/documentary-candidates.json': encode(candidates)}
    outputs.update({generated / 'details' / (shard + '.json'): encode(rows) for shard, rows in shards.items()})
    if any(len(data) > 8 * 1024 * 1024 for data in outputs.values()):
        raise ValueError('Generated output exceeds deployment per-file limit.')
    if sum(len(data) for path, data in outputs.items() if generated in path.parents) > 29 * 1024 * 1024:
        raise ValueError('Generated public data leaves insufficient room in deployment manifest.')
    # Validate and materialize all output bytes before replacing any previous generated file.
    for path, data in outputs.items():
        atomic_write(path, data)
    raw = ROOT / '.cache/hackertube/source'
    for name, data in source.items():
        atomic_write(raw / name, data)
    audit = {card['id']: card['categoryIds'] for card in cards}
    atomic_write(ROOT / 'data/hackertube/inclusion-reasons.json', encode(audit))
    print(json.dumps({'snapshot': manifest['snapshot'], 'counts': manifest['counts'],
                      'generatedBytes': sum(len(data) for path, data in outputs.items() if generated in path.parents),
                      'maxFileBytes': max(map(len, outputs.values()))}, sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, zipfile.BadZipFile) as error:
        print('Import failed: ' + str(error), file=sys.stderr)
        sys.exit(1)
