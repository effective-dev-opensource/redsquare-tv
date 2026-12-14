#!/usr/bin/env python3
"""Validate public generated data without network access or credentials."""
from collections import Counter
from datetime import datetime, timezone, timedelta
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
GENERATED = ROOT / 'src/data/generated/hackertube'
ID = re.compile(r'^[A-Za-z0-9_-]{11}$')
FILM_ID = re.compile(r'^film-[a-z0-9]+(?:-[a-z0-9]+)*$')
RUTUBE_ID = re.compile(r'^[0-9a-f]{32}$')
RUTUBE_COVER = re.compile(r'^https://pic\.(rtbcdn|rutube)\.ru/\S+$')


def valid_playback(playback):
    if playback['provider'] == 'youtube':
        return bool(ID.fullmatch(playback['videoId'])) and 'thumbnailUrl' not in playback
    return playback['provider'] == 'rutube' and bool(RUTUBE_ID.fullmatch(playback['videoId'])) and bool(RUTUBE_COVER.fullmatch(playback.get('thumbnailUrl', '')))


def main():
    manifest = json.loads((ROOT / 'data/hackertube/manifest.json').read_text())
    runtime = json.loads((GENERATED / 'runtime-manifest.json').read_text())
    assert runtime == manifest, 'Runtime manifest does not match reviewed authoring manifest'
    cards = json.loads((GENERATED / 'cards.json').read_text())
    by_id = {card['id']: card for card in cards}
    counts = Counter(category for card in cards for category in card['categoryIds'])
    # Base HackerTube accounting stays pinned; Overlays (films, dubs, curated) are counted in manifest['catalog'].
    assert manifest['counts']['selected'] == 3340, 'Selected HackerTube union mismatch'
    assert manifest['counts']['categories'] == {'engineering': 2276, 'space': 253, 'science': 1358, 'films': 4}, 'Base category counts mismatch'
    assert manifest['counts']['source'] == 6454, 'Source count mismatch'
    assert manifest['counts']['duplicateRows'] == 0, 'Unexpected duplicates'
    assert manifest['counts']['excludedOutsideMapping'] + manifest['counts']['selected'] == manifest['counts']['sourceUnique'], 'Source accounting mismatch'
    assert manifest['counts']['zeroRecommenders'] == 584
    catalog = manifest['catalog']
    assert len(cards) == len(by_id) == catalog['total'], 'Catalog union mismatch'
    assert dict(counts) == catalog['categories'], 'Category counts mismatch'
    assert catalog['russian'] == sum(card.get('audioLanguage') == 'ru' for card in cards), 'Russian count mismatch'
    # Overlays are checked against their own input files, not only against the manifest the importer wrote.
    films_data = json.loads((ROOT / 'data/films.json').read_text())
    swaps = json.loads((ROOT / 'data/ru-swaps.json').read_text())['swaps']
    curated = json.loads((ROOT / 'data/ru-curated.json').read_text())['videos']
    removed = {row['id'] for row in films_data['removed']}
    assert removed == {'JQymn5flcek'} and not removed & by_id.keys(), 'Unexpected film removals'
    hackertube = [card for card in cards if card.get('source') not in ('ru-curated', 'habr') and not FILM_ID.fullmatch(card['id'])]
    assert len(hackertube) == 3340 - len(removed), 'HackerTube cards lost outside the reviewed removals'
    assert catalog.get('dubs') == len(swaps) and catalog.get('curated') == len(curated) == 376 and catalog.get('films') == len(films_data['films']), 'Overlay counts mismatch'
    assert len(cards) == 3340 - len(removed) + len(curated) + catalog.get('filmsNew', 0) + catalog.get('habrNew', 0), 'Catalog total mismatch'
    for swap in swaps:
        card = by_id[swap['id']]
        assert card.get('playback') == {'provider': 'youtube', 'videoId': swap['ruVideoId']} and swap['ruVideoId'] != swap['id'], 'Swap playback mismatch: ' + swap['id']
        assert card['title'] == swap['ruTitle'] and card.get('originalTitle') == swap['originalTitle'] and card.get('audioLanguage') == 'ru', 'Swap fields mismatch: ' + swap['id']
        assert card.get('translation', {}).get('kind') == 'dub', 'Swap translation missing: ' + swap['id']
    for video in curated:
        assert by_id[video['id']].get('source') == 'ru-curated', 'Curated card missing: ' + video['id']
    for film in films_data['films']:
        card = by_id[film['id']]
        expected = None if film['playback'] == {'provider': 'youtube', 'videoId': film['id']} else film['playback']
        assert card.get('playback') == expected and card.get('source') == 'film', 'Film playback mismatch: ' + film['id']
        assert card['title'] == film['providerTitle'], 'Film title differs from the provider title: ' + film['id']
    reasons = json.loads((ROOT / 'data/hackertube/inclusion-reasons.json').read_text())
    assert reasons == {card['id']: card['categoryIds'] for card in cards}, 'Missing inclusion reason'
    for card in cards:
        assert (ID.fullmatch(card['id']) or FILM_ID.fullmatch(card['id'])) and card['title'], 'Invalid card'
        assert 'playback' not in card or valid_playback(card['playback']), 'Invalid playback target'
        assert len(card['categoryIds']) == len(set(card['categoryIds'])), 'Duplicate memberships'
        assert isinstance(card['score'], (int, float)), 'Missing source score'
    details = {}
    for index in range(16):
        shard = format(index, 'x')
        rows = json.loads((GENERATED / 'details' / (shard + '.json')).read_text())
        for vid, detail in rows.items():
            assert hashlib.sha256(vid.encode()).hexdigest()[0] == shard, 'Incorrect detail shard'
            assert vid in by_id and vid == detail['id'] and vid not in details, 'Invalid detail join'
            assert len(detail['relatedIds']) <= 20 and len(detail['relatedIds']) == len(set(detail['relatedIds'])), 'Duplicate related IDs'
            assert all(target in by_id and target != vid for target in detail['relatedIds']), 'Invalid related target'
            for mention in detail['mentions']:
                assert re.fullmatch(r'https://news.ycombinator.com/item\?id=\d+', mention['url']), 'Invalid HN source URL'
                assert isinstance(mention['recommendation'], bool), 'Missing recommendation/citation distinction'
            details[vid] = detail
    assert details.keys() == by_id.keys(), 'Detail coverage mismatch'
    habr_path = ROOT / 'data/habr-videos.json'
    if habr_path.exists():
        from statistics import median
        habr_data = json.loads(habr_path.read_text())
        overlay = habr_data['videos']
        selection = habr_data.get('selection', {})
        excluded = {row['id'] for row in overlay if not row.get('existingOnly') and (row['durationSeconds'] < selection.get('minimumDurationSeconds', 181) or row['id'] in selection.get('excludedVideoIds', []))}
        assert excluded == set(catalog['habrExcludedVideoIds']) and len(excluded) == catalog['habrExcluded'], 'Habr exclusion accounting mismatch'
        assert len(overlay) == len({row['id'] for row in overlay}) == catalog['habrInput'], 'Habr input accounting mismatch'
        neutral = median(card['score'] for card in cards if card.get('source') != 'habr' and card['score'] > 0)
        assert catalog['habrReferenceMedian'] == neutral, 'Habr reference median mismatch'
        source_median = median(row['rankingScore'] for row in overlay if row['id'] not in excluded and not row.get('existingOnly') and row['rankingScore'] > 0)
        assert catalog['habrSourceMedian'] == source_median, 'Habr source median mismatch'
        new, merges = set(), []
        for row in overlay:
            if row['id'] in excluded:
                assert row['id'] not in by_id, 'Excluded Habr video still present'
                continue
            targets = [card for card in cards if card.get('playback', {'provider': 'youtube', 'videoId': card['id']}) == {'provider': 'youtube', 'videoId': row['id']}]
            assert targets, 'Habr video missing from actual playback identities'
            for card in targets:
                detail = details[card['id']]
                actual = {article['id']: article for article in detail.get('habr', {}).get('articles', [])}
                assert all(actual.get(article['id']) == article for article in row['articles']), 'Habr article provenance changed'
                for article in actual.values():
                    assert re.fullmatch(r'https://habr\.com/ru/(?:articles|companies/[a-zA-Z0-9_-]+/blog)/' + article['id'] + r'/', article['url']), 'Unsafe Habr URL'
                    assert type(article['score']) in (int, float), 'Missing article rating'
                if card.get('source') == 'habr':
                    new.add(card['id'])
                    assert not row.get('existingOnly'), 'Existing match duplicated'
                    assert card.get('viewCount') == row.get('viewCount'), 'Habr view count changed'
                    assert card['title'] == row['providerTitle'] and card['summary'] == row['summaryRu'], 'Habr enrichment changed'
                    expected_categories = set(row['categoryIds']) | ({'science'} if 'space' in row['categoryIds'] else set())
                    assert set(card['categoryIds']) == expected_categories and card['tags'] == row['tags'], 'Habr categories/tags changed'
                    assert abs(card['score'] - row['rankingScore'] * neutral / source_median) < 1e-10 and card['recommenders'] == card['citations'] == 0, 'Habr normalized score mismatch'
                    assert card.get('languageSelectionBasis') == 'title-cyrillic' and 'audioLanguage' not in card, 'Title selection must not imply verified spoken Russian'
                    assert detail['description'] == row['summaryRu'] and not detail['mentions'], 'Habr detail mismatch'
                    assert detail['habr']['missingDescriptionEvidence'] == row['missingDescriptionEvidence'], 'Missing-description accounting changed'
                    assert detail['habr']['categoryUncertain'] == row['categoryUncertain'], 'Uncertain-category accounting changed'
                else:
                    merges.append({'videoId': row['id'], 'cardId': card['id']})
        assert len(new) == catalog['habrNew'] and len(merges) == catalog['habrMerged'], 'Habr import accounting mismatch'
        assert merges == catalog['habrMerges'], 'Habr merge identities changed'
    removed_mentions = catalog.get('mentionsRemoved', 0)
    assert sum(len(detail['mentions']) for detail in details.values()) == manifest['counts']['mentions'] - removed_mentions, 'Mention count mismatch'
    search = json.loads((GENERATED / 'search-index.json').read_text())
    indexed = set()
    for token, postings in search['postings'].items():
        assert token and len(postings) == len({vid for vid, _ in postings}), 'Invalid postings'
        for vid, weight in postings:
            assert vid in by_id and isinstance(weight, int) and weight > 0, 'Invalid search index join'
            indexed.add(vid)
    assert indexed == by_id.keys(), 'Search coverage mismatch'
    films = json.loads((ROOT / 'data/films.json').read_text())
    assert {card['id'] for card in cards if 'films' in card['categoryIds']} == {film['id'] for film in films['films']}, 'Film list mismatch'
    files = list(GENERATED.rglob('*.json'))
    assert all(path.stat().st_size < 8 * 1024 * 1024 for path in files), 'Generated file exceeds upload boundary'
    now = datetime.now(timezone.utc)
    fresh, stale, available, missing, non_embeddable = 0, 0, 0, 0, 0
    provider = GENERATED / 'provider-metadata.json'
    metadata = json.loads(provider.read_text()) if provider.exists() else {}
    targets = {card.get('playback', {'provider': 'youtube', 'videoId': card['id']})['videoId'] for card in cards if card.get('playback', {}).get('provider', 'youtube') == 'youtube'}
    assert not metadata.keys() - targets - by_id.keys(), 'Provider metadata outside catalog'
    for vid, entry in metadata.items():
        assert entry['status'] in ('available', 'not-returned'), 'Invalid provider status'
        checked = datetime.fromisoformat(entry['checkedAt'].replace('Z', '+00:00'))
        if timedelta(0) <= now - checked < timedelta(days=29):
            fresh += 1
        else:
            stale += 1
        available += entry['status'] == 'available'
        missing += entry['status'] == 'not-returned'
        non_embeddable += entry.get('embeddable') is False
    report = {'snapshot': manifest['snapshot'], 'counts': manifest['counts'], 'indexed': len(indexed),
              'details': len(details), 'generatedBytes': sum(path.stat().st_size for path in files),
              'maxFileBytes': max(path.stat().st_size for path in files),
              'metadata': {'fresh': fresh, 'stale': stale, 'unknown': len(targets - metadata.keys()),
                           'available': available, 'notReturned': missing, 'nonEmbeddable': non_embeddable},
              'playbackVerified': False}
    print(json.dumps(report, sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except (AssertionError, ValueError, KeyError, TypeError, OSError) as error:
        print('Catalog validation failed: ' + str(error), file=sys.stderr)
        sys.exit(1)
