/**
 * Anmeldung als Baustein (0.3.4): `static anmeldung` an der Klasse, der Lauf-Kontext der Base-Dogs, die Verbindung
 * nur fuer den ausfuehrenden Nutzer und nur fuer angemeldete Arten, der persoenliche Lauf und der Nutzer-Namensraum
 * im Cache — und dass alte Dogs ohne `anmeldung` genau so laufen wie vorher.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    Dog,
    anmeldungenOf,
    schluesselPlatzhalter,
    verlangteDomains,
    verlangteRechte,
    type Anmeldung,
    type ISchluessel,
    type IBaseDogLaufKontext,
    type ICacheHandler,
    type IHuntingDog,
    type ITileFeatureCache,
    type IVerbindung,
    type VerbindungsLuecke,
    VERBINDUNGS_LUECKE_GRUENDE,
    pruefeVerbindungsLuecke,
} from '@martinschmieschek/slopdogs-core';
import {
    KennelRun,
    type ISchluesselAnbieter,
    type IVerbindungsAnbieter,
    type SchluesselAnfrageAnAnbieter,
    type VerbindungsAnfrageAnAnbieter,
} from '@martinschmieschek/slopdogs-core/runtime';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DogClass = new (...args: any[]) => IHuntingDog<unknown>;

/** Ein Cache im Speicher, der sich jeden Schluessel merkt. */
class MerkCache implements ICacheHandler {
    readonly keys: string[] = [];
    private readonly rows = new Map<string, unknown>();
    readonly tile = { marker: 'tile' } as unknown as ITileFeatureCache;
    async get<T>(key: string): Promise<T | undefined> {
        this.keys.push(key);
        return this.rows.get(key) as T | undefined;
    }
    async set<T>(key: string, value: T): Promise<void> {
        this.keys.push(key);
        this.rows.set(key, value);
    }
    async has(key: string): Promise<boolean> {
        this.keys.push(key);
        return this.rows.has(key);
    }
    async getOrFetch<T>(key: string, _ttlMs: number, factory: () => Promise<T>): Promise<T> {
        this.keys.push(key);
        if (this.rows.has(key)) return this.rows.get(key) as T;
        const value = await factory();
        this.rows.set(key, value);
        return value;
    }
    async invalidate(): Promise<void> {}
    async invalidateByPrefix(): Promise<void> {}
    async prune(): Promise<void> {}
    getTileFeatureCache(): ITileFeatureCache {
        return this.tile;
    }
}

/** Ein Anbieter, der jede Anfrage notiert und fuer `verbunden` ein Verbindungsobjekt liefert. */
class FakeAnbieter implements IVerbindungsAnbieter {
    readonly anfragen: VerbindungsAnfrageAnAnbieter[] = [];
    constructor(
        private readonly verbunden: boolean,
        private readonly freigabe = true,
    ) {}
    freigegeben(): boolean {
        return this.freigabe;
    }
    async verbindung(anfrage: VerbindungsAnfrageAnAnbieter): Promise<IVerbindung | null> {
        this.anfragen.push(anfrage);
        if (!this.verbunden) return null;
        return { art: 'google', fetch: async () => new Response('ok') };
    }
}

/** Was ein Dog in seinem Lauf gesehen hat. */
interface Gesehen {
    kontext?: IBaseDogLaufKontext;
    verbindung?: IVerbindung | null;
    cache?: ICacheHandler;
    tile?: ITileFeatureCache;
}

/** Ein alter Base-Dog: kein `anmeldung`, kein setLaufKontext — cacht und nimmt den Tile-Cache wie bisher. */
function alterDog(gesehen: Gesehen): DogClass {
    return class AlterDog extends Dog<string> {
        get name() {
            return 'AlterDog';
        }
        get required() {
            return [] as DogClass[];
        }
        get optional() {
            return [] as DogClass[];
        }
        setCacheHandler(handler: ICacheHandler) {
            gesehen.cache = handler;
        }
        setTileFeatureCache(tile: ITileFeatureCache) {
            gesehen.tile = tile;
        }
        protected yieldCollectorFactory = async () => gesehen.cache!.getOrFetch('wetter:52.1:8.7', 1000, async () => 'sonnig');
    };
}

/** Ein Drive-artiger Dog: verlangt google mit drive.file, will den Kontext, cacht. */
function driveDog(
    gesehen: Gesehen,
    anmeldung: readonly Anmeldung[] = [{ art: 'google', rechte: ['drive.file'], wozu: 'Dateien' }],
): DogClass {
    return class DriveTestDog extends Dog<string> {
        static readonly anmeldung = anmeldung;
        private kontext?: IBaseDogLaufKontext;
        get name() {
            return 'DriveTestDog';
        }
        get required() {
            return [] as DogClass[];
        }
        get optional() {
            return [] as DogClass[];
        }
        setLaufKontext(kontext: IBaseDogLaufKontext) {
            this.kontext = kontext;
            gesehen.kontext = kontext;
        }
        setCacheHandler(handler: ICacheHandler) {
            gesehen.cache = handler;
        }
        setTileFeatureCache(tile: ITileFeatureCache) {
            gesehen.tile = tile;
        }
        protected yieldCollectorFactory = async () => {
            gesehen.verbindung = await this.kontext!.verbindung('google');
            return gesehen.cache!.getOrFetch('liste', 1000, async () => (gesehen.verbindung ? 'privat' : 'oeffentlich'));
        };
    };
}

function kennelRun(name: string, cls: DogClass, cache: ICacheHandler, userId: string | null): KennelRun {
    const run = new KennelRun(
        { id: `anmeldung-${name}`, dogIds: [`base:${name}`] },
        new Map([[name, cls]]),
        async () => [],
        {},
        undefined,
        [],
        cache,
    );
    run.setCapabilityContext({ userId, isSuperUser: false });
    return run;
}

test('Alter Dog ohne anmeldung: Cache-Schluessel unveraendert, Tile-Cache wie bisher, nie persoenlich', async () => {
    const gesehen: Gesehen = {};
    const cache = new MerkCache();
    const anbieter = new FakeAnbieter(true);
    const run = kennelRun('AlterDog', alterDog(gesehen), cache, 'nutzer-a');
    const persoenlich: string[] = [];
    run.setBaseDogLaufOptionen({ verbindungen: anbieter, beiPersoenlich: (g) => persoenlich.push(g) });
    const season = await run.run();
    assert.equal(season.exhausted.find((d) => d.name === 'AlterDog')?.collected, 'sonnig');
    assert.deepEqual(cache.keys, ['wetter:52.1:8.7']);
    assert.equal(gesehen.tile, cache.tile);
    assert.deepEqual(anbieter.anfragen, []);
    assert.deepEqual(persoenlich, []);
    assert.deepEqual(run.persoenlicheNutzungen, []);
});

test('Alter Dog ohne Lauf-Optionen: laeuft wie vor 0.3.4', async () => {
    const gesehen: Gesehen = {};
    const cache = new MerkCache();
    const run = new KennelRun(
        { id: 'anmeldung-ohne', dogIds: ['base:AlterDog'] },
        new Map([['AlterDog', alterDog(gesehen)]]),
        async () => [],
        {},
        undefined,
        [],
        cache,
    );
    const season = await run.run();
    assert.equal(season.exhausted.find((d) => d.name === 'AlterDog')?.collected, 'sonnig');
    assert.deepEqual(cache.keys, ['wetter:52.1:8.7']);
});

test('Dog mit setLaufKontext, aber ohne anmeldung: Nutzer sichtbar, verbindung() null, Anbieter nie gefragt', async () => {
    const gesehen: Gesehen = {};
    const cache = new MerkCache();
    const anbieter = new FakeAnbieter(true);
    const run = kennelRun('DriveTestDog', driveDog(gesehen, []), cache, 'nutzer-a');
    run.setBaseDogLaufOptionen({ verbindungen: anbieter });
    await run.run();
    assert.equal(gesehen.kontext?.nutzerId, 'nutzer-a');
    assert.equal(gesehen.kontext?.anonym, false);
    assert.equal(gesehen.verbindung, null);
    assert.deepEqual(anbieter.anfragen, []);
    assert.equal(gesehen.kontext?.persoenlich, false);
    // ohne google-Anmeldung kein persoenlicher Dog: Schluessel ohne Namensraum
    assert.deepEqual(cache.keys, ['liste']);
});

test('Anonymer Lauf: keine Verbindung, Anbieter nie gefragt, Cache im Namensraum anonym:', async () => {
    const gesehen: Gesehen = {};
    const cache = new MerkCache();
    const anbieter = new FakeAnbieter(true);
    const run = kennelRun('DriveTestDog', driveDog(gesehen), cache, null);
    run.setBaseDogLaufOptionen({ verbindungen: anbieter });
    const season = await run.run();
    assert.equal(gesehen.kontext?.anonym, true);
    assert.equal(gesehen.verbindung, null);
    assert.deepEqual(anbieter.anfragen, []);
    assert.deepEqual(run.persoenlicheNutzungen, []);
    assert.deepEqual(cache.keys, ['anonym:liste']);
    assert.equal(season.exhausted.find((d) => d.name === 'DriveTestDog')?.collected, 'oeffentlich');
});

test('Verbundener Nutzer: Verbindung mit den Rechten der Klasse, Lauf persoenlich, Cache je Nutzer, kein Tile-Cache', async () => {
    const gesehen: Gesehen = {};
    const cache = new MerkCache();
    const anbieter = new FakeAnbieter(true);
    const run = kennelRun('DriveTestDog', driveDog(gesehen), cache, 'nutzer-a');
    const persoenlich: string[] = [];
    run.setBaseDogLaufOptionen({ verbindungen: anbieter, beiPersoenlich: (g) => persoenlich.push(g) });
    await run.run();
    assert.ok(gesehen.verbindung);
    assert.deepEqual(anbieter.anfragen, [{ art: 'google', rechte: ['drive.file'], dog: 'DriveTestDog' }]);
    assert.deepEqual(persoenlich, ['verbindung:google', 'cache:nutzer']);
    assert.deepEqual(run.persoenlicheNutzungen, ['verbindung:google', 'cache:nutzer']);
    assert.equal(gesehen.kontext?.persoenlich, true);
    assert.deepEqual(cache.keys, ['nutzer:nutzer-a:liste']);
    assert.equal(gesehen.tile, undefined);
    assert.throws(() => gesehen.cache!.getTileFeatureCache());
    // Die Verbindung traegt kein Token: nur art und fetch.
    assert.deepEqual(Object.keys(gesehen.verbindung!).sort(), ['art', 'fetch']);
    assert.equal(JSON.stringify(gesehen.kontext), '"[base-dog-lauf]"');
});

test('Zwei Nutzer, derselbe persoenliche Dog: getrennte Cache-Eintraege', async () => {
    const cache = new MerkCache();
    const a: Gesehen = {};
    const runA = kennelRun('DriveTestDog', driveDog(a), cache, 'nutzer-a');
    runA.setBaseDogLaufOptionen({ verbindungen: new FakeAnbieter(true) });
    await runA.run();
    const b: Gesehen = {};
    const runB = kennelRun('DriveTestDog', driveDog(b), cache, 'nutzer-b');
    runB.setBaseDogLaufOptionen({ verbindungen: new FakeAnbieter(false) });
    const season = await runB.run();
    assert.equal(season.exhausted.find((d) => d.name === 'DriveTestDog')?.collected, 'oeffentlich');
    assert.deepEqual(cache.keys, ['nutzer:nutzer-a:liste', 'nutzer:nutzer-b:liste']);
    // B hat keine Verbindung, aber sein Nutzer-Namensraum ist benutzt: der Lauf bleibt persoenlich.
    assert.deepEqual(runB.persoenlicheNutzungen, ['cache:nutzer']);
});

test('Ohne Freigabe (fremder Kennel): A sieht seinen eigenen Nutzer-Cache nicht, Namensraum anonym:', async () => {
    const cache = new MerkCache();
    const eigen: Gesehen = {};
    const runEigen = kennelRun('DriveTestDog', driveDog(eigen), cache, 'nutzer-a');
    runEigen.setBaseDogLaufOptionen({ verbindungen: new FakeAnbieter(true, true) });
    await runEigen.run();
    const fremd: Gesehen = {};
    const anbieter = new FakeAnbieter(true, false);
    const runFremd = kennelRun('DriveTestDog', driveDog(fremd), cache, 'nutzer-a');
    runFremd.setBaseDogLaufOptionen({ verbindungen: anbieter });
    const season = await runFremd.run();
    assert.equal(season.exhausted.find((d) => d.name === 'DriveTestDog')?.collected, 'oeffentlich');
    assert.deepEqual(cache.keys, ['nutzer:nutzer-a:liste', 'anonym:liste']);
});

test('Nur Kennel-Ordner-Freigabe (0.3.8): eigener Namensraum ordner:, getrennt von nutzer:, Lauf persoenlich', async () => {
    const cache = new MerkCache();
    const voll: Gesehen = {};
    const runVoll = kennelRun('DriveTestDog', driveDog(voll), cache, 'nutzer-a');
    runVoll.setBaseDogLaufOptionen({ verbindungen: new FakeAnbieter(true, true) });
    await runVoll.run();
    const ordner: Gesehen = {};
    const anbieter = Object.assign(new FakeAnbieter(true, false), { nurOrdner: () => true });
    const runOrdner = kennelRun('DriveTestDog', driveDog(ordner), cache, 'nutzer-a');
    runOrdner.setBaseDogLaufOptionen({ verbindungen: anbieter });
    await runOrdner.run();
    assert.deepEqual(cache.keys, ['nutzer:nutzer-a:liste', 'ordner:nutzer-a:liste']);
    assert.ok(runOrdner.persoenlicheNutzungen.includes('cache:nutzer'), 'ordner: macht den Lauf persoenlich');
    // Anonym bleibt anonym, auch wenn der Anbieter nurOrdner meldet.
    const anonym: Gesehen = {};
    const runAnonym = kennelRun('DriveTestDog', driveDog(anonym), cache, null);
    runAnonym.setBaseDogLaufOptionen({ verbindungen: anbieter });
    await runAnonym.run();
    assert.equal(cache.keys.at(-1), 'anonym:liste');
});

test('Anbieter ohne Verbindung: null, nur der Nutzer-Cache macht den Lauf persoenlich', async () => {
    const gesehen: Gesehen = {};
    const run = kennelRun('DriveTestDog', driveDog(gesehen), new MerkCache(), 'nutzer-a');
    run.setBaseDogLaufOptionen({ verbindungen: new FakeAnbieter(false) });
    await run.run();
    assert.equal(gesehen.verbindung, null);
    assert.deepEqual(run.persoenlicheNutzungen, ['cache:nutzer']);
});

test('Ohne Anbieter (Server gibt keinen): verbindung() null auch fuer angemeldete Nutzer', async () => {
    const gesehen: Gesehen = {};
    const run = kennelRun('DriveTestDog', driveDog(gesehen), new MerkCache(), 'nutzer-a');
    await run.run();
    assert.equal(gesehen.verbindung, null);
    assert.deepEqual(run.persoenlicheNutzungen, []);
});

test('anmeldungenOf: prueft die Form, verwirft Falsches, vereinigt Rechte', () => {
    class Gemischt {
        static readonly anmeldung = [
            { art: 'google', rechte: ['drive.file', 'Drive.File'], wozu: ' Dateien ' },
            { art: 'google', rechte: ['drive.readonly'], wozu: 'lesen' },
            { art: 'google', rechte: ['https://evil.example/scope'], wozu: 'falsch' },
            { art: 'google', rechte: [], wozu: 'leer' },
            { art: 'apiKey', alias: 'windy', domains: ['api.windy.com'], wozu: 'Webcams' },
            { art: 'apiKey', alias: 'Bad Alias', domains: ['api.windy.com'], wozu: 'falsch' },
            { art: 'apiKey', alias: 'x', domains: ['10.0.0.1'], wozu: 'IP' },
            { art: 'facebook', wozu: 'unbekannt' },
            null,
        ];
    }
    const liste = anmeldungenOf(Gemischt);
    assert.deepEqual(JSON.parse(JSON.stringify(liste)), [
        { art: 'google', rechte: ['drive.file'], wozu: 'Dateien' },
        { art: 'google', rechte: ['drive.readonly'], wozu: 'lesen' },
        { art: 'apiKey', alias: 'windy', domains: ['api.windy.com'], wozu: 'Webcams' },
    ]);
    assert.deepEqual(verlangteRechte(new Gemischt(), 'google'), ['drive.file', 'drive.readonly']);
    assert.deepEqual(anmeldungenOf(class OhneFeld {}), []);
    assert.ok(Object.isFrozen(liste));
});

/** Faengt console.warn waehrend `work` ab. */
function mitWarnungen<T>(work: () => T): { ergebnis: T; warnungen: string[] } {
    const warnungen: string[] = [];
    const original = console.warn;
    console.warn = (...args: unknown[]) => void warnungen.push(args.map(String).join(' '));
    try {
        return { ergebnis: work(), warnungen };
    } finally {
        console.warn = original;
    }
}

test('anmeldungenOf: volle Google-Scope-URL wird zur Kurzform, openid/email/profile bleiben, ohne Warnung', () => {
    class VolleForm {
        static readonly anmeldung = [
            {
                art: 'google',
                rechte: ['https://www.googleapis.com/auth/drive.file', ' HTTPS://www.googleapis.com/auth/Drive.Readonly '],
                wozu: 'voll',
            },
            { art: 'google', rechte: ['openid', 'email', 'profile', 'drive.file'], wozu: 'gemischt' },
        ];
    }
    const { ergebnis, warnungen } = mitWarnungen(() => anmeldungenOf(VolleForm));
    assert.deepEqual(JSON.parse(JSON.stringify(ergebnis)), [
        { art: 'google', rechte: ['drive.file', 'drive.readonly'], wozu: 'voll' },
        { art: 'google', rechte: ['openid', 'email', 'profile', 'drive.file'], wozu: 'gemischt' },
    ]);
    assert.deepEqual(verlangteRechte(VolleForm, 'google'), ['drive.file', 'drive.readonly', 'email', 'openid', 'profile']);
    assert.deepEqual(warnungen, []);
});

test('anmeldungenOf: Unbekanntes faellt nicht still weg — eine Warnung je Klasse mit Grund', () => {
    class Unbekannt {
        static readonly anmeldung = [
            { art: 'google', rechte: ['drive.file'], wozu: 'gut' },
            { art: 'google', rechte: ['drive.file', 'https://mail.google.com/'], wozu: 'fremde URL' },
            { art: 'google', rechte: ['https://www.googleapis.com/auth/'], wozu: 'leeres Recht' },
            { art: 'apiKey', alias: 'Bad Alias', domains: ['api.windy.com'], wozu: 'falsch' },
            { art: 'facebook', wozu: 'unbekannt' },
        ];
    }
    const erster = mitWarnungen(() => anmeldungenOf(Unbekannt));
    assert.deepEqual(JSON.parse(JSON.stringify(erster.ergebnis)), [{ art: 'google', rechte: ['drive.file'], wozu: 'gut' }]);
    assert.equal(erster.warnungen.length, 1);
    const [warnung] = erster.warnungen;
    assert.match(warnung, /^\[anmeldung\] Unbekannt: 4 Anforderung\(en\) verworfen/);
    assert.match(warnung, /https:\/\/mail\.google\.com\//);
    assert.match(warnung, /https:\/\/www\.googleapis\.com\/auth\/"/);
    assert.match(warnung, /Bad Alias/);
    assert.match(warnung, /facebook/);
    // Gelesen wird oft (je Lauf), gewarnt nur beim ersten Mal.
    assert.deepEqual(mitWarnungen(() => anmeldungenOf(new Unbekannt())).warnungen, []);
});

// --- 0.3.6: API-Schluessel im Lauf-Kontext ---

/** Ein Schluessel-Anbieter, der jede Anfrage notiert und fuer `hat` einen Schluessel liefert. */
class FakeSchluesselAnbieter implements ISchluesselAnbieter {
    readonly anfragen: SchluesselAnfrageAnAnbieter[] = [];
    constructor(private readonly hat: boolean) {}
    async schluessel(anfrage: SchluesselAnfrageAnAnbieter): Promise<ISchluessel | null> {
        this.anfragen.push(anfrage);
        if (!this.hat) return null;
        return {
            art: 'apiKey',
            alias: anfrage.alias,
            herkunft: 'eigener',
            fingerabdruck: 'ab12cd34',
            fetch: async () => new Response('{"ok":true}'),
        };
    }
}

interface SchluesselGesehen {
    kontext?: IBaseDogLaufKontext;
    schluessel?: ISchluessel | null;
    zweiter?: ISchluessel | null;
    fremd?: ISchluessel | null;
    cache?: ICacheHandler;
    tile?: ITileFeatureCache;
}

/** Ein Webcam-artiger Dog: verlangt den Alias `windy`, fragt zweimal und einmal nach einem fremden Alias, cacht. */
function windyDog(gesehen: SchluesselGesehen): DogClass {
    return class WindyTestDog extends Dog<string> {
        static readonly anmeldung: readonly Anmeldung[] = [
            { art: 'apiKey', alias: 'windy', domains: ['api.windy.com'], wozu: 'Webcams' },
            { art: 'apiKey', alias: 'windy', domains: ['*.windy.com'], wozu: 'Bilder' },
        ];
        private kontext?: IBaseDogLaufKontext;
        get name() {
            return 'WindyTestDog';
        }
        get required() {
            return [] as DogClass[];
        }
        get optional() {
            return [] as DogClass[];
        }
        setLaufKontext(kontext: IBaseDogLaufKontext) {
            this.kontext = kontext;
            gesehen.kontext = kontext;
        }
        setCacheHandler(handler: ICacheHandler) {
            gesehen.cache = handler;
        }
        setTileFeatureCache(tile: ITileFeatureCache) {
            gesehen.tile = tile;
        }
        protected yieldCollectorFactory = async () => {
            gesehen.schluessel = (await this.kontext!.schluessel?.('windy')) ?? null;
            gesehen.zweiter = (await this.kontext!.schluessel?.('windy')) ?? null;
            gesehen.fremd = (await this.kontext!.schluessel?.('ebird')) ?? null;
            return gesehen.cache!.getOrFetch('webcams:52.1:8.7', 1000, async () => (gesehen.schluessel ? 'mit' : 'ohne'));
        };
    };
}

test('Schluessel: Klasse verlangt den Alias — Anbieter mit Alias, Domains und Dog, einmal je Lauf, Lauf bleibt geteilt', async () => {
    const gesehen: SchluesselGesehen = {};
    const cache = new MerkCache();
    const schluessel = new FakeSchluesselAnbieter(true);
    const verbindungen = new FakeAnbieter(true);
    const persoenlich: string[] = [];
    const run = kennelRun('WindyTestDog', windyDog(gesehen), cache, 'nutzer-a');
    run.setBaseDogLaufOptionen({ verbindungen, schluessel, beiPersoenlich: (g) => persoenlich.push(g) });
    const season = await run.run();
    assert.equal(season.exhausted.find((d) => d.name === 'WindyTestDog')?.collected, 'mit');
    // 0.3.9: dazu die Klasse (Paketpruefung im Server) — hier ohne sie verglichen.
    assert.deepEqual(
        schluessel.anfragen.map((a) => ({ alias: a.alias, domains: a.domains, dog: a.dog })),
        [{ alias: 'windy', domains: ['*.windy.com', 'api.windy.com'], dog: 'WindyTestDog' }],
    );
    assert.equal(gesehen.schluessel, gesehen.zweiter, 'je Alias eine Anfrage, dasselbe Objekt');
    assert.equal(gesehen.fremd, null, 'ein nicht verlangter Alias gibt null, ohne den Anbieter zu fragen');
    // Ein Schluessel macht nichts persoenlich: Cache ohne Namensraum, Tile-Cache wie bisher, keine Verbindung gefragt.
    assert.deepEqual(persoenlich, []);
    assert.deepEqual(run.persoenlicheNutzungen, []);
    assert.equal(gesehen.kontext?.persoenlich, false);
    assert.deepEqual(cache.keys, ['webcams:52.1:8.7']);
    assert.equal(gesehen.tile, cache.tile);
    assert.deepEqual(verbindungen.anfragen, []);
    // Das Objekt traegt keinen Wert: nur art, alias, herkunft, fingerabdruck und fetch.
    assert.deepEqual(Object.keys(gesehen.schluessel!).sort(), ['alias', 'art', 'fetch', 'fingerabdruck', 'herkunft']);
});

test('Schluessel: anonymer Lauf fragt den Anbieter (Besucher-Schluessel des Besitzers entscheidet der Server)', async () => {
    const gesehen: SchluesselGesehen = {};
    const schluessel = new FakeSchluesselAnbieter(false);
    const run = kennelRun('WindyTestDog', windyDog(gesehen), new MerkCache(), null);
    run.setBaseDogLaufOptionen({ schluessel });
    const season = await run.run();
    assert.equal(gesehen.kontext?.anonym, true);
    assert.equal(gesehen.schluessel, null);
    assert.equal(schluessel.anfragen.length, 1);
    assert.equal(season.exhausted.find((d) => d.name === 'WindyTestDog')?.collected, 'ohne');
});

test('Schluessel: ohne Anbieter null; ein Dog ohne apiKey-Anmeldung fragt nie', async () => {
    const ohne: SchluesselGesehen = {};
    const runOhne = kennelRun('WindyTestDog', windyDog(ohne), new MerkCache(), 'nutzer-a');
    await runOhne.run();
    assert.equal(ohne.schluessel, null);

    const schluessel = new FakeSchluesselAnbieter(true);
    const drive: Gesehen = {};
    const runDrive = kennelRun('DriveTestDog', driveDog(drive), new MerkCache(), 'nutzer-a');
    runDrive.setBaseDogLaufOptionen({ schluessel });
    await runDrive.run();
    assert.equal(await drive.kontext!.schluessel!('windy'), null);
    assert.deepEqual(schluessel.anfragen, []);
});

test('Schluessel: verlangteDomains und schluesselPlatzhalter', () => {
    class Zwei {
        static readonly anmeldung = [
            { art: 'apiKey', alias: 'ors', domains: ['api.openrouteservice.org'], wozu: 'Routen' },
            { art: 'apiKey', alias: 'nasa', domains: ['API.nasa.gov'], wozu: 'APOD' },
        ];
    }
    assert.deepEqual(verlangteDomains(Zwei, 'ors'), ['api.openrouteservice.org']);
    assert.deepEqual(verlangteDomains(new Zwei(), 'nasa'), ['api.nasa.gov']);
    assert.deepEqual(verlangteDomains(Zwei, 'windy'), []);
    assert.equal(schluesselPlatzhalter('ebird'), '{{key:ebird}}');
});

test('Schluessel: der Kontext gibt den Lauf nicht heraus — kein Weg an der anmeldung vorbei', async () => {
    const schluessel = new FakeSchluesselAnbieter(true);
    const drive: Gesehen = {};
    const run = kennelRun('DriveTestDog', driveDog(drive), new MerkCache(), 'nutzer-a');
    run.setBaseDogLaufOptionen({ schluessel });
    await run.run();
    const kontext = drive.kontext as unknown as Record<string, unknown>;
    assert.deepEqual(Object.keys(kontext), []);
    for (const feld of ['lauf', 'dog', 'optionen', 'anfragen', 'schluesselAnfragen']) assert.equal(kontext[feld], undefined);
    assert.deepEqual(schluessel.anfragen, []);
});

// ------------------------------------------------------------------ 0.3.8: warum keine Verbindung (verbindungsLuecke)

/** Ein Drive-Dog, der nach der Luecke fragt, wenn er keine Verbindung bekommt. */
function lueckenDog(gesehen: Gesehen & { luecke?: unknown; ablageLuecke?: unknown }): DogClass {
    return class LueckenDog extends Dog<string> {
        static readonly anmeldung = [{ art: 'google', rechte: ['drive.file'], wozu: 'Dateien' }] as const;
        private kontext?: IBaseDogLaufKontext;
        get name() {
            return 'LueckenDog';
        }
        get required() {
            return [] as DogClass[];
        }
        get optional() {
            return [] as DogClass[];
        }
        setLaufKontext(kontext: IBaseDogLaufKontext) {
            this.kontext = kontext;
            gesehen.kontext = kontext;
        }
        protected yieldCollectorFactory = async () => {
            gesehen.verbindung = await this.kontext!.verbindung('google');
            if (!gesehen.verbindung) gesehen.luecke = await this.kontext!.verbindungsLuecke?.('google');
            gesehen.ablageLuecke = await this.kontext!.ablageLuecke?.();
            return 'x';
        };
    };
}

class LueckenAnbieter extends FakeAnbieter {
    readonly lueckenAnfragen: VerbindungsAnfrageAnAnbieter[] = [];
    constructor(private readonly antwort: unknown) {
        super(false, false);
    }
    async luecke(anfrage: VerbindungsAnfrageAnAnbieter): Promise<VerbindungsLuecke | null> {
        this.lueckenAnfragen.push(anfrage);
        return this.antwort as VerbindungsLuecke | null;
    }
}

test('verbindungsLuecke: der Grund des Servers kommt beim Dog an, mit Bestaetigen-Pfad; der Lauf wird persoenlich', async () => {
    const gesehen: Gesehen & { luecke?: unknown } = {};
    const anbieter = new LueckenAnbieter({ grund: 'nicht_bestaetigt', bestaetigenPfad: '/kennels/abc/edit' });
    const run = kennelRun('LueckenDog', lueckenDog(gesehen), new MerkCache(), 'nutzer-a');
    run.setBaseDogLaufOptionen({ verbindungen: anbieter });
    await run.run();
    assert.equal(gesehen.verbindung, null);
    assert.deepEqual(gesehen.luecke, { grund: 'nicht_bestaetigt', bestaetigenPfad: '/kennels/abc/edit' });
    assert.deepEqual(anbieter.lueckenAnfragen, [{ art: 'google', rechte: ['drive.file'], dog: 'LueckenDog' }]);
    assert.deepEqual(run.persoenlicheNutzungen, ['luecke:google']);
});

test('verbindungsLuecke: anonym ohne Anbieter-Frage; unbekannter Grund und fremder Pfad fallen weg', async () => {
    const anonym: Gesehen & { luecke?: unknown } = {};
    const a = new LueckenAnbieter({ grund: 'nicht_verbunden' });
    const runA = kennelRun('LueckenDog', lueckenDog(anonym), new MerkCache(), null);
    runA.setBaseDogLaufOptionen({ verbindungen: a });
    await runA.run();
    assert.deepEqual(anonym.luecke, { grund: 'anonym' });
    assert.equal(a.lueckenAnfragen.length, 0);
    assert.deepEqual(runA.persoenlicheNutzungen, []);

    const unbekannt: Gesehen & { luecke?: unknown } = {};
    const runU = kennelRun('LueckenDog', lueckenDog(unbekannt), new MerkCache(), 'nutzer-a');
    runU.setBaseDogLaufOptionen({ verbindungen: new LueckenAnbieter({ grund: 'besitzer_ist_verbunden' }) });
    await runU.run();
    assert.equal(unbekannt.luecke, null);

    const pfad: Gesehen & { luecke?: unknown } = {};
    const runP = kennelRun('LueckenDog', lueckenDog(pfad), new MerkCache(), 'nutzer-a');
    runP.setBaseDogLaufOptionen({
        verbindungen: new LueckenAnbieter({ grund: 'fremde_dogs', bestaetigenPfad: '/kennels/abc/edit' }),
    });
    await runP.run();
    // Ein Pfad nur bei nicht_bestaetigt; bei anderen Gruenden faellt er weg.
    assert.deepEqual(pfad.luecke, { grund: 'fremde_dogs' });

    const boese: Gesehen & { luecke?: unknown } = {};
    const runB = kennelRun('LueckenDog', lueckenDog(boese), new MerkCache(), 'nutzer-a');
    runB.setBaseDogLaufOptionen({
        verbindungen: new LueckenAnbieter({ grund: 'nicht_bestaetigt', bestaetigenPfad: '//evil.example/x' }),
    });
    await runB.run();
    assert.deepEqual(boese.luecke, { grund: 'nicht_bestaetigt' });
});

test('verbindungsLuecke: alter Anbieter ohne luecke() → null; ohne Anbieter → nicht_verfuegbar', async () => {
    const alt: Gesehen & { luecke?: unknown } = {};
    const runAlt = kennelRun('LueckenDog', lueckenDog(alt), new MerkCache(), 'nutzer-a');
    runAlt.setBaseDogLaufOptionen({ verbindungen: new FakeAnbieter(false) });
    await runAlt.run();
    assert.equal(alt.luecke, null);

    const ohne: Gesehen & { luecke?: unknown; ablageLuecke?: unknown } = {};
    const runOhne = kennelRun('LueckenDog', lueckenDog(ohne), new MerkCache(), 'nutzer-a');
    await runOhne.run();
    assert.deepEqual(ohne.luecke, { grund: 'nicht_verfuegbar' });
    assert.deepEqual(ohne.ablageLuecke, { grund: 'nicht_verfuegbar' });
});

test('ablageLuecke: der Grund des Ablage-Anbieters kommt an; ein alter Ablage-Anbieter ohne luecke() → null', async () => {
    const gesehen: Gesehen & { ablageLuecke?: unknown } = {};
    const run = kennelRun('LueckenDog', lueckenDog(gesehen), new MerkCache(), 'nutzer-a');
    run.setBaseDogLaufOptionen({
        ablage: { ablage: async () => null, luecke: async () => ({ grund: 'schreiben_aus' }) },
    });
    await run.run();
    assert.deepEqual(gesehen.ablageLuecke, { grund: 'schreiben_aus' });

    const alt: Gesehen & { ablageLuecke?: unknown } = {};
    const runAlt = kennelRun('LueckenDog', lueckenDog(alt), new MerkCache(), 'nutzer-a');
    runAlt.setBaseDogLaufOptionen({ ablage: { ablage: async () => null } });
    await runAlt.run();
    assert.equal(alt.ablageLuecke, null);
});

test('pruefeVerbindungsLuecke: nur bekannte Gruende, eingefroren', () => {
    assert.equal(pruefeVerbindungsLuecke(null), null);
    assert.equal(pruefeVerbindungsLuecke({ grund: 7 }), null);
    const l = pruefeVerbindungsLuecke({ grund: 'verbindung_ungueltig', extra: 'x' });
    assert.deepEqual(l, { grund: 'verbindung_ungueltig' });
    assert.ok(Object.isFrozen(l));
    for (const g of VERBINDUNGS_LUECKE_GRUENDE) assert.equal(pruefeVerbindungsLuecke({ grund: g })?.grund, g);
});

// ------------------------------------------------------------------ Teil 5 (0.3.8): Kennel-Ordner-Verbindung

test('kennelVerbindung: nur fuer Angemeldete und Klassen mit Google-Anmeldung, einmal je Lauf, macht persoenlich', async () => {
    const anfragen: VerbindungsAnfrageAnAnbieter[] = [];
    const anbieter: IVerbindungsAnbieter = {
        verbindung: async () => null,
        freigegeben: () => false,
        kennelVerbindung: async (a) => {
            anfragen.push(a);
            return { art: 'google', fetch: async () => new Response('ordner') };
        },
    };
    let erhalten: IVerbindung | null = null;
    let zweite: IVerbindung | null = null;
    class OrdnerDog extends Dog<string> {
        static readonly anmeldung = [{ art: 'google', rechte: ['drive.file'], wozu: 'Kennel-Ordner' }] as const;
        private kontext?: IBaseDogLaufKontext;
        get name() {
            return 'OrdnerDog';
        }
        get required() {
            return [] as DogClass[];
        }
        get optional() {
            return [] as DogClass[];
        }
        setLaufKontext(k: IBaseDogLaufKontext) {
            this.kontext = k;
        }
        protected yieldCollectorFactory = async () => {
            erhalten = (await this.kontext!.kennelVerbindung?.('google')) ?? null;
            zweite = (await this.kontext!.kennelVerbindung?.('google')) ?? null;
            return 'x';
        };
    }
    const run = kennelRun('OrdnerDog', OrdnerDog, new MerkCache(), 'editor-e');
    run.setBaseDogLaufOptionen({ verbindungen: anbieter });
    await run.run();
    assert.ok(erhalten);
    assert.equal(erhalten, zweite);
    assert.deepEqual(anfragen, [{ art: 'google', rechte: ['drive.file'], dog: 'OrdnerDog' }]);
    assert.deepEqual(run.persoenlicheNutzungen, ['kennelverbindung:google']);

    erhalten = null;
    const anonym = kennelRun('OrdnerDog', OrdnerDog, new MerkCache(), null);
    anonym.setBaseDogLaufOptionen({ verbindungen: anbieter });
    await anonym.run();
    assert.equal(erhalten, null);
    assert.equal(anfragen.length, 1);
});
