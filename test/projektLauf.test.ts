/**
 * 0.3.10 — Projekt-Vertrag: `kontext.projekt()` / `projektLuecke()`, Persoenlichkeit des Laufs und die Konstanten.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    PROJEKT_EINSTELLUNG_STANDARD,
    PROJEKT_EREIGNIS_ARTEN,
    PROJEKT_LAUSCHER_FILTER,
    PROJEKT_OPS,
    type IProjektLauf,
} from '@martinschmieschek/slopdogs-core';
import * as runtime from '@martinschmieschek/slopdogs-core/runtime';
import { BaseDogLauf, type IProjektLaufAnbieter } from '@martinschmieschek/slopdogs-core/runtime';

const DOG = { name: 'ProjektDog' };

function projektLauf(): IProjektLauf {
    return {
        projekt: 'abc123def456',
        art: 'voll',
        rolle: 'editor',
        handle: async () => ({ ok: true, projekt: 'abc123def456', daten: {} }),
    };
}

test('ohne Anbieter: projekt() null, projektLuecke() null, Lauf nicht persoenlich', async () => {
    const lauf = new BaseDogLauf('nutzer-a', {});
    const kontext = lauf.kontextFuer(DOG);
    assert.equal(await kontext.projekt!(), null);
    assert.equal(await kontext.projektLuecke!(), null);
    assert.equal(lauf.persoenlich, false);
});

test('Anbieter liefert ein Projekt: Lauf persoenlich mit Grund projekt, Dog und Klasse gehen an den Anbieter', async () => {
    const gruende: string[] = [];
    const anfragen: { dog: string; klasse: unknown }[] = [];
    const anbieter: IProjektLaufAnbieter = {
        projekt: async (a) => (anfragen.push(a), projektLauf()),
    };
    const lauf = new BaseDogLauf('nutzer-a', { projekt: anbieter, beiPersoenlich: (g) => gruende.push(g) });
    const projekt = await lauf.kontextFuer(DOG).projekt!();
    assert.equal(projekt?.projekt, 'abc123def456');
    assert.equal(lauf.persoenlich, true);
    assert.deepEqual(gruende, ['projekt']);
    assert.equal(anfragen[0]?.dog, 'ProjektDog');
});

test('Anbieter liefert null: nicht persoenlich', async () => {
    const lauf = new BaseDogLauf('nutzer-a', { projekt: { projekt: async () => null } });
    assert.equal(await lauf.kontextFuer(DOG).projekt!(), null);
    assert.equal(lauf.persoenlich, false);
});

test('projekt() zweimal: der Anbieter wird je Dog nur einmal gefragt', async () => {
    let gefragt = 0;
    const lauf = new BaseDogLauf('nutzer-a', { projekt: { projekt: async () => (gefragt++, projektLauf()) } });
    const kontext = lauf.kontextFuer(DOG);
    const [a, b] = [await kontext.projekt!(), await kontext.projekt!()];
    assert.equal(a, b);
    assert.equal(gefragt, 1);
});

test('projektLuecke: Grund vom Anbieter; angemeldet macht sie persoenlich, anonym nicht', async () => {
    const anbieter: IProjektLaufAnbieter = {
        projekt: async () => null,
        luecke: async () => ({ fehler: 'bindung_tot', grund: 'kennel_fehlt' }),
    };
    const angemeldet = new BaseDogLauf('nutzer-a', { projekt: anbieter });
    assert.deepEqual(await angemeldet.kontextFuer(DOG).projektLuecke!(), { fehler: 'bindung_tot', grund: 'kennel_fehlt' });
    assert.equal(angemeldet.persoenlich, true);
    const anonym = new BaseDogLauf(null, { projekt: anbieter });
    assert.deepEqual(await anonym.kontextFuer(DOG).projektLuecke!(), { fehler: 'bindung_tot', grund: 'kennel_fehlt' });
    assert.equal(anonym.persoenlich, false);
    const keine = new BaseDogLauf('nutzer-a', { projekt: { projekt: async () => null, luecke: async () => null } });
    assert.equal(await keine.kontextFuer(DOG).projektLuecke!(), null);
    assert.equal(keine.persoenlich, false);
});

test('Konstanten: Standard-Einstellung, Ops, Ereignis-Arten und Lauscher-Filter sind vorhanden und eingefroren', () => {
    assert.deepEqual(PROJEKT_EINSTELLUNG_STANDARD, {
        einwerfen: 'leser',
        schreiben: 'editor',
        freigeben: 'besitzer',
        freigebenGemini: false,
        worker: 'besitzer',
        abnahme: 'besitzer',
        binden: 'editor',
        besucher: false,
        lauscherSchreiben: false,
    });
    for (const k of [PROJEKT_EINSTELLUNG_STANDARD, PROJEKT_OPS, PROJEKT_EREIGNIS_ARTEN, PROJEKT_LAUSCHER_FILTER]) {
        assert.equal(Object.isFrozen(k), true);
    }
    assert.equal(PROJEKT_OPS.includes('freigeben'), true);
    assert.equal(PROJEKT_EREIGNIS_ARTEN.length, 18);
    assert.equal(PROJEKT_EREIGNIS_ARTEN.includes('wartet_mensch'), false);
    assert.equal(PROJEKT_LAUSCHER_FILTER.includes('wartet_mensch'), true);
    assert.equal(PROJEKT_LAUSCHER_FILTER.length, 19);
    assert.deepEqual(runtime.PROJEKT_OPS, PROJEKT_OPS);
});
