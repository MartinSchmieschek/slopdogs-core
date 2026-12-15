/**
 * ~~~ A HOUND THAT BRINGS BACK A FILE, NOT A WORD ~~~
 *
 * Ausgabetyp „Datei“ (0.3.7, Teil 7): ein Dog liefert statt Text (JSON, HTML, Markdown) eine Datei. Opt-in: nur ein
 * Ergebnis der Form `{ art: 'datei', name, mimeType, inhalt }` wird eine Datei; jedes andere Ergebnis bleibt, wie es war.
 *
 *     protected yieldCollectorFactory = async () => ({
 *         art: 'datei', name: 'karte.png', mimeType: 'image/png', inhalt: bytes,
 *     });
 *
 * Inhalt je Herkunft:
 *   - Base-Dogs (Code aus einem Paket der Config): Bytes (`Uint8Array`/`ArrayBuffer`), Text (UTF-8), ein Strom
 *     (`ReadableStream`, einmal lesbar, ohne Bereiche) oder eine Quelle (`DateiQuelle`: laedt bei Bedarf, auch einen
 *     Bereich — Range/206). Hoechstens `DATEI_MAX_BYTES`.
 *   - Sandbox-Dogs (SerializedDog): nur Bytes oder Text, hoechstens `SANDBOX_DATEI_MAX_BYTES` — die Daten werden aus dem
 *     Isolat kopiert. Strom und Quelle gibt es dort nicht (kein Weg aus dem Isolat ausser den vorhandenen).
 *
 * Der Typ ist ein Vorschlag des Dogs: wie er ausgeliefert wird (inline oder Download, Sandbox, nosniff), entscheidet der
 * Server gegen seine Positivliste — nie blind. Im JSON (Waves, Snapshots, MCP) steht nur die Sicht
 * `{ art: 'datei', name, mimeType, groesse }`, nie der Inhalt.
 *
 * Diese Datei gehoert zum Vertrag (Haupteinstieg): nur Typen, reine Funktionen und Web-Globals, keine Node-Builtins.
 */

/** Obergrenze jeder Datei-Ausgabe (10-0, 14.12.: 25 MB fuer Upload und Auslieferung). */
export const DATEI_MAX_BYTES = 25 * 1024 * 1024;

/**
 * Obergrenze fuer Dateien aus Sandbox-Dogs. Die Bytes liegen im Lauf bis zu dreimal im Speicher (Isolat, Kopie im
 * Worker, Server) — 8 MiB halten das je Lauf unter 24 MB, auch wenn mehrere Laeufe gleichzeitig Dateien bauen.
 */
export const SANDBOX_DATEI_MAX_BYTES = 8 * 1024 * 1024;

/**
 * Eine Quelle, die erst beim Ausliefern laedt (nur Base-Dogs). `range` ist ein einzelner Bereich wie vom Client
 * (`bytes=0-1023`) oder null fuer die ganze Datei. Die Antwort ist eine normale Response: 200 (ganz) oder 206 mit
 * `Content-Range`; `Content-Length` und `ETag` werden uebernommen, wenn sie da sind. Ignoriert die Quelle den Bereich
 * (200), geht die ganze Datei hinaus.
 */
export interface DateiQuelle {
    lade(range: string | null, signal: AbortSignal): Promise<Response>;
    /** Optional: gibt gehaltene Antworten frei, wenn der Server die Quelle nicht (mehr) liest. */
    verwerfe?(): void;
}

/** Was ein Dog als Inhalt liefern darf (Base-Dogs alles, Sandbox-Dogs nur Bytes und Text). */
export type DateiInhalt = Uint8Array | ArrayBuffer | string | ReadableStream<Uint8Array> | DateiQuelle;

/** Das Ergebnis eines Dogs, das eine Datei ist. */
export interface DateiAusgabe {
    readonly art: 'datei';
    /** Dateiname fuer `Content-Disposition` (wird bereinigt). */
    readonly name: string;
    /** Vorgeschlagener Typ; der Server prueft ihn gegen seine Positivliste. */
    readonly mimeType: string;
    /** Bekannte Groesse in Bytes (bei Strom und Quelle optional; bei Bytes zaehlt die echte Laenge). */
    readonly groesse?: number | null;
    /** Ein starker ETag (`"…"`), wenn der Dog einen kennt; sonst entscheidet der Server. */
    readonly etag?: string | null;
    /**
     * Nur mit einer `DateiQuelle`: Name und Typ kommen erst mit ihrer Antwort (`Content-Type`, `Content-Disposition`) —
     * so muss der Lauf nichts vorab laden. `name`/`mimeType` gelten dann nur, wenn die Antwort keine liefert. Der Server
     * prueft den Typ der Antwort wie jeden anderen gegen seine Positivliste.
     */
    readonly kopfAusQuelle?: boolean;
    readonly inhalt: DateiInhalt;
}

/** Was im JSON von einer Datei steht (Waves, Snapshots, MCP) — nie der Inhalt. */
export interface DateiSicht {
    readonly art: 'datei';
    readonly name: string;
    readonly mimeType: string;
    readonly groesse: number | null;
}

/** Woher eine Datei kommt: Base-Dog (Paket der Config) oder Sandbox-Dog. */
export type DateiHerkunft = 'base' | 'sandbox';

/** Die Statuscodes, die ein Base-Dog fuer eine gescheiterte Datei-Ausgabe waehlen darf. */
export const DATEI_FEHLER_STATUS: readonly number[] = Object.freeze([400, 404, 413, 416, 502, 503]);

/**
 * Ein Fehler einer Datei-Ausgabe mit HTTP-Status (z. B. 404 fuer eine unbekannte Freigabe, 503 fuer „gerade nicht
 * erreichbar“). Wirft ein Base-Dog ihn als Lead, antwortet der Server mit diesem Status statt 502; der Server erkennt ihn
 * an der Form (`name`, `code`, `status`), damit Pakete gegen aeltere core-Versionen ihn nachbauen koennen.
 */
export class DateiAusgabeFehler extends Error {
    constructor(
        readonly code: string,
        message: string,
        readonly status: number = 502,
    ) {
        super(message);
        this.name = 'DateiAusgabeFehler';
    }
}

/** Ist das ein DateiAusgabeFehler (auch ein nachgebauter)? Code `a-z_`, Status aus `DATEI_FEHLER_STATUS`. */
export function istDateiAusgabeFehler(err: unknown): err is { name: 'DateiAusgabeFehler'; code: string; status: number; message: string } {
    const e = err as { name?: unknown; code?: unknown; status?: unknown } | null;
    return (
        !!e &&
        typeof e === 'object' &&
        e.name === 'DateiAusgabeFehler' &&
        typeof e.code === 'string' &&
        /^[a-z][a-z0-9_]{0,47}$/.test(e.code) &&
        typeof e.status === 'number' &&
        DATEI_FEHLER_STATUS.includes(e.status)
    );
}

function istBytes(v: unknown): v is Uint8Array | ArrayBuffer {
    if (v === null || typeof v !== 'object') return false;
    if (ArrayBuffer.isView(v)) return Object.prototype.toString.call(v) === '[object Uint8Array]';
    return Object.prototype.toString.call(v) === '[object ArrayBuffer]';
}

function istStrom(v: unknown): v is ReadableStream<Uint8Array> {
    return typeof ReadableStream !== 'undefined' && v instanceof ReadableStream;
}

function istQuelle(v: unknown): v is DateiQuelle {
    return !!v && typeof v === 'object' && !istStrom(v) && typeof (v as { lade?: unknown }).lade === 'function';
}

/**
 * Hat ein Ergebnis die Form einer Datei-Ausgabe? `art: 'datei'`, `name` und `mimeType` als Text und ein Inhalt einer der
 * erlaubten Arten. Alles andere ist kein Datei-Ergebnis und bleibt, wie es ist.
 */
export function istDateiAusgabe(v: unknown): v is DateiAusgabe {
    if (!v || typeof v !== 'object') return false;
    const d = v as Partial<Record<keyof DateiAusgabe, unknown>>;
    if (d.art !== 'datei' || typeof d.name !== 'string' || typeof d.mimeType !== 'string') return false;
    const i = d.inhalt;
    return typeof i === 'string' || istBytes(i) || istStrom(i) || istQuelle(i);
}

const MIME_RX = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$/;
const ETAG_RX = /^(W\/)?"[\x21\x23-\x7e]{1,200}"$/;
/** Hoechstens so viele Codepoints hat ein Dateiname. */
export const DATEINAME_MAX = 255;

const EINSAME_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * Ein Dateiname, wie er in `Content-Disposition` und in die Sicht darf: wohlgeformt (einsame Surrogate → U+FFFD, wie
 * `String.prototype.toWellFormed`), ohne Steuerzeichen (Cc) und ohne Format-Zeichen (Cf: Bidi-Overrides wie U+202E,
 * Zero-Width), an Codepoint-Grenzen auf `DATEINAME_MAX` gekuerzt (nie ein halbes Emoji). Leer, `.`, `..` → `datei`.
 */
export function bereinigeDateiname(raw: unknown): string {
    const wohl = String(raw ?? '').replace(EINSAME_SURROGATE, '\uFFFD');
    const ohne = wohl.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
    const name = Array.from(ohne).slice(0, DATEINAME_MAX).join('').trim();
    return name && name !== '.' && name !== '..' ? name : 'datei';
}

/** Ein MIME-Typ ohne Parameter, klein; alles Ungueltige wird `application/octet-stream`. */
export function bereinigeMimeType(raw: unknown): string {
    const typ = String(raw ?? '')
        .split(';')[0]
        .trim()
        .toLowerCase();
    return MIME_RX.test(typ) ? typ : 'application/octet-stream';
}

/** Der Dateiname aus einer `Content-Disposition` (RFC 6266: `filename*=UTF-8''…` vor `filename="…"`), bereinigt; null ohne. */
export function dateinameAusDisposition(kopf: string | null | undefined): string | null {
    if (!kopf) return null;
    const stern = /filename\*\s*=\s*utf-8''([^;]+)/i.exec(kopf);
    if (stern) {
        try {
            return bereinigeDateiname(decodeURIComponent(stern[1].trim()));
        } catch {
            // kaputt kodiert: weiter mit filename=
        }
    }
    const einfach = /filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;\s]+))/i.exec(kopf);
    if (!einfach) return null;
    const roh = einfach[1] !== undefined ? einfach[1].replace(/\\(.)/g, '$1') : einfach[2];
    return bereinigeDateiname(roh);
}

/**
 * Eine Datei, wie sie nach dem Lauf beim Server ankommt: geprueft, eingefroren, der Inhalt in einem privaten Feld. Im
 * JSON nur die Sicht. Der Tracking-Proxy eines Laufs wickelt sie nicht ein (Kind-Dogs lesen sie direkt).
 */
export class DateiErgebnis {
    readonly art = 'datei' as const;
    readonly name: string;
    readonly mimeType: string;
    /** Bekannte Groesse; bei Bytes immer die echte Laenge. */
    readonly groesse: number | null;
    readonly etag: string | null;
    readonly herkunft: DateiHerkunft;
    /** Name und Typ aus der Antwort der Quelle nehmen (nur bei einer Quelle). */
    readonly kopfAusQuelle: boolean;
    readonly #inhalt: Uint8Array | ReadableStream<Uint8Array> | DateiQuelle;

    private constructor(
        felder: {
            name: string;
            mimeType: string;
            groesse: number | null;
            etag: string | null;
            herkunft: DateiHerkunft;
            kopfAusQuelle?: boolean;
        },
        inhalt: Uint8Array | ReadableStream<Uint8Array> | DateiQuelle,
    ) {
        this.name = felder.name;
        this.mimeType = felder.mimeType;
        this.groesse = felder.groesse;
        this.etag = felder.etag;
        this.herkunft = felder.herkunft;
        this.kopfAusQuelle = felder.kopfAusQuelle === true;
        this.#inhalt = inhalt;
        Object.freeze(this);
    }

    /**
     * Aus einer Datei-Ausgabe eines Dogs. Wirft `DateiAusgabeFehler` (`zu_gross` 413, `nur_bytes` 502), wenn die Datei
     * die Grenze der Herkunft reisst oder ein Sandbox-Dog etwas anderes als Bytes oder Text liefert.
     */
    static aus(ausgabe: DateiAusgabe, herkunft: DateiHerkunft): DateiErgebnis {
        if (ausgabe instanceof DateiErgebnis) return ausgabe;
        const max = herkunft === 'sandbox' ? SANDBOX_DATEI_MAX_BYTES : DATEI_MAX_BYTES;
        const name = DateiErgebnis.sauberName(ausgabe.name);
        const mimeType = DateiErgebnis.sauberTyp(ausgabe.mimeType);
        const etag = typeof ausgabe.etag === 'string' && ETAG_RX.test(ausgabe.etag) ? ausgabe.etag : null;
        const roh = ausgabe.inhalt;
        if (typeof roh === 'string' || istBytes(roh)) {
            const bytes = typeof roh === 'string' ? new TextEncoder().encode(roh) : roh instanceof Uint8Array ? roh : new Uint8Array(roh);
            if (bytes.byteLength > max) throw DateiErgebnis.zuGross(max);
            return new DateiErgebnis({ name, mimeType, groesse: bytes.byteLength, etag, herkunft }, bytes);
        }
        if (herkunft === 'sandbox' || !(istStrom(roh) || istQuelle(roh))) {
            throw new DateiAusgabeFehler('nur_bytes', 'Sandbox dogs deliver files as bytes (Uint8Array/ArrayBuffer) or text only.', 502);
        }
        const g = ausgabe.groesse;
        const groesse = typeof g === 'number' && Number.isSafeInteger(g) && g >= 0 ? g : null;
        if (groesse !== null && groesse > max) throw DateiErgebnis.zuGross(max);
        const kopfAusQuelle = ausgabe.kopfAusQuelle === true && istQuelle(roh);
        return new DateiErgebnis({ name, mimeType, groesse, etag, herkunft, kopfAusQuelle }, roh);
    }

    /** Die Bytes, wenn der Inhalt im Speicher liegt; sonst null. */
    get bytes(): Uint8Array | null {
        return this.#inhalt instanceof Uint8Array ? this.#inhalt : null;
    }

    /** Der einmal lesbare Strom (nur Base-Dogs); sonst null. */
    get strom(): ReadableStream<Uint8Array> | null {
        return istStrom(this.#inhalt) ? this.#inhalt : null;
    }

    /** Die Quelle, die bei Bedarf (auch einen Bereich) laedt (nur Base-Dogs); sonst null. */
    get quelle(): DateiQuelle | null {
        const i = this.#inhalt;
        return !(i instanceof Uint8Array) && !istStrom(i) ? i : null;
    }

    /** Ein nicht ausgelieferter Strom wird abgebrochen, eine Quelle gibt Gehaltenes frei; Bytes brauchen nichts. */
    verwerfe(): void {
        const s = this.strom;
        if (s && !s.locked) void s.cancel().catch(() => undefined);
        const q = this.quelle;
        if (q && typeof q.verwerfe === 'function') {
            try {
                q.verwerfe();
            } catch {
                // Freigeben ist best effort.
            }
        }
    }

    /** Im JSON nur die Sicht — nie der Inhalt. */
    toJSON(): DateiSicht {
        return { art: 'datei', name: this.name, mimeType: this.mimeType, groesse: this.groesse };
    }

    private static sauberName(raw: string): string {
        return bereinigeDateiname(raw);
    }

    private static sauberTyp(raw: string): string {
        return bereinigeMimeType(raw);
    }

    private static zuGross(max: number): DateiAusgabeFehler {
        return new DateiAusgabeFehler('zu_gross', `The file is larger than ${max} bytes.`, 413);
    }
}

/**
 * Was ein Base-Dog an seiner Klasse ueber seine Ausgabe sagt (`static ausgabe`), fuer die API-Doku je Kennel: er liefert
 * Dateien, welche Typen, ob mit Bereichen, und welche Eingaben (Query) er liest. Ohne Deklaration erkennt der Server
 * eine Datei-Ausgabe nur am Ergebnis eines Laufs.
 */
export interface DateiAusgabeDeklaration {
    readonly art: 'datei';
    /** Typen, die vorkommen koennen (`image/png`, `image/*`); leer = beliebig. */
    readonly typen: readonly string[];
    /** Liefert die Quelle Bereiche (206)? */
    readonly bereiche: boolean;
    /** Die Query-Eingaben des Dogs, fuer die Doku. */
    readonly eingaben: readonly DateiEingabe[];
}

export interface DateiEingabe {
    readonly name: string;
    readonly beschreibung: string;
    /** Ein Regex-Muster (Quelltext) fuer die Doku. */
    readonly muster?: string;
    readonly beispiel?: string;
}

const EINGABE_RX = /^[a-z][a-z0-9_]{0,31}$/;
const TYP_RX = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/(\*|[a-z0-9][a-z0-9!#$&^_.+-]{0,126})$/;

/** Die Ausgabe-Deklaration einer Dog-Klasse (oder ihrer Instanz), geprueft und eingefroren; null ohne oder bei falscher Form. */
export function ausgabeVon(dogClassOrInstance: unknown): DateiAusgabeDeklaration | null {
    const holder =
        typeof dogClassOrInstance === 'function'
            ? dogClassOrInstance
            : (dogClassOrInstance as { constructor?: unknown } | null | undefined)?.constructor;
    const raw = (holder as { ausgabe?: unknown } | undefined)?.ausgabe as
        Partial<Record<keyof DateiAusgabeDeklaration, unknown>> | undefined;
    if (!raw || typeof raw !== 'object' || raw.art !== 'datei') return null;
    const typen = Array.isArray(raw.typen) ? raw.typen.filter((t): t is string => typeof t === 'string' && TYP_RX.test(t)) : [];
    const eingaben: DateiEingabe[] = [];
    for (const e of Array.isArray(raw.eingaben) ? raw.eingaben : []) {
        const x = e as Partial<Record<keyof DateiEingabe, unknown>> | null;
        if (!x || typeof x.name !== 'string' || !EINGABE_RX.test(x.name)) continue;
        eingaben.push(
            Object.freeze({
                name: x.name,
                beschreibung: typeof x.beschreibung === 'string' ? x.beschreibung.slice(0, 500) : '',
                ...(typeof x.muster === 'string' ? { muster: x.muster.slice(0, 300) } : {}),
                ...(typeof x.beispiel === 'string' ? { beispiel: x.beispiel.slice(0, 300) } : {}),
            }),
        );
    }
    return Object.freeze({ art: 'datei', typen: Object.freeze(typen), bereiche: raw.bereiche === true, eingaben: Object.freeze(eingaben) });
}
