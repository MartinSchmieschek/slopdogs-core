/**
 * ~~~ WHAT A HOUND DEMANDS BEFORE IT WILL HUNT ~~~
 *
 * Anmeldung als Baustein (0.3.4): ein Base-Dog sagt an seiner Klasse, welche Anmeldung des
 * Nutzers er braucht — so wie er seine Verdrahtung in `mcpGuidance` und seine Cache-Klasse in
 * `cacheClass` traegt. Der Server liest das Feld der geladenen Base-Dogs und zeigt daraus die
 * Liste „wer verlangt was“ (REST, MCP, Account-Seite); eine feste Liste im Server gibt es nicht.
 *
 *     class DriveRetriever extends Dog<…> implements ILaufKontextEmpfaenger {
 *         static readonly anmeldung: readonly Anmeldung[] = [
 *             { art: 'google', rechte: ['drive.file'], wozu: 'Dateien im Ordner „SlopDogs“ ablegen und lesen' },
 *         ];
 *         setLaufKontext(kontext: IBaseDogLaufKontext): void { this.kontext = kontext; }
 *     }
 *
 * Zwei Grundbausteine:
 *   - `google`: eine Google-Verbindung des ausfuehrenden Nutzers mit diesen Rechten (OAuth-Scopes,
 *     kurz wie `drive.file`). Zur Laufzeit holt der Dog sie ueber `kontext.verbindung('google')`.
 *   - `apiKey`: ein Schluessel im Key-Store des Nutzers unter diesem Alias, fuer diese Domains.
 *
 * Diese Datei gehoert zum Vertrag (Haupteinstieg): nur Typen und reine Funktionen, keine Node-Builtins.
 */

/** Die Arten, die ein Base-Dog verlangen kann. */
export type AnmeldungsArt = 'google' | 'apiKey';

/** Eine Google-Verbindung des ausfuehrenden Nutzers mit mindestens diesen Rechten. */
export interface GoogleAnmeldung {
    readonly art: 'google';
    /**
     * OAuth-Scopes von Google, kurz (`drive.file` = `https://www.googleapis.com/auth/drive.file`).
     * Kleinbuchstaben, Ziffern, `.`, `_`, `-`; der Server verlangt beim Verbinden die Vereinigung aller.
     */
    readonly rechte: readonly string[];
    /** Ein Satz fuer den Nutzer: wofuer der Dog die Verbindung braucht. */
    readonly wozu: string;
}

/** Ein Schluessel im Key-Store des Nutzers (`set_key`) unter diesem Alias. */
export interface ApiKeyAnmeldung {
    readonly art: 'apiKey';
    /** Der Alias, wie ihn `set_key` vergibt: a-z, 0-9, `_`, `-`, hoechstens 32 Zeichen. */
    readonly alias: string;
    /** Die Hosts, fuer die der Schluessel gelten muss, z. B. `api.windy.com`. */
    readonly domains: readonly string[];
    /** Ein Satz fuer den Nutzer: wofuer der Dog den Schluessel braucht. */
    readonly wozu: string;
}

/** Eine Anforderung an der Klasse: `static anmeldung: readonly Anmeldung[]`. */
export type Anmeldung = GoogleAnmeldung | ApiKeyAnmeldung;

/** Die Arten, fuer die es zur Laufzeit ein Verbindungsobjekt gibt. API-Keys laufen ueber den Key-Store. */
export type VerbindungsArt = GoogleAnmeldung['art'];

/** Was `IVerbindung.fetch` annimmt: ein normales RequestInit ohne Umleitungs-Wahl — Umleitungen sind immer aus. */
export type VerbindungsAnfrage = Omit<RequestInit, 'redirect'>;

/**
 * Eine Verbindung des ausfuehrenden Nutzers zu einem Anbieter, fuer genau einen Lauf.
 *
 * Gibt nie ein Token heraus — es gibt kein Feld und keine Methode dafuer. `fetch` setzt den Bearer
 * serverseitig ein, nur fuer die Hosts des Anbieters (https), ohne Umleitungen. Ein fremder Host,
 * http oder eine Umleitung enden mit einem Fehler, ohne dass das Token gesendet wurde.
 */
export interface IVerbindung {
    readonly art: VerbindungsArt;
    /** Wie `fetch`, mit dem Zugang des Nutzers. Die Antwort ist eine normale Response (Body als Stream). */
    fetch(url: string, init?: VerbindungsAnfrage): Promise<Response>;
}

/**
 * Was ein Base-Dog je Lauf ueber diesen Lauf erfaehrt. Der Kontext gilt nur fuer den Lauf, in dem er
 * gesetzt wurde; der naechste Lauf baut eine neue Dog-Instanz mit neuem Kontext.
 */
export interface IBaseDogLaufKontext {
    /** Wer den Kennel ausfuehrt: die Nutzer-ID, oder null fuer anonyme Laeufe. */
    readonly nutzerId: string | null;
    /** true, wenn niemand angemeldet ist. */
    readonly anonym: boolean;
    /**
     * Die Verbindung des ausfuehrenden Nutzers — nie die des Kennel-Besitzers. null, wenn der Lauf anonym
     * ist, der Nutzer nicht verbunden ist, Rechte fehlen, der Server die Verbindung in diesem Kennel nicht
     * hergibt oder die Klasse diese Art nicht in `static anmeldung` verlangt.
     *
     * Wer eine Verbindung bekommt, macht den Lauf persoenlich: sein Ergebnis landet nie im geteilten
     * Ergebnis-Cache.
     */
    verbindung(art: VerbindungsArt): Promise<IVerbindung | null>;
    /** Hat in diesem Lauf ein Dog eine Nutzer-Verbindung bekommen? */
    readonly persoenlich: boolean;
}

/**
 * Ein Base-Dog, der seinen Lauf-Kontext haben will. Wie ICacheable: wer die Methode traegt, bekommt den
 * Kontext vor dem Lauf; alle anderen laufen wie bisher.
 */
export interface ILaufKontextEmpfaenger {
    setLaufKontext(kontext: IBaseDogLaufKontext): void;
}

/** Type-Guard: will dieser Dog einen Lauf-Kontext? */
export function isLaufKontextEmpfaenger(dog: unknown): dog is ILaufKontextEmpfaenger {
    return typeof (dog as { setLaufKontext?: unknown } | null)?.setLaufKontext === 'function';
}

const RECHT_RX = /^[a-z][a-z0-9._-]{0,127}$/;
const ALIAS_RX = /^[a-z0-9][a-z0-9_-]{0,31}$/;
/** Ein Hostname (optional `*.`), mindestens zwei Labels, nie eine IP: das letzte Label ist nicht rein numerisch. */
const DOMAIN_RX = /^(?:\*\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const WOZU_MAX = 500;

/**
 * Die Anforderungen einer Dog-Klasse (oder einer Instanz: dann die ihrer Klasse), geprueft und eingefroren.
 * Was nicht der Form entspricht, faellt weg — ein Tippfehler in einem Paket darf weder den Server stoppen
 * noch eine Verbindung mit erfundenen Rechten erzeugen. Ohne Feld: leere Liste.
 */
export function anmeldungenOf(dogClassOrInstance: unknown): readonly Anmeldung[] {
    const holder =
        typeof dogClassOrInstance === 'function'
            ? dogClassOrInstance
            : (dogClassOrInstance as { constructor?: unknown } | null | undefined)?.constructor;
    const raw = (holder as { anmeldung?: unknown } | undefined)?.anmeldung;
    if (!Array.isArray(raw)) return [];
    const out: Anmeldung[] = [];
    for (const entry of raw) {
        const valid = validAnmeldung(entry);
        if (valid) out.push(valid);
    }
    return Object.freeze(out);
}

/** Verlangt diese Klasse eine Verbindung dieser Art? */
export function verlangtVerbindung(dogClassOrInstance: unknown, art: VerbindungsArt): boolean {
    return anmeldungenOf(dogClassOrInstance).some((a) => a.art === art);
}

/** Die Rechte, die diese Klasse fuer eine Verbindungsart verlangt (vereinigt, sortiert). */
export function verlangteRechte(dogClassOrInstance: unknown, art: VerbindungsArt): readonly string[] {
    const rechte = new Set<string>();
    for (const a of anmeldungenOf(dogClassOrInstance)) {
        if (a.art === art) for (const r of a.rechte) rechte.add(r);
    }
    return Object.freeze([...rechte].sort());
}

function validAnmeldung(entry: unknown): Anmeldung | null {
    if (!entry || typeof entry !== 'object') return null;
    const e = entry as Record<string, unknown>;
    const wozu = typeof e.wozu === 'string' ? e.wozu.trim().slice(0, WOZU_MAX) : '';
    if (e.art === 'google') {
        const rechte = stringList(e.rechte, RECHT_RX);
        if (!rechte || rechte.length === 0) return null;
        return Object.freeze({ art: 'google', rechte: Object.freeze(rechte), wozu });
    }
    if (e.art === 'apiKey') {
        const alias = typeof e.alias === 'string' ? e.alias : '';
        if (!ALIAS_RX.test(alias)) return null;
        const domains = stringList(e.domains, DOMAIN_RX);
        if (!domains || domains.length === 0) return null;
        return Object.freeze({ art: 'apiKey', alias, domains: Object.freeze(domains), wozu });
    }
    return null;
}

/** Eine Liste von Strings, die alle passen muessen — sonst null (lieber gar keine Anforderung als eine halbe). */
function stringList(raw: unknown, rx: RegExp): string[] | null {
    if (!Array.isArray(raw)) return null;
    const out: string[] = [];
    for (const item of raw) {
        if (typeof item !== 'string') return null;
        const value = item.trim().toLowerCase();
        if (!rx.test(value)) return null;
        if (!out.includes(value)) out.push(value);
    }
    return out;
}
