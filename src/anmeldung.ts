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
 *   - `apiKey`: ein Schluessel im Key-Store des Nutzers unter diesem Alias, fuer diese Domains. Zur Laufzeit holt der
 *     Dog ihn ueber `kontext.schluessel(alias)` (0.3.6): ein Objekt mit `fetch`, das `{{key:<alias>}}` serverseitig
 *     ersetzt — den Klartext sieht der Dog nie.
 *
 * Diese Datei gehoert zum Vertrag (Haupteinstieg): nur Typen und reine Funktionen, keine Node-Builtins.
 */

import type { IProjektLauf, ProjektFehler } from './projekte';

/** Die Arten, die ein Base-Dog verlangen kann. */
export type AnmeldungsArt = 'google' | 'apiKey';

/** Eine Google-Verbindung des ausfuehrenden Nutzers mit mindestens diesen Rechten. */
export interface GoogleAnmeldung {
    readonly art: 'google';
    /**
     * OAuth-Scopes von Google, kurz (`drive.file` = `https://www.googleapis.com/auth/drive.file`).
     * Kleinbuchstaben, Ziffern, `.`, `_`, `-`; der Server verlangt beim Verbinden die Vereinigung aller.
     * Die volle Form unter `https://www.googleapis.com/auth/` wird zur Kurzform (0.3.5); `openid`, `email`
     * und `profile` bleiben, wie sie sind.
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
    /**
     * 0.3.9: Titel des Eintrags in der Key-Liste der Kontoseite (z. B. „Telegram-Bot“), hoechstens 80 Zeichen. Ohne Titel
     * zeigt die Seite den Alias.
     */
    readonly titel?: string;
    /** 0.3.9: was der Schluessel ist und was der Dienst damit tut, hoechstens 500 Zeichen. */
    readonly beschreibung?: string;
    /** 0.3.9: ein Hinweis zu Bedingungen des Anbieters (Tarif, Region), hoechstens 300 Zeichen. */
    readonly hinweis?: string;
    /** 0.3.9: wo man den Schluessel bekommt — nur `https:`, ohne Zugangsdaten, hoechstens 300 Zeichen. */
    readonly bezugUrl?: string;
    /**
     * 0.3.9: die Einrichtungsseite eines Plugins zu diesem Schluessel, relativ unter `/api/<plugin>/…` (z. B.
     * `/api/telegram/einrichten`). Andere Pfade fallen weg.
     */
    readonly einrichtenPfad?: string;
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
 * Was `ISchluessel.fetch` annimmt (0.3.6). Bewusst schmal: Methode, Kopfzeilen als Objekt, Text-Rumpf und ein
 * Abbruch-Signal. Umleitungen, Proxy, Zugangsdaten und Ziel-Adresse bestimmt der Server, nie der Dog.
 */
export interface SchluesselAnfrage {
    readonly method?: string;
    readonly headers?: Readonly<Record<string, string>>;
    readonly body?: string;
    readonly signal?: AbortSignal;
}

/**
 * Woher der Schluessel in diesem Lauf kommt (0.3.6): `eigener` = aus dem Key-Store des Ausfuehrenden,
 * `besitzer` = ein Schluessel des Kennel-Besitzers, den er fuer Besucher seiner Kennels freigegeben hat.
 */
export type SchluesselHerkunft = 'eigener' | 'besitzer';

/** Der Platzhalter, den der Server in URL, Kopfzeilen-Werten und Rumpf durch den Schluessel ersetzt. */
export function schluesselPlatzhalter(alias: string): string {
    return `{{key:${alias}}}`;
}

/**
 * Ein API-Schluessel fuer genau einen Lauf und genau einen Alias (0.3.6).
 *
 * Traegt nie den Klartext — es gibt kein Feld und keine Methode dafuer. `fetch` ersetzt
 * `{{key:<alias>}}` (`schluesselPlatzhalter`) serverseitig in URL, Kopfzeilen-Werten und Rumpf, ruft nur https-Hosts,
 * die sowohl der Dog in `static anmeldung` nennt als auch der Schluessel erlaubt, nie private Netze, folgt keiner
 * Umleitung und gibt eine Antwort zurueck, in der der Wert nicht mehr vorkommt.
 */
export interface ISchluessel {
    readonly art: 'apiKey';
    readonly alias: string;
    readonly herkunft: SchluesselHerkunft;
    /**
     * Ein kurzer Fingerabdruck des Schluessels (Hex), stabil fuer denselben Wert, nicht umkehrbar und ohne Bezug zum
     * Wert fuer jeden ohne den Master-Key des Servers. Fuer Cache-Schluessel von Dogs, deren Antwort vom Schluessel
     * abhaengt (z. B. Tarifstufe); nie der Wert selbst.
     */
    readonly fingerabdruck: string;
    /** Wie `fetch`, mit dem Schluessel. Die Antwort ist eine normale Response (Rumpf als Text, Wert entfernt). */
    fetch(url: string, init?: SchluesselAnfrage): Promise<Response>;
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
    /**
     * Ein API-Schluessel unter diesem Alias (0.3.6) — nur, wenn die Klasse ihn in `static anmeldung` als
     * `{ art: 'apiKey', alias }` verlangt. Welcher Schluessel es wird, entscheidet der Server: zuerst ein eigener des
     * Ausfuehrenden, sonst ein fuer Besucher freigegebener des Kennel-Besitzers (nur in dessen Kennels, mit
     * Tageslimit), sonst null. Ein Schluessel macht den Lauf nicht persoenlich.
     *
     * Optional, damit Kontexte aus core < 0.3.6 (und Attrappen in Tests) gueltig bleiben: fehlt die Methode, kennt der
     * Server keine Schluessel im Lauf-Kontext.
     */
    schluessel?(alias: string): Promise<ISchluessel | null>;
    /**
     * Der rohe Wert eines Query-Parameters (0.3.7), Gross/Klein wie gesendet — der QueryRetriever senkt Werte ab, IDs
     * wie `?datei=` brauchen sie aber unveraendert. null, wenn der Parameter fehlt. Optional (core < 0.3.7).
     */
    rohParameter?(name: string): string | null;
    /**
     * Eine Datei-Freigabe aus der Freigabe-Tabelle des Servers (0.3.7). Nur fuer Klassen aus einem Paket, das ein Plugin
     * stellt (entscheidet der Server); sonst und fuer unbekannte IDs null. Optional (core < 0.3.7).
     */
    freigabe?(publicId: string): Promise<LaufFreigabe | null>;
    /**
     * 0.3.8 (Teil 8): diese Drive-Datei wird ausgeliefert (`/k/datei?link=`). Der Server zaehlt den Abruf gegen die
     * Grenzen des Besitzers, wenn sie in seiner Freigabe-Tabelle steht. Nur fuer Klassen aus einem Plugin-Paket; der Dog
     * erfaehrt nichts. Vor dem Laden rufen. Optional (core < 0.3.8).
     */
    driveDateiMelden?(driveFileId: string): Promise<void>;
    /**
     * Die Ablage dieses Kennels (0.3.7, Teil 7.9): Schreiben in den Unterordner `SlopDogs/<kennel>` im Drive — des
     * Ausfuehrenden (Stufe „nur ich“) oder des Besitzers (Stufe „auch andere“, nur mit seiner Freigabe am Kennel).
     * null, wenn die Klasse keine Google-Anmeldung verlangt oder der Server das Schreiben nicht erlaubt. Eine Ablage
     * macht den Lauf persoenlich (kein geteilter Ergebnis-Cache). Optional (core < 0.3.7).
     */
    ablage?(): Promise<IKennelAblage | null>;
    /**
     * Warum `verbindung(art)` in diesem Lauf null ist (0.3.8) — damit ein Dog den richtigen Weg zeigt (verbinden, neu
     * verbinden, Kennel bestaetigen) statt immer „Mit Google verbinden“. null, wenn der Server keinen Grund nennt (aelterer
     * Server) oder es keine Luecke gibt. Der Server nennt nur, was der Ausfuehrende wissen darf: in einem fremden Kennel
     * oder mit fremden Dogs nie, ob er verbunden ist. Optional (core < 0.3.8).
     */
    verbindungsLuecke?(art: VerbindungsArt): Promise<VerbindungsLuecke | null>;
    /**
     * Teil 5 (0.3.8): eine Lese-Verbindung, die der Server auf den Ordner dieses Kennels im Drive des Kennel-Besitzers
     * beschraenkt (Liste nur dieses Ordners, Metadaten und Inhalt nur von Dateien darin, nur GET/HEAD). Der Server gibt
     * sie dem Besitzer und den Editoren eines bestaetigten Kennels, auch wenn `verbindung(art)` null ist (gemischter
     * Kennel). Wie die Anfragen aussehen muessen, legen Server und Paket fest. Macht den Lauf persoenlich. Optional.
     */
    kennelVerbindung?(art: VerbindungsArt): Promise<IVerbindung | null>;
    /** Wie `verbindungsLuecke`, fuer `ablage()` (0.3.8). Optional (core < 0.3.8). */
    ablageLuecke?(): Promise<VerbindungsLuecke | null>;
    /**
     * 0.3.9: Gilt dieser Lauf als eigener Lauf des Ausfuehrenden — angemeldet, der Kennel in seiner Hand, Kennel und eigene
     * Dogs von ihm bestaetigt, keine Dogs aus fremder Hand? Dieselbe Regel wie fuer Google-Verbindungen, aber ohne Art: fuer
     * Base-Dogs, die mit einem Plugin im Namen des Ausfuehrenden handeln (senden, Eingaenge lesen). null = ja; sonst der
     * Grund (`anonym`, `fremder_kennel`, `fremde_dogs`, `nicht_bestaetigt`, `nicht_verfuegbar`, wenn der Server keine
     * Auskunft gibt). Ein Grund ausser `anonym` macht den Lauf persoenlich. Optional (core < 0.3.9): fehlt die Methode,
     * soll der Dog wie bei `nicht_verfuegbar` nichts tun.
     */
    eigenerLauf?(): Promise<VerbindungsLuecke | null>;
    /**
     * 0.3.10: das Projekt dieses Laufs — nur ueber die Bindung des laufenden Kennels (oder die Melder-Option), vom Server
     * gebaut. null, wenn die Klasse keines bekommt oder es keines gibt. Macht den Lauf persoenlich. Optional (core < 0.3.10).
     */
    projekt?(): Promise<IProjektLauf | null>;
    /** 0.3.10: warum `projekt()` null ist (`kein_projekt`, `bindung_tot`, ...), oder null. Optional (core < 0.3.10). */
    projektLuecke?(): Promise<{ fehler: ProjektFehler; grund?: string } | null>;
    /** Hat in diesem Lauf ein Dog eine Nutzer-Verbindung bekommen? */
    readonly persoenlich: boolean;
}

/**
 * Warum ein Lauf keine Verbindung (oder Ablage) bekommt (0.3.8):
 *   - `anonym`: niemand angemeldet.
 *   - `nicht_verbunden`: der Ausfuehrende hat keine Verbindung dieser Art.
 *   - `verbindung_ungueltig`: abgelaufen oder widerrufen — neu verbinden.
 *   - `rechte_fehlen`: verbunden, aber ohne ein verlangtes Recht — neu verbinden.
 *   - `nicht_bestaetigt`: Kennel oder eigene Dogs sind (noch) nicht als eigene bestaetigt; `bestaetigenPfad` zeigt wohin.
 *   - `fremde_dogs`: der Kennel enthaelt Dogs, die nicht aus der eigenen Hand des Ausfuehrenden stammen.
 *   - `fremder_kennel`: der Kennel gehoert jemand anderem (oder niemandem).
 *   - `schreiben_aus`: nur Ablage — Schreiben ist an der eigenen Verbindung aus.
 *   - `nicht_verfuegbar`: der Server bietet diese Art gerade nicht an.
 */
export type VerbindungsLueckeGrund =
    | 'anonym'
    | 'nicht_verbunden'
    | 'verbindung_ungueltig'
    | 'rechte_fehlen'
    | 'nicht_bestaetigt'
    | 'fremde_dogs'
    | 'fremder_kennel'
    | 'schreiben_aus'
    | 'nicht_verfuegbar';

export const VERBINDUNGS_LUECKE_GRUENDE: readonly VerbindungsLueckeGrund[] = Object.freeze([
    'anonym',
    'nicht_verbunden',
    'verbindung_ungueltig',
    'rechte_fehlen',
    'nicht_bestaetigt',
    'fremde_dogs',
    'fremder_kennel',
    'schreiben_aus',
    'nicht_verfuegbar',
]);

/** Ein Grund samt Weg (0.3.8). `bestaetigenPfad` nur bei `nicht_bestaetigt`: ein Pfad der UI (relativ, beginnt mit `/`). */
export interface VerbindungsLuecke {
    readonly grund: VerbindungsLueckeGrund;
    readonly bestaetigenPfad?: string;
}

const LUECKE_PFAD_RX = /^\/[A-Za-z0-9._~/-]{0,200}$/;

/** Prueft eine Luecke vom Server: nur bekannte Gruende, ein Pfad nur in sauberer Form und nur bei `nicht_bestaetigt`. */
export function pruefeVerbindungsLuecke(raw: unknown): VerbindungsLuecke | null {
    const grund = (raw as { grund?: unknown } | null)?.grund;
    if (typeof grund !== 'string' || !VERBINDUNGS_LUECKE_GRUENDE.includes(grund as VerbindungsLueckeGrund)) return null;
    const pfad = (raw as { bestaetigenPfad?: unknown }).bestaetigenPfad;
    const mitPfad = grund === 'nicht_bestaetigt' && typeof pfad === 'string' && LUECKE_PFAD_RX.test(pfad) && !pfad.includes('//');
    return Object.freeze(
        mitPfad ? { grund: grund as VerbindungsLueckeGrund, bestaetigenPfad: pfad } : { grund: grund as VerbindungsLueckeGrund },
    );
}

/** Eine Datei-Freigabe, wie ein Base-Dog sie im Lauf sieht (0.3.7). Die Drive-ID gehoert in keine Ausgabe. */
export interface LaufFreigabe {
    readonly publicId: string;
    readonly besitzerId: string;
    readonly driveFileId: string;
    readonly name: string;
    readonly mimeType: string;
    readonly groesse: number;
    /** In Drive „Jeder mit dem Link“ — laedt ohne Verbindung. */
    readonly oeffentlich: boolean;
}

/** Stufe des Schreibens an einer Verbindung (0.3.7): aus (Standard), nur eigene Laeufe, auch Besucher eigener Kennels. */
export type SchreibStufe = 'aus' | 'nur_ich' | 'auch_andere';

/** Die Ablage eines Kennel-Laufs (0.3.7). */
export interface IKennelAblage {
    /** In wessen Drive geschrieben wird: `nur_ich` = des Ausfuehrenden, `auch_andere` = des Kennel-Besitzers. */
    readonly stufe: Exclude<SchreibStufe, 'aus'>;
    /**
     * Legt eine Datei im Kennel-Ordner an oder ueberschreibt die gleichnamige eigene Datei dort. Wirft mit `code`
     * (`limit_erreicht`, `zu_gross`, `verbindung_fehlt`, …), wenn es nicht geht. Nie Loeschen, nie Freigeben.
     */
    lege(datei: {
        name: string;
        mimeType: string;
        inhalt: Uint8Array | string;
    }): Promise<{ name: string; groesse: number; ueberschrieben: boolean }>;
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
/** Die volle Form eines Google-Scopes; was danach steht, ist die Kurzform. */
const GOOGLE_SCOPE_PREFIX = 'https://www.googleapis.com/auth/';
const ALIAS_RX = /^[a-z0-9][a-z0-9_-]{0,31}$/;
/** Ein Hostname (optional `*.`), mindestens zwei Labels, nie eine IP: das letzte Label ist nicht rein numerisch. */
const DOMAIN_RX = /^(?:\*\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const WOZU_MAX = 500;
const TITEL_MAX = 80;
const BESCHREIBUNG_MAX = 500;
const HINWEIS_MAX = 300;
const BEZUG_URL_MAX = 300;
/** Einrichtungsseite eines Plugins: `/api/<plugin>` und Segmente wie in Plugin-Routen (ohne Parameter). */
const EINRICHTEN_PFAD_RX = /^\/api\/[a-z][a-z0-9]{1,31}(?:\/[a-z0-9][a-z0-9-]{0,63}){0,4}$/;

/**
 * Die Anforderungen einer Dog-Klasse (oder einer Instanz: dann die ihrer Klasse), geprueft und eingefroren.
 * Was nicht der Form entspricht, faellt weg — ein Tippfehler in einem Paket darf weder den Server stoppen
 * noch eine Verbindung mit erfundenen Rechten erzeugen. Verworfenes meldet `console.warn`, einmal je Klasse,
 * damit der Autor merkt, dass sein Dog ohne diese Anforderung laeuft. Ohne Feld: leere Liste.
 */
export function anmeldungenOf(dogClassOrInstance: unknown): readonly Anmeldung[] {
    const holder =
        typeof dogClassOrInstance === 'function'
            ? dogClassOrInstance
            : (dogClassOrInstance as { constructor?: unknown } | null | undefined)?.constructor;
    const raw = (holder as { anmeldung?: unknown } | undefined)?.anmeldung;
    if (!Array.isArray(raw)) return [];
    const out: Anmeldung[] = [];
    const verworfen: string[] = [];
    for (const entry of raw) {
        const geprueft = pruefeAnmeldung(entry);
        if ('anmeldung' in geprueft) out.push(geprueft.anmeldung);
        else verworfen.push(geprueft.grund);
    }
    if (verworfen.length > 0) warnVerworfen(holder as object, verworfen);
    return Object.freeze(out);
}

/** Verlangt diese Klasse eine Verbindung dieser Art? */
export function verlangtVerbindung(dogClassOrInstance: unknown, art: VerbindungsArt): boolean {
    return anmeldungenOf(dogClassOrInstance).some((a) => a.art === art);
}

/**
 * Die Domains, die diese Klasse fuer einen API-Schluessel unter diesem Alias verlangt (vereinigt, sortiert). Leer =
 * die Klasse verlangt den Alias nicht (0.3.6).
 */
export function verlangteDomains(dogClassOrInstance: unknown, alias: string): readonly string[] {
    const domains = new Set<string>();
    for (const a of anmeldungenOf(dogClassOrInstance)) {
        if (a.art === 'apiKey' && a.alias === alias) for (const d of a.domains) domains.add(d);
    }
    return Object.freeze([...domains].sort());
}

/** Die Rechte, die diese Klasse fuer eine Verbindungsart verlangt (vereinigt, sortiert). */
export function verlangteRechte(dogClassOrInstance: unknown, art: VerbindungsArt): readonly string[] {
    const rechte = new Set<string>();
    for (const a of anmeldungenOf(dogClassOrInstance)) {
        if (a.art === art) for (const r of a.rechte) rechte.add(r);
    }
    return Object.freeze([...rechte].sort());
}

/** Klassen, deren verworfene Anforderungen schon gemeldet sind — die Liste wird oft gelesen, gewarnt wird einmal. */
const gewarnt = new WeakSet<object>();

function warnVerworfen(holder: object, verworfen: readonly string[]): void {
    if (gewarnt.has(holder)) return;
    gewarnt.add(holder);
    const name = (holder as { name?: unknown }).name || 'unbenannte Klasse';
    console.warn(`[anmeldung] ${String(name)}: ${verworfen.length} Anforderung(en) verworfen — ${verworfen.join('; ')}`);
}

type Pruefung = { anmeldung: Anmeldung } | { grund: string };

function pruefeAnmeldung(entry: unknown): Pruefung {
    if (!entry || typeof entry !== 'object') return { grund: 'kein Objekt' };
    const e = entry as Record<string, unknown>;
    const wozu = typeof e.wozu === 'string' ? e.wozu.trim().slice(0, WOZU_MAX) : '';
    if (e.art === 'google') {
        const rechte = stringList(e.rechte, RECHT_RX, kurzesRecht);
        if ('ungueltig' in rechte) {
            return { grund: `google: Recht ${rechte.ungueltig} unbekannt (Kurzform wie drive.file oder ${GOOGLE_SCOPE_PREFIX}…)` };
        }
        if (rechte.werte.length === 0) return { grund: 'google ohne Rechte' };
        return { anmeldung: Object.freeze({ art: 'google', rechte: Object.freeze(rechte.werte), wozu }) };
    }
    if (e.art === 'apiKey') {
        const alias = typeof e.alias === 'string' ? e.alias : '';
        if (!ALIAS_RX.test(alias)) return { grund: `apiKey: Alias ${JSON.stringify(e.alias)} ungueltig` };
        const domains = stringList(e.domains, DOMAIN_RX, (s) => s.trim().toLowerCase());
        if ('ungueltig' in domains) return { grund: `apiKey ${alias}: Domain ${domains.ungueltig} ungueltig` };
        if (domains.werte.length === 0) return { grund: `apiKey ${alias} ohne Domains` };
        return {
            anmeldung: Object.freeze({ art: 'apiKey', alias, domains: Object.freeze(domains.werte), wozu, ...katalogFelder(e) }),
        };
    }
    return { grund: `Art ${JSON.stringify(e.art)} unbekannt` };
}

/**
 * Die Felder fuer den Eintrag auf der Kontoseite (0.3.9). Texte werden gekuerzt; ein Link, der kein sauberes `https:` ist,
 * und ein Pfad ausserhalb von `/api/<plugin>/…` fallen weg — der Eintrag bleibt.
 */
function katalogFelder(
    e: Record<string, unknown>,
): Partial<Pick<ApiKeyAnmeldung, 'titel' | 'beschreibung' | 'hinweis' | 'bezugUrl' | 'einrichtenPfad'>> {
    const out: { titel?: string; beschreibung?: string; hinweis?: string; bezugUrl?: string; einrichtenPfad?: string } = {};
    const text = (wert: unknown, max: number): string => (typeof wert === 'string' ? wert.trim().slice(0, max) : '');
    const titel = text(e.titel, TITEL_MAX);
    if (titel) out.titel = titel;
    const beschreibung = text(e.beschreibung, BESCHREIBUNG_MAX);
    if (beschreibung) out.beschreibung = beschreibung;
    const hinweis = text(e.hinweis, HINWEIS_MAX);
    if (hinweis) out.hinweis = hinweis;
    const bezugUrl = sichereHttpsUrl(e.bezugUrl);
    if (bezugUrl) out.bezugUrl = bezugUrl;
    if (typeof e.einrichtenPfad === 'string' && EINRICHTEN_PFAD_RX.test(e.einrichtenPfad)) out.einrichtenPfad = e.einrichtenPfad;
    return out;
}

/** Eine `https:`-Adresse ohne Zugangsdaten und ohne Steuerzeichen, oder null. */
function sichereHttpsUrl(raw: unknown): string | null {
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > BEZUG_URL_MAX || /[\s\u0000-\u001f\u007f]/.test(raw)) return null;
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) return null;
    return url.toString();
}

/**
 * Ein Google-Recht in Kurzform: die volle Scope-URL unter `https://www.googleapis.com/auth/` verliert das Praefix
 * (`…/auth/drive.file` -> `drive.file`). `openid`, `email` und `profile` haben keine solche Form und bleiben.
 */
function kurzesRecht(raw: string): string {
    const value = raw.trim().toLowerCase();
    return value.startsWith(GOOGLE_SCOPE_PREFIX) ? value.slice(GOOGLE_SCOPE_PREFIX.length) : value;
}

/**
 * Eine Liste von Strings, die nach `normalize` alle passen muessen — sonst der erste, der nicht passt (lieber gar
 * keine Anforderung als eine halbe).
 */
function stringList(raw: unknown, rx: RegExp, normalize: (value: string) => string): { werte: string[] } | { ungueltig: string } {
    if (!Array.isArray(raw)) return { ungueltig: 'keine Liste' };
    const werte: string[] = [];
    for (const item of raw) {
        if (typeof item !== 'string') return { ungueltig: String(item) };
        const value = normalize(item);
        if (!rx.test(value)) return { ungueltig: JSON.stringify(item) };
        if (!werte.includes(value)) werte.push(value);
    }
    return { werte };
}
