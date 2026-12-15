/**
 * Ausgabetyp Datei (0.3.7): Base-Dogs und Sandbox-Dogs liefern `{ art: 'datei', … }`, der Core macht daraus ein
 * gepruefter DateiErgebnis mit fester Grenze je Herkunft; alles andere bleibt unveraendert. Dazu der Lauf-Kontext
 * (`rohParameter`, `freigabe`, `ablage`) und die Ausgabe-Deklaration.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    DATEI_MAX_BYTES,
    SANDBOX_DATEI_MAX_BYTES,
    Dog,
    DateiAusgabeFehler,
    DateiErgebnis,
    ausgabeVon,
    bereinigeDateiname,
    dateinameAusDisposition,
    istDateiAusgabe,
    istDateiAusgabeFehler,
    type IBaseDogLaufKontext,
    type IHuntingDog,
    type IHuntingSeason,
    type IKennelAblage,
} from '@martinschmieschek/slopdogs-core';
import {
    KennelRun,
    SerializedDog,
    type AblageAnfrageAnAnbieter,
    type FreigabeAnfrageAnAnbieter,
} from '@martinschmieschek/slopdogs-core/runtime';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DogClass = new (...args: any[]) => IHuntingDog<unknown>;

function baseDog(name: string, ergebnis: () => unknown, required: DogClass[] = []): DogClass {
    const C = class extends Dog<unknown> {
        get name() {
            return name;
        }
        get required() {
            return required;
        }
        get optional() {
            return [] as DogClass[];
        }
        protected yieldCollectorFactory = async () => ergebnis();
    };
    return C;
}

async function laufe(dogs: Array<[string, DogClass]>, lead: string[]) {
    const run = new KennelRun({ id: 'datei-test', dogIds: lead.map((n) => `base:${n}`) }, new Map(dogs));
    return run.run();
}

async function sandbox(code: string): Promise<{ dog: IHuntingDog<unknown>; season: IHuntingSeason }> {
    const dog = new SerializedDog<unknown>({ theRun: code }, `datei-sandbox-${Math.random().toString(36).slice(2)}`);
    const kennel: IHuntingDog<unknown>[] = [dog];
    dog.setKennelRef(kennel);
    const season = await new KennelRun({ id: 'datei-sandbox', dogIds: [] }, new Map()).runSeason(kennel);
    return { dog, season };
}

test('DateiErgebnis: Bytes, Text, ArrayBuffer; JSON nur die Sicht', () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const a = DateiErgebnis.aus({ art: 'datei', name: 'a.bin', mimeType: 'application/octet-stream', inhalt: bytes }, 'base');
    assert.equal(a.groesse, 3);
    assert.deepEqual([...a.bytes!], [1, 2, 3]);
    assert.equal(a.strom, null);
    assert.equal(a.quelle, null);
    assert.deepEqual(JSON.parse(JSON.stringify({ x: a })), {
        x: { art: 'datei', name: 'a.bin', mimeType: 'application/octet-stream', groesse: 3 },
    });
    const t = DateiErgebnis.aus({ art: 'datei', name: 't.csv', mimeType: 'text/csv; charset=utf-8', inhalt: 'ä,b' }, 'sandbox');
    assert.equal(t.mimeType, 'text/csv');
    assert.equal(t.groesse, 4);
    const ab = DateiErgebnis.aus({ art: 'datei', name: 'x', mimeType: 'image/png', inhalt: new Uint8Array([9]).buffer }, 'base');
    assert.equal(ab.groesse, 1);
    assert.ok(Object.isFrozen(a));
});

test('DateiErgebnis: Name und Typ bereinigt, ETag nur in gueltiger Form', () => {
    const d = DateiErgebnis.aus({ art: 'datei', name: '  ..\u0000\n ', mimeType: '<script>', etag: 'kein-etag', inhalt: 'x' }, 'base');
    assert.equal(d.name, 'datei');
    assert.equal(d.mimeType, 'application/octet-stream');
    assert.equal(d.etag, null);
    const e = DateiErgebnis.aus({ art: 'datei', name: 'a', mimeType: 'IMAGE/PNG', etag: '"abc"', inhalt: 'x' }, 'base');
    assert.equal(e.mimeType, 'image/png');
    assert.equal(e.etag, '"abc"');
});

test('DateiErgebnis: Grenzen je Herkunft; Strom und Quelle nur fuer Base-Dogs', () => {
    const gross = new Uint8Array(SANDBOX_DATEI_MAX_BYTES + 1);
    assert.throws(
        () => DateiErgebnis.aus({ art: 'datei', name: 'g', mimeType: 'image/png', inhalt: gross }, 'sandbox'),
        (e: unknown) => istDateiAusgabeFehler(e) && (e as DateiAusgabeFehler).status === 413,
    );
    assert.equal(DateiErgebnis.aus({ art: 'datei', name: 'g', mimeType: 'image/png', inhalt: gross }, 'base').groesse, gross.length);
    const strom = new ReadableStream<Uint8Array>({ start: (c) => c.close() });
    assert.throws(
        () => DateiErgebnis.aus({ art: 'datei', name: 's', mimeType: 'image/png', inhalt: strom }, 'sandbox'),
        (e: unknown) => istDateiAusgabeFehler(e) && (e as DateiAusgabeFehler).code === 'nur_bytes',
    );
    const s = DateiErgebnis.aus({ art: 'datei', name: 's', mimeType: 'image/png', inhalt: strom, groesse: 5 }, 'base');
    assert.equal(s.strom, strom);
    assert.equal(s.groesse, 5);
    assert.throws(() =>
        DateiErgebnis.aus({ art: 'datei', name: 's', mimeType: 'image/png', inhalt: strom, groesse: DATEI_MAX_BYTES + 1 }, 'base'),
    );
    const quelle = { lade: async () => new Response('x') };
    assert.equal(DateiErgebnis.aus({ art: 'datei', name: 'q', mimeType: 'image/png', inhalt: quelle }, 'base').quelle, quelle);
});

test('istDateiAusgabe: nur die volle Form; alte Ergebnisse (Base64, andere art) bleiben aussen vor', () => {
    assert.equal(istDateiAusgabe({ art: 'datei', name: 'a', mimeType: 'image/png', inhalt: 'eA==' }), true);
    assert.equal(istDateiAusgabe({ name: 'a', mimeType: 'image/png', inhalt: 'eA==' }), false);
    assert.equal(istDateiAusgabe({ art: 'bild', name: 'a', mimeType: 'image/png', inhalt: 'x' }), false);
    assert.equal(istDateiAusgabe({ art: 'datei', name: 'a', mimeType: 'image/png', inhalt: { 0: 1 } }), false);
    assert.equal(istDateiAusgabe({ art: 'datei', name: 'a', inhalt: 'x' }), false);
    assert.equal(istDateiAusgabe('datei'), false);
    assert.equal(istDateiAusgabeFehler(new DateiAusgabeFehler('nicht_gefunden', 'x', 404)), true);
    assert.equal(istDateiAusgabeFehler({ name: 'DateiAusgabeFehler', code: 'x', status: 200 }), false);
    assert.equal(istDateiAusgabeFehler(new Error('x')), false);
});

test('Base-Dog: Datei-Ausgabe wird DateiErgebnis; Kind-Dog liest sie ohne Proxy-Bruch', async () => {
    let gelesen: unknown = null;
    const Quelle = baseDog('DateiQuelleDog', () => ({
        art: 'datei',
        name: 'k.png',
        mimeType: 'image/png',
        inhalt: new Uint8Array([7, 8]),
    }));
    // Das Kind liest das Ergebnis der Quelle ueber die Season (mit Tracking-Proxy).
    class LeserDog extends Dog<unknown> {
        get name() {
            return 'LeserDog';
        }
        get required() {
            return [Quelle];
        }
        get optional() {
            return [] as DogClass[];
        }
        protected yieldCollectorFactory = async (season: IHuntingSeason) => {
            const q = season.exhausted.find((d) => d.name === 'DateiQuelleDog')!.collected as DateiErgebnis;
            gelesen = { istDatei: q instanceof DateiErgebnis, bytes: [...(q.bytes ?? [])] };
            return gelesen;
        };
    }
    const season = await laufe(
        [
            ['DateiQuelleDog', Quelle],
            ['LeserDog', LeserDog as DogClass],
        ],
        ['DateiQuelleDog', 'LeserDog'],
    );
    const q = season.exhausted.find((d) => d.name === 'DateiQuelleDog')!.collected;
    assert.ok(q instanceof DateiErgebnis);
    assert.equal((q as DateiErgebnis).herkunft, 'base');
    assert.deepEqual(season.exhausted.find((d) => d.name === 'LeserDog')!.collected, { istDatei: true, bytes: [7, 8] });
});

test('Base-Dog: Bytes als Parent-Ergebnis werden nicht in einen Proxy gewickelt', async () => {
    const Roh = baseDog('RohDog', () => ({ daten: new Uint8Array([1, 2]) }));
    class LeserRoh extends Dog<unknown> {
        get name() {
            return 'LeserRoh';
        }
        get required() {
            return [Roh];
        }
        get optional() {
            return [] as DogClass[];
        }
        protected yieldCollectorFactory = async (season: IHuntingSeason) => {
            const r = season.exhausted.find((d) => d.name === 'RohDog')!.collected as { daten: Uint8Array };
            return { summe: r.daten.reduce((a, b) => a + b, 0), laenge: r.daten.subarray(1).length };
        };
    }
    const season = await laufe(
        [
            ['RohDog', Roh],
            ['LeserRoh', LeserRoh as DogClass],
        ],
        ['RohDog', 'LeserRoh'],
    );
    assert.deepEqual(season.exhausted.find((d) => d.name === 'LeserRoh')!.collected, { summe: 3, laenge: 1 });
});

test('Regression: normale Ergebnisse bleiben unveraendert (Objekt, Text, art ohne Inhalt)', async () => {
    const objekt = { art: 'datei', name: 'nur-text' };
    const A = baseDog('NormalDog', () => objekt);
    const B = baseDog('TextDog', () => '<p>hallo</p>');
    const season = await laufe(
        [
            ['NormalDog', A],
            ['TextDog', B],
        ],
        ['NormalDog', 'TextDog'],
    );
    assert.deepEqual(season.exhausted.find((d) => d.name === 'NormalDog')!.collected, objekt);
    assert.equal(season.exhausted.find((d) => d.name === 'TextDog')!.collected, '<p>hallo</p>');
});

test('Base-Dog: DateiAusgabeFehler wird __dateiFehler mit Status', async () => {
    const F = baseDog('FehlerDog', () => {
        throw new DateiAusgabeFehler('nicht_gefunden', 'Unknown file.', 404);
    });
    const season = await laufe([['FehlerDog', F]], ['FehlerDog']);
    const dog = season.exhausted.find((d) => d.name === 'FehlerDog') as unknown as { __error: string; __dateiFehler: unknown };
    assert.equal(dog.__error, 'Unknown file.');
    assert.deepEqual(dog.__dateiFehler, { code: 'nicht_gefunden', status: 404 });
});

test('Sandbox-Dog: Uint8Array, ArrayBuffer und Text werden ein DateiErgebnis (herkunft sandbox)', async () => {
    const a = await sandbox(`return { art: 'datei', name: 'a.png', mimeType: 'image/png', inhalt: new Uint8Array([1, 2, 3]) };`);
    const da = a.dog.collected as DateiErgebnis;
    assert.ok(da instanceof DateiErgebnis, String((a.dog as unknown as { __error?: string }).__error));
    assert.equal(da.herkunft, 'sandbox');
    assert.deepEqual([...da.bytes!], [1, 2, 3]);
    const b = await sandbox(
        `const u = new Uint8Array([5, 6, 7, 8]); return { art: 'datei', name: 'b', mimeType: 'model/stl', inhalt: u.subarray(1, 3) };`,
    );
    assert.deepEqual([...(b.dog.collected as DateiErgebnis).bytes!], [6, 7]);
    const c = await sandbox(`return { art: 'datei', name: 'c.csv', mimeType: 'text/csv', inhalt: 'a;b' };`);
    assert.equal(new TextDecoder().decode((c.dog.collected as DateiErgebnis).bytes!), 'a;b');
    const d = await sandbox(`return { art: 'datei', name: 'd', mimeType: 'image/png', inhalt: new Uint8Array([4]).buffer };`);
    assert.deepEqual([...(d.dog.collected as DateiErgebnis).bytes!], [4]);
});

test('Sandbox-Dog: ueber der Grenze 413, ohne Bytes oder Text ein normales Ergebnis', async () => {
    const gross = await sandbox(
        `return { art: 'datei', name: 'g', mimeType: 'image/png', inhalt: new Uint8Array(${SANDBOX_DATEI_MAX_BYTES + 1}) };`,
    );
    const dog = gross.dog as unknown as { __error?: string; __dateiFehler?: { status: number } };
    assert.match(String(dog.__error), /larger than/);
    assert.equal(dog.__dateiFehler?.status, 413);
    const normal = await sandbox(`return { art: 'datei', name: 'n', mimeType: 'image/png', inhalt: { kein: 'byte' } };`);
    assert.deepEqual(normal.dog.collected, { art: 'datei', name: 'n', mimeType: 'image/png', inhalt: { kein: 'byte' } });
    const alt = await sandbox(`return { bild: 'iVBORw0KGgo=', mimeType: 'image/png' };`);
    assert.deepEqual(alt.dog.collected, { bild: 'iVBORw0KGgo=', mimeType: 'image/png' });
});

test('Sandbox-Dog: ein falscher ArrayBuffer (nur toStringTag) wird nicht kopiert, keine Allokation', async () => {
    const gefaelscht = await sandbox(
        `return { art: 'datei', name: 'f', mimeType: 'image/png', inhalt: { [Symbol.toStringTag]: 'ArrayBuffer', length: ${64 * 1024 * 1024}, byteLength: 1 } };`,
    );
    const dog = gefaelscht.dog as unknown as { __error?: string; collected?: unknown };
    assert.equal(dog.__error, undefined);
    assert.ok(!(dog.collected instanceof DateiErgebnis), 'Faelschung wurde eine Datei');
    const ok = await sandbox(
        `return { art: 'datei', name: 'g', mimeType: 'text/plain', inhalt: 'x'.repeat(${SANDBOX_DATEI_MAX_BYTES + 1}) };`,
    );
    assert.equal((ok.dog as unknown as { __dateiFehler?: { status: number } }).__dateiFehler?.status, 413);
});

test('ausgabeVon: geprueft und eingefroren; ohne oder falsche Form null', () => {
    class MitAusgabe {
        static ausgabe = {
            art: 'datei',
            typen: ['image/*', 'application/pdf', 'kaputt'],
            bereiche: true,
            eingaben: [
                { name: 'datei', beschreibung: 'ID', muster: '^[A-Za-z0-9_-]{22}$' },
                { name: 'Boese Name', beschreibung: 'x' },
            ],
        };
    }
    const a = ausgabeVon(MitAusgabe)!;
    assert.deepEqual(a.typen, ['image/*', 'application/pdf']);
    assert.equal(a.bereiche, true);
    assert.deepEqual(
        a.eingaben.map((e) => e.name),
        ['datei'],
    );
    assert.ok(Object.isFrozen(a));
    assert.deepEqual(ausgabeVon(new MitAusgabe()), a);
    assert.equal(ausgabeVon(class {}), null);
    assert.equal(ausgabeVon({ constructor: { ausgabe: { art: 'text' } } }), null);
});

test('Lauf-Kontext: rohParameter, freigabe mit Klasse, ablage nur mit Google-Anmeldung und persoenlich', async () => {
    const gesehen: { k?: IBaseDogLaufKontext } = {};
    const freigabeAnfragen: FreigabeAnfrageAnAnbieter[] = [];
    const driveAnfragen: Array<{ driveFileId: string; dog: string; klasse: unknown }> = [];
    const ablageAnfragen: AblageAnfrageAnAnbieter[] = [];
    const ablage: IKennelAblage = { stufe: 'nur_ich', lege: async () => ({ name: 'x', groesse: 1, ueberschrieben: false }) };
    class AblageDog extends Dog<unknown> {
        static readonly anmeldung = [{ art: 'google', rechte: ['drive.file'], wozu: 'Ablage' }];
        get name() {
            return 'AblageDog';
        }
        get required() {
            return [] as DogClass[];
        }
        get optional() {
            return [] as DogClass[];
        }
        setLaufKontext(k: IBaseDogLaufKontext) {
            gesehen.k = k;
        }
        protected yieldCollectorFactory = async () => ({
            roh: gesehen.k!.rohParameter!('datei'),
            fehlt: gesehen.k!.rohParameter!('nichts'),
            frei: await gesehen.k!.freigabe!('AbCdEfGhIjKlMnOpQrStUv'),
            gemeldet: await gesehen.k!.driveDateiMelden!('drive-id-1'),
            zuLang: await gesehen.k!.driveDateiMelden!('x'.repeat(201)),
            ablage: (await gesehen.k!.ablage!()) === ablage,
            zweimal: (await gesehen.k!.ablage!()) === ablage,
        });
    }
    class OhneAnmeldung extends Dog<unknown> {
        get name() {
            return 'OhneAnmeldung';
        }
        get required() {
            return [] as DogClass[];
        }
        get optional() {
            return [] as DogClass[];
        }
        private k?: IBaseDogLaufKontext;
        setLaufKontext(k: IBaseDogLaufKontext) {
            this.k = k;
        }
        protected yieldCollectorFactory = async () => ({ ablage: await this.k!.ablage!() });
    }
    const run = new KennelRun(
        { id: 'datei-kontext', dogIds: ['base:AblageDog', 'base:OhneAnmeldung'] },
        new Map<string, DogClass>([
            ['AblageDog', AblageDog as DogClass],
            ['OhneAnmeldung', OhneAnmeldung as DogClass],
        ]),
    );
    run.setCapabilityContext({ userId: null, isSuperUser: false });
    const persoenlich: string[] = [];
    run.setBaseDogLaufOptionen({
        rohQuery: { datei: 'AbCdEfGhIjKlMnOpQrStUv' },
        freigaben: {
            freigabe: async (a) => {
                freigabeAnfragen.push(a);
                return null;
            },
            driveDatei: async (a) => {
                driveAnfragen.push(a);
            },
        },
        ablage: {
            ablage: async (a) => {
                ablageAnfragen.push(a);
                return ablage;
            },
        },
        beiPersoenlich: (g) => persoenlich.push(g),
    });
    const season = await run.run();
    assert.deepEqual(season.exhausted.find((d) => d.name === 'AblageDog')!.collected, {
        roh: 'AbCdEfGhIjKlMnOpQrStUv',
        fehlt: null,
        frei: null,
        gemeldet: undefined,
        zuLang: undefined,
        ablage: true,
        zweimal: true,
    });
    // 0.3.8: die gemeldete Drive-ID mit Klasse (fuer die Paketpruefung des Servers); zu lange IDs gar nicht.
    assert.deepEqual(
        driveAnfragen.map((a) => [a.driveFileId, a.dog, a.klasse === AblageDog]),
        [['drive-id-1', 'AblageDog', true]],
    );
    assert.deepEqual(season.exhausted.find((d) => d.name === 'OhneAnmeldung')!.collected, { ablage: null });
    assert.equal(freigabeAnfragen.length, 1);
    assert.equal(freigabeAnfragen[0].klasse, AblageDog);
    assert.equal(ablageAnfragen.length, 1, 'nur eine Ablage-Anfrage, nur fuer die Klasse mit Anmeldung');
    assert.deepEqual(ablageAnfragen[0].rechte, ['drive.file']);
    assert.deepEqual(persoenlich, ['ablage:google']);
});

test('Dateiname: wohlgeformt, ohne Cf/Bidi, an Codepoint-Grenzen gekuerzt', () => {
    const emoji = '\u{1F600}';
    const genau = bereinigeDateiname('a'.repeat(254) + emoji + 'b');
    assert.equal(Array.from(genau).length, 255);
    assert.ok(genau.endsWith(emoji), 'Emoji an Position 255 bleibt ganz');
    const drueber = bereinigeDateiname('a'.repeat(255) + emoji);
    assert.equal(drueber, 'a'.repeat(255), 'kein halbes Emoji');
    assert.ok(!/[\uD800-\uDFFF]/.test(drueber));
    assert.equal(bereinigeDateiname('rechnung\u202Efdp.exe'), 'rechnungfdp.exe');
    assert.equal(bereinigeDateiname('a\u200Bb\u2066c'), 'abc');
    assert.equal(bereinigeDateiname('x\uD800y'), 'x\uFFFDy');
    assert.equal(bereinigeDateiname('\u202E'), 'datei');
    const d = DateiErgebnis.aus({ art: 'datei', name: 'bild\u202Egnp.html', mimeType: 'image/png', inhalt: 'x' }, 'base');
    assert.equal(d.name, 'bildgnp.html');
});

test('dateinameAusDisposition: filename* vor filename, bereinigt', () => {
    assert.equal(dateinameAusDisposition(`attachment; filename="a.txt"; filename*=UTF-8''%E2%80%AEb%C3%A4.png`), 'bä.png');
    assert.equal(dateinameAusDisposition('attachment; filename="x\\"y.pdf"'), 'x"y.pdf');
    assert.equal(dateinameAusDisposition('attachment; filename=plain.csv'), 'plain.csv');
    assert.equal(dateinameAusDisposition('attachment'), null);
    assert.equal(dateinameAusDisposition(null), null);
});

test('kopfAusQuelle nur mit Quelle', () => {
    const quelle = { lade: async () => new Response('x') };
    assert.equal(
        DateiErgebnis.aus({ art: 'datei', name: 'q', mimeType: 'application/octet-stream', kopfAusQuelle: true, inhalt: quelle }, 'base')
            .kopfAusQuelle,
        true,
    );
    assert.equal(
        DateiErgebnis.aus({ art: 'datei', name: 'b', mimeType: 'image/png', kopfAusQuelle: true, inhalt: 'x' }, 'base').kopfAusQuelle,
        false,
    );
});
