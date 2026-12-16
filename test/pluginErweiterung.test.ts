/**
 * 0.3.9 — Plugin-Erweiterungen: Katalog-Felder an `apiKey` (Titel, Beschreibung, Hinweis, Bezugslink, Einrichtungsseite),
 * `kontext.eigenerLauf()` (Regel des Laufs ohne Art) und die Klasse in der Schluessel-Anfrage (Paketpruefung des Servers).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anmeldungenOf, type ApiKeyAnmeldung, type ISchluessel } from '@martinschmieschek/slopdogs-core';
import { BaseDogLauf, type SchluesselAnfrageAnAnbieter } from '@martinschmieschek/slopdogs-core/runtime';

function apiKeyVon(eintrag: Record<string, unknown>): ApiKeyAnmeldung {
    class Halter {
        static readonly anmeldung = [{ art: 'apiKey', alias: 'tg', domains: ['api.telegram.org'], wozu: 'Senden', ...eintrag }];
    }
    const [a] = anmeldungenOf(Halter);
    assert.equal(a?.art, 'apiKey');
    return a as ApiKeyAnmeldung;
}

test('apiKey mit Katalog-Feldern: Titel, Beschreibung, Hinweis, Bezugslink und Einrichtungsseite bleiben', () => {
    const a = apiKeyVon({
        titel: '  Telegram-Bot  ',
        beschreibung: 'Token von BotFather',
        hinweis: 'Nur bezahlt im EWR',
        bezugUrl: 'https://t.me/BotFather',
        einrichtenPfad: '/api/telegram/einrichten',
    });
    assert.equal(a.titel, 'Telegram-Bot');
    assert.equal(a.beschreibung, 'Token von BotFather');
    assert.equal(a.hinweis, 'Nur bezahlt im EWR');
    assert.equal(a.bezugUrl, 'https://t.me/BotFather');
    assert.equal(a.einrichtenPfad, '/api/telegram/einrichten');
});

test('apiKey: unsichere Links und fremde Pfade fallen weg, der Eintrag bleibt', () => {
    for (const bezugUrl of [
        'http://t.me/BotFather',
        'javascript:alert(1)',
        'https://user:pw@t.me/',
        'https://t.me/\nX',
        'https://' + 'a'.repeat(300) + '.de/',
        'kein link',
    ]) {
        const a = apiKeyVon({ bezugUrl });
        assert.equal(a.bezugUrl, undefined, bezugUrl);
        assert.equal(a.alias, 'tg');
    }
    for (const einrichtenPfad of [
        '/k/telegram',
        '/api/telegram/../auth',
        'https://evil.example/api/x',
        '/api/Telegram/x',
        '/api/telegram/:id',
    ]) {
        assert.equal(apiKeyVon({ einrichtenPfad }).einrichtenPfad, undefined, einrichtenPfad);
    }
});

test('apiKey: Texte werden gekuerzt, leere fallen weg', () => {
    const a = apiKeyVon({ titel: 'x'.repeat(200), beschreibung: '   ', hinweis: 42 });
    assert.equal(a.titel?.length, 80);
    assert.equal('beschreibung' in a, false);
    assert.equal('hinweis' in a, false);
});

const DOG = { name: 'SendeDog' };

test('eigenerLauf: anonym ohne Rueckfrage, ohne Regel nicht_verfuegbar', () => {
    let gefragt = 0;
    const anonym = new BaseDogLauf(null, { eigenerLauf: () => (gefragt++, null) });
    assert.deepEqual(anonym.eigenerLaufLuecke(), { grund: 'anonym' });
    assert.equal(gefragt, 0);
    assert.equal(anonym.persoenlich, false);
    const ohneRegel = new BaseDogLauf('nutzer-a', {});
    assert.deepEqual(ohneRegel.eigenerLaufLuecke(), { grund: 'nicht_verfuegbar' });
    assert.equal(ohneRegel.persoenlich, true);
});

test('eigenerLauf: die Regel des Servers entscheidet, jedes Ergebnis macht den Lauf persoenlich', () => {
    const gruende: string[] = [];
    const ja = new BaseDogLauf('nutzer-a', { eigenerLauf: () => null, beiPersoenlich: (g) => gruende.push(g) });
    assert.equal(ja.eigenerLaufLuecke(), null);
    assert.deepEqual(gruende, ['eigenerlauf']);
    for (const grund of ['fremder_kennel', 'fremde_dogs', 'nicht_bestaetigt'] as const) {
        const lauf = new BaseDogLauf('nutzer-a', { eigenerLauf: () => ({ grund }) });
        assert.deepEqual(lauf.eigenerLaufLuecke(), { grund });
        assert.equal(lauf.persoenlich, true);
    }
    const mitPfad = new BaseDogLauf('nutzer-a', { eigenerLauf: () => ({ grund: 'nicht_bestaetigt', bestaetigenPfad: '/kennels/k1' }) });
    assert.deepEqual(mitPfad.eigenerLaufLuecke(), { grund: 'nicht_bestaetigt', bestaetigenPfad: '/kennels/k1' });
});

test('eigenerLauf: Unbekanntes oder eine werfende Regel gilt nie als Erlaubnis', () => {
    for (const roh of [undefined, 'ok', { grund: 'nicht_verbunden' }, { grund: 'erfunden' }, true, 0]) {
        const lauf = new BaseDogLauf('nutzer-a', { eigenerLauf: () => roh });
        assert.deepEqual(lauf.eigenerLaufLuecke(), { grund: 'nicht_verfuegbar' }, String(roh));
    }
    const wirft = new BaseDogLauf('nutzer-a', {
        eigenerLauf: () => {
            throw new Error('kaputt');
        },
    });
    assert.deepEqual(wirft.eigenerLaufLuecke(), { grund: 'nicht_verfuegbar' });
});

test('eigenerLauf am Kontext: dieselbe Antwort wie der Lauf', async () => {
    const lauf = new BaseDogLauf('nutzer-a', { eigenerLauf: () => ({ grund: 'fremde_dogs' }) });
    const kontext = lauf.kontextFuer(DOG);
    assert.deepEqual(await kontext.eigenerLauf!(), { grund: 'fremde_dogs' });
});

test('Schluessel-Anfrage traegt die Klasse des Dogs (Paketpruefung im Server)', async () => {
    class TgDog {
        static readonly anmeldung = [{ art: 'apiKey', alias: 'tg', domains: ['api.telegram.org'], wozu: 'Senden' }];
        readonly name = 'TgDog';
    }
    const anfragen: SchluesselAnfrageAnAnbieter[] = [];
    const lauf = new BaseDogLauf('nutzer-a', {
        schluessel: {
            schluessel: async (anfrage) => {
                anfragen.push(anfrage);
                return null as ISchluessel | null;
            },
        },
    });
    const dog = new TgDog();
    assert.equal(await lauf.kontextFuer(dog).schluessel!('tg'), null);
    assert.equal(anfragen.length, 1);
    assert.equal(anfragen[0].klasse, TgDog);
    assert.deepEqual([...anfragen[0].domains], ['api.telegram.org']);
});
