/**
 * ~~~ THE LEASH EACH BASE-HOUND WEARS FOR ONE HUNT ~~~
 *
 * Laufzeit-Seite der Anmeldung (0.3.4): der Kontext, den KennelRun je Lauf an Base-Dogs reicht, die
 * `setLaufKontext` tragen, und der Nutzer-Namensraum im Cache persoenlicher Base-Dogs.
 *
 * Der Core kennt keine Tokens. Die Verbindungen liefert der Server als `IVerbindungsAnbieter` ueber die
 * Lauf-Optionen (`KennelRun.setBaseDogLaufOptionen`); der Core reicht nur die Anfrage des Dogs weiter und
 * merkt sich, dass der Lauf persoenlich wurde. Dog-Code in der Sandbox (SerializedDog) sieht davon nichts.
 *
 * 0.3.6: API-Schluessel kommen auf demselben Weg (`ISchluesselAnbieter` in den Lauf-Optionen, `kontext.schluessel`).
 * Der Core prueft nur, dass die Klasse den Alias verlangt, und reicht ihre Domains weiter; welcher Schluessel es
 * wird und alle Sperren (Domains, https, private Netze, Tageslimit) liegen im Server.
 */

import type { ICacheHandler } from './cache/ICacheHandler';
import type { ITileFeatureCache } from './cache/tiling/ITileFeatureCache';
import {
    anmeldungenOf,
    pruefeVerbindungsLuecke,
    verlangteDomains,
    verlangteRechte,
    verlangtVerbindung,
    type IBaseDogLaufKontext,
    type IKennelAblage,
    type ISchluessel,
    type LaufFreigabe,
    type IVerbindung,
    type VerbindungsArt,
    type VerbindungsLuecke,
} from './anmeldung';
import type { IProjektLauf, IProjektLaufAnbieter, ProjektAnfrageAnAnbieter, ProjektFehler } from './projekte';

/** Was der Core beim Server anfragt (0.3.6): ein Schluessel unter diesem Alias, fuer diese Domains, fuer diesen Dog. */
export interface SchluesselAnfrageAnAnbieter {
    readonly alias: string;
    /** Die Domains aus `static anmeldung` des Dogs fuer diesen Alias (vereinigt) — nie leer. */
    readonly domains: readonly string[];
    /** Der Name des Base-Dogs (fuer Log und Fehlermeldung). */
    readonly dog: string;
    /**
     * 0.3.9: die Klasse des Dogs — fuer die Paketpruefung des Servers: einen Alias, den ein Plugin-Paket deklariert, bekommt
     * nur eine Klasse aus diesem Paket.
     */
    readonly klasse?: unknown;
}

/**
 * Der Anbieter der API-Schluessel fuer GENAU einen Lauf (0.3.6), vom Server gebaut. Er kennt den Ausfuehrenden und den
 * Kennel und entscheidet die Reihenfolge (eigener Schluessel, dann der fuer Besucher freigegebene des Besitzers). Der
 * Core fragt ihn nur fuer Klassen, die den Alias in `static anmeldung` verlangen, und auch fuer anonyme Laeufe.
 */
export interface ISchluesselAnbieter {
    schluessel(anfrage: SchluesselAnfrageAnAnbieter): Promise<ISchluessel | null>;
}

/** Was der Core beim Server anfragt: diese Art, mindestens diese Rechte, fuer diesen Dog. */
export interface VerbindungsAnfrageAnAnbieter {
    readonly art: VerbindungsArt;
    /** Die Rechte aus `static anmeldung` des Dogs (vereinigt) — der Server gibt null, wenn eins fehlt. */
    readonly rechte: readonly string[];
    /** Der Name des Base-Dogs (fuer Log und Fehlermeldung). */
    readonly dog: string;
}

/**
 * Der Anbieter der Verbindungen fuer GENAU einen Lauf und GENAU einen ausfuehrenden Nutzer — vom Server
 * gebaut. Kein Rueckgriff auf andere Nutzer (auch nicht auf den Kennel-Besitzer): wer keine eigene
 * Verbindung hat, bekommt null.
 */
export interface IVerbindungsAnbieter {
    verbindung(anfrage: VerbindungsAnfrageAnAnbieter): Promise<IVerbindung | null>;
    /**
     * Gibt der Server in diesem Lauf ueberhaupt Verbindungen her (Kennel, fremde Dogs, Nutzer)? Der Core fragt es,
     * nachdem der Kennel gefuellt ist, und haengt daran den Cache-Namensraum persoenlicher Base-Dogs: nur mit Freigabe
     * `nutzer:<id>:`, sonst `anonym:`. So liefert ein Cache-Treffer in einem fremden Kennel nie, was der Dog in einem
     * eigenen Lauf mit der Verbindung abgelegt hat. Fehlt die Methode, gilt: keine Freigabe (keine Verbindung, kein
     * Nutzer-Namensraum).
     */
    freigegeben?(): boolean;
    /**
     * 0.3.8 (Teil 5): gibt der Server in diesem Lauf NUR die Kennel-Ordner-Verbindung her (keine volle)? Dann bekommen
     * persoenliche Base-Dogs den eigenen Namensraum `ordner:<id>:` statt `nutzer:<id>:` — was ein Dog mit der vollen
     * Verbindung abgelegt hat (etwa die ganze Drive-Liste), kommt so nie in einem Lauf an, der nur den Ordner lesen darf
     * (gemischter Kennel). Fehlt die Methode: nein.
     */
    nurOrdner?(): boolean;
    /**
     * Warum es in diesem Lauf keine Verbindung gibt (0.3.8), oder null. Der Core fragt nur fuer Klassen, die die Art
     * verlangen, und nur fuer angemeldete Ausfuehrende. Der Server entscheidet, was er nennt (nie Fremden, ob der
     * Ausfuehrende verbunden ist). Fehlt die Methode, nennt der Core keinen Grund.
     */
    luecke?(anfrage: VerbindungsAnfrageAnAnbieter): Promise<VerbindungsLuecke | null>;
    /**
     * Teil 5 (0.3.8): die auf den Kennel-Ordner beschraenkte Lese-Verbindung (Drive des Kennel-Besitzers), oder null. Der
     * Server entscheidet, wer sie bekommt, und prueft jeden Aufruf. Fehlt die Methode: keine.
     */
    kennelVerbindung?(anfrage: VerbindungsAnfrageAnAnbieter): Promise<IVerbindung | null>;
}

/** Was der Core beim Server anfragt (0.3.7): eine Freigabe fuer diesen Dog; `klasse` fuer die Paketpruefung. */
export interface FreigabeAnfrageAnAnbieter {
    readonly publicId: string;
    readonly dog: string;
    readonly klasse: unknown;
}

/** Die Freigabe-Tabelle fuer GENAU einen Lauf (0.3.7), vom Server gebaut. */
export interface IFreigabenAnbieter {
    freigabe(anfrage: FreigabeAnfrageAnAnbieter): Promise<LaufFreigabe | null>;
    /**
     * 0.3.8 (Teil 8): ein Dog liefert eine Drive-Datei ueber ihre ID aus (`/k/datei?link=`). Der Server schlaegt die ID in
     * seiner Freigabe-Tabelle nach und zaehlt den Abruf dann gegen die Grenzen ihres Besitzers. Der Dog erfaehrt nichts
     * (kein Rueckgabewert). Fehlt die Methode: nichts.
     */
    driveDatei?(anfrage: DriveDateiAnfrageAnAnbieter): Promise<void>;
}

/** Was der Core beim Server meldet (0.3.8): eine Drive-ID, die dieser Dog ausliefert; `klasse` fuer die Paketpruefung. */
export interface DriveDateiAnfrageAnAnbieter {
    readonly driveFileId: string;
    readonly dog: string;
    readonly klasse: unknown;
}

/** Was der Core beim Server anfragt (0.3.7): die Ablage fuer diesen Dog, mit den Rechten aus `static anmeldung`. */
export interface AblageAnfrageAnAnbieter {
    readonly dog: string;
    readonly klasse: unknown;
    readonly rechte: readonly string[];
}

/**
 * Die Ablage fuer GENAU einen Lauf (0.3.7), vom Server gebaut: er kennt Ausfuehrenden, Kennel, Besitzer, Stufe und
 * Freigabe und entscheidet, ob und wohin geschrieben wird.
 */
export interface IAblageAnbieter {
    ablage(anfrage: AblageAnfrageAnAnbieter): Promise<IKennelAblage | null>;
    /** Warum es keine Ablage gibt (0.3.8), oder null. Fehlt die Methode, nennt der Core keinen Grund. */
    luecke?(anfrage: AblageAnfrageAnAnbieter): Promise<VerbindungsLuecke | null>;
}

/** Die Lauf-Optionen fuer Base-Dogs, vom Server je Lauf gesetzt. */
export interface BaseDogLaufOptionen {
    /** Verbindungen des ausfuehrenden Nutzers. Fehlt er (oder ist null), bekommt jeder Dog null. */
    verbindungen?: IVerbindungsAnbieter | null;
    /** API-Schluessel fuer diesen Lauf (0.3.6). Fehlt er (oder ist null), bekommt jeder Dog `schluessel() === null`. */
    schluessel?: ISchluesselAnbieter | null;
    /** Rohe Query-Werte (0.3.7), Gross/Klein wie gesendet, fuer `kontext.rohParameter`. */
    rohQuery?: Readonly<Record<string, string>> | null;
    /** Freigabe-Tabelle fuer diesen Lauf (0.3.7). Fehlt er, bekommt jeder Dog `freigabe() === null`. */
    freigaben?: IFreigabenAnbieter | null;
    /** Ablage fuer diesen Lauf (0.3.7). Fehlt er, bekommt jeder Dog `ablage() === null`. */
    ablage?: IAblageAnbieter | null;
    /** Projekt fuer diesen Lauf (0.3.10). Fehlt er (oder ist null), bekommt jeder Dog `projekt() === null`. */
    projekt?: IProjektLaufAnbieter | null;
    /**
     * Gerufen, sobald ein Dog eine Nutzer-Verbindung bekommen hat — mit dem Grund (`verbindung:google`).
     * Der Server legt ein solches Ergebnis dann nicht im geteilten Ergebnis-Cache ab.
     */
    beiPersoenlich?: (grund: string) => void;
    /**
     * 0.3.9: die Regel des Laufs fuer `kontext.eigenerLauf()` — null, wenn der Lauf als eigener des Ausfuehrenden gilt
     * (Kennel in seiner Hand, bestaetigt, keine fremden Dogs), sonst der Grund. Erst nach dem Fuellen gefragt. Fehlt sie,
     * antwortet der Kontext angemeldeten Laeufen `nicht_verfuegbar`.
     */
    eigenerLauf?: () => unknown;
}

/** Hat dieser Base-Dog eine Nutzer-Verbindung angemeldet? Dann ist sein Ergebnis und sein Cache persoenlich. */
export function istPersoenlicherBaseDog(dog: unknown): boolean {
    return anmeldungenOf(dog).some((a) => a.art === 'google');
}

/**
 * Der gemeinsame Zustand eines Laufs: wer ausfuehrt, wer die Verbindungen liefert, ob der Lauf persoenlich
 * wurde. Je `fillKennel` neu; jeder Dog bekommt daraus seinen eigenen Kontext (`kontextFuer`).
 */
export class BaseDogLauf {
    private readonly gruende = new Set<string>();
    // Echt privat (#): ein Base-Dog erreicht ueber seinen Kontext weder den Lauf noch die Anbieter — sonst kaeme er an
    // Aliase und Verbindungen vorbei an seiner `static anmeldung`.
    readonly #optionen: BaseDogLaufOptionen;

    constructor(
        readonly nutzerId: string | null,
        optionen: BaseDogLaufOptionen = {},
    ) {
        this.#optionen = optionen;
    }

    /** Die Gruende, aus denen der Lauf persoenlich wurde (leer = nicht persoenlich). */
    get persoenlicheNutzungen(): readonly string[] {
        return [...this.gruende];
    }

    get persoenlich(): boolean {
        return this.gruende.size > 0;
    }

    /**
     * Der Cache-Namensraum persoenlicher Base-Dogs in diesem Lauf: `nutzer:<id>:` nur, wenn ein Nutzer ausfuehrt und der
     * Server Verbindungen freigibt; sonst `anonym:` (ohne Verbindung sieht der Dog nichts Persoenliches). Erst nach dem
     * Fuellen fragen — dann kennt der Server alle Dogs des Laufs.
     */
    cacheNamensraum(): string {
        if (!this.nutzerId) return 'anonym:';
        const anbieter = this.#optionen.verbindungen;
        if (anbieter?.freigegeben?.() === true) return `nutzer:${encodeURIComponent(this.nutzerId)}:`;
        if (anbieter?.nurOrdner?.() === true) return `ordner:${encodeURIComponent(this.nutzerId)}:`;
        return 'anonym:';
    }

    /** Ein persoenlicher Cache-Namensraum wurde benutzt: das Ergebnis haengt am Nutzer. */
    nutzerCacheBenutzt(): void {
        this.markierePersoenlich('cache:nutzer');
    }

    /** Der Kontext fuer einen Dog dieses Laufs. */
    kontextFuer(dog: { readonly name: string }): IBaseDogLaufKontext {
        return new BaseDogLaufKontext(this, dog);
    }

    /** Fuer BaseDogLaufKontext: die Verbindung anfragen und den Lauf bei Erfolg persoenlich machen. */
    async verbindungFuer(dog: { readonly name: string }, art: VerbindungsArt): Promise<IVerbindung | null> {
        if (!this.nutzerId) return null;
        if (!verlangtVerbindung(dog, art)) return null;
        const anbieter = this.#optionen.verbindungen;
        if (!anbieter || anbieter.freigegeben?.() !== true) return null;
        const verbindung = await anbieter.verbindung({ art, rechte: verlangteRechte(dog, art), dog: dog.name });
        if (!verbindung) return null;
        this.markierePersoenlich(`verbindung:${art}`);
        return verbindung;
    }

    /**
     * Fuer BaseDogLaufKontext (0.3.6): einen Schluessel anfragen — nur fuer einen Alias, den die Klasse verlangt, mit
     * ihren Domains. Auch anonym: ob es fuer Besucher einen Schluessel gibt, entscheidet der Server. Ein Schluessel
     * macht den Lauf nicht persoenlich (die Antworten der Dienste haengen nicht am Nutzer).
     */
    async schluesselFuer(dog: { readonly name: string }, alias: string): Promise<ISchluessel | null> {
        if (typeof alias !== 'string') return null;
        const domains = verlangteDomains(dog, alias);
        if (domains.length === 0) return null;
        const anbieter = this.#optionen.schluessel;
        if (!anbieter) return null;
        return anbieter.schluessel({ alias, domains, dog: dog.name, klasse: (dog as { constructor?: unknown }).constructor });
    }

    /** Fuer BaseDogLaufKontext (0.3.7): der rohe Query-Wert. */
    rohParameter(name: string): string | null {
        const roh = this.#optionen.rohQuery;
        if (!roh || typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(roh, name)) return null;
        const wert = roh[name];
        return typeof wert === 'string' ? wert : null;
    }

    /** Fuer BaseDogLaufKontext (0.3.7): eine Freigabe nachschlagen (der Server prueft das Paket der Klasse). */
    /** Fuer BaseDogLaufKontext (0.3.8): eine ausgelieferte Drive-ID melden (der Server prueft das Paket der Klasse). */
    async driveDateiFuer(dog: { readonly name: string }, driveFileId: string): Promise<void> {
        if (typeof driveFileId !== 'string' || driveFileId.length === 0 || driveFileId.length > 200) return;
        const anbieter = this.#optionen.freigaben;
        if (!anbieter || typeof anbieter.driveDatei !== 'function') return;
        await anbieter.driveDatei({ driveFileId, dog: dog.name, klasse: (dog as { constructor?: unknown }).constructor });
    }

    async freigabeFuer(dog: { readonly name: string }, publicId: string): Promise<LaufFreigabe | null> {
        if (typeof publicId !== 'string' || publicId.length === 0 || publicId.length > 200) return null;
        const anbieter = this.#optionen.freigaben;
        if (!anbieter) return null;
        return anbieter.freigabe({ publicId, dog: dog.name, klasse: (dog as { constructor?: unknown }).constructor });
    }

    /**
     * Fuer BaseDogLaufKontext (0.3.7): die Ablage anfragen — nur fuer Klassen mit Google-Anmeldung, auch anonym (ob
     * Besucher schreiben duerfen, entscheidet der Server). Eine Ablage macht den Lauf persoenlich: sonst kaeme ein
     * Treffer aus dem Ergebnis-Cache ohne den Schreibvorgang zurueck.
     */
    async ablageFuer(dog: { readonly name: string }): Promise<IKennelAblage | null> {
        if (!verlangtVerbindung(dog, 'google')) return null;
        const anbieter = this.#optionen.ablage;
        if (!anbieter) return null;
        const ablage = await anbieter.ablage({
            dog: dog.name,
            klasse: (dog as { constructor?: unknown }).constructor,
            rechte: verlangteRechte(dog, 'google'),
        });
        if (!ablage) return null;
        this.markierePersoenlich('ablage:google');
        return ablage;
    }

    /**
     * Fuer BaseDogLaufKontext (Teil 5, 0.3.8): die Kennel-Ordner-Verbindung. Nur fuer Klassen, die die Art verlangen, nur
     * fuer angemeldete Ausfuehrende. Bekommt ein Dog sie, ist der Lauf persoenlich.
     */
    async kennelVerbindungFuer(dog: { readonly name: string }, art: VerbindungsArt): Promise<IVerbindung | null> {
        if (!this.nutzerId || !verlangtVerbindung(dog, art)) return null;
        const anbieter = this.#optionen.verbindungen;
        if (!anbieter || typeof anbieter.kennelVerbindung !== 'function') return null;
        const verbindung = await anbieter.kennelVerbindung({ art, rechte: verlangteRechte(dog, art), dog: dog.name });
        if (!verbindung) return null;
        this.markierePersoenlich(`kennelverbindung:${art}`);
        return verbindung;
    }

    /**
     * Fuer BaseDogLaufKontext (0.3.8): warum `verbindungFuer` null ist. Anonym nennt der Core selbst; sonst fragt er den
     * Anbieter und prueft dessen Antwort (`pruefeVerbindungsLuecke`). Ein Grund ausser `anonym` haengt am Ausfuehrenden
     * und macht den Lauf persoenlich — ein geteiltes Ergebnis truege sonst den Stand eines anderen Nutzers.
     */
    async verbindungsLueckeFuer(dog: { readonly name: string }, art: VerbindungsArt): Promise<VerbindungsLuecke | null> {
        if (!verlangtVerbindung(dog, art)) return null;
        if (!this.nutzerId) return Object.freeze({ grund: 'anonym' as const });
        const anbieter = this.#optionen.verbindungen;
        if (!anbieter) return this.persoenlicheLuecke({ grund: 'nicht_verfuegbar' }, art);
        if (typeof anbieter.luecke !== 'function') return null;
        const luecke = pruefeVerbindungsLuecke(await anbieter.luecke({ art, rechte: verlangteRechte(dog, art), dog: dog.name }));
        return luecke ? this.persoenlicheLuecke(luecke, art) : null;
    }

    /** Fuer BaseDogLaufKontext (0.3.8): warum `ablageFuer` null ist (auch anonym fragt den Anbieter — Besucher-Ablage). */
    async ablageLueckeFuer(dog: { readonly name: string }): Promise<VerbindungsLuecke | null> {
        if (!verlangtVerbindung(dog, 'google')) return null;
        const anbieter = this.#optionen.ablage;
        if (!anbieter) return this.nutzerId ? this.persoenlicheLuecke({ grund: 'nicht_verfuegbar' }, 'google') : null;
        if (typeof anbieter.luecke !== 'function') return null;
        const luecke = pruefeVerbindungsLuecke(
            await anbieter.luecke({
                dog: dog.name,
                klasse: (dog as { constructor?: unknown }).constructor,
                rechte: verlangteRechte(dog, 'google'),
            }),
        );
        return luecke ? this.persoenlicheLuecke(luecke, 'google') : null;
    }

    /**
     * Fuer BaseDogLaufKontext (0.3.9): gilt der Lauf als eigener des Ausfuehrenden? Anonym nennt der Core selbst; ohne
     * Regel des Servers `nicht_verfuegbar`. Nur die Gruende, die die Regel kennt (fremder_kennel, fremde_dogs,
     * nicht_bestaetigt), samt sauberem Pfad; alles andere gilt als `nicht_verfuegbar` — nie als Erlaubnis.
     */
    eigenerLaufLuecke(): VerbindungsLuecke | null {
        if (!this.nutzerId) return Object.freeze({ grund: 'anonym' as const });
        const regel = this.#optionen.eigenerLauf;
        let roh: unknown;
        try {
            roh = typeof regel === 'function' ? regel() : { grund: 'nicht_verfuegbar' };
        } catch {
            roh = { grund: 'nicht_verfuegbar' };
        }
        // Die Antwort haengt am Ausfuehrenden — auch ein Ja: der Lauf ist persoenlich.
        this.markierePersoenlich('eigenerlauf');
        if (roh === null) return null;
        const geprueft = pruefeVerbindungsLuecke(roh);
        const luecke =
            geprueft && EIGENER_LAUF_GRUENDE.has(geprueft.grund) ? geprueft : Object.freeze({ grund: 'nicht_verfuegbar' as const });
        return Object.freeze({ ...luecke });
    }

    /**
     * Fuer BaseDogLaufKontext (0.3.10): das Projekt dieses Laufs anfragen. Welche Klassen eines bekommen und welcher
     * Kennel gebunden ist, entscheidet der Server. Ein Projekt haengt am Ausfuehrenden (Rolle, Bindung): der Lauf ist
     * persoenlich, sonst kaeme ein geteiltes Ergebnis zurueck.
     */
    async projektFuer(dog: { readonly name: string }): Promise<IProjektLauf | null> {
        const anbieter = this.#optionen.projekt;
        if (!anbieter) return null;
        const projekt = await anbieter.projekt(this.projektAnfrage(dog));
        if (!projekt) return null;
        this.markierePersoenlich('projekt');
        return projekt;
    }

    /** Fuer BaseDogLaufKontext (0.3.10): warum `projektFuer` null ist. Bei angemeldetem Ausfuehrenden macht die Luecke den Lauf persoenlich. */
    async projektLueckeFuer(dog: { readonly name: string }): Promise<{ fehler: ProjektFehler; grund?: string } | null> {
        const anbieter = this.#optionen.projekt;
        if (!anbieter || typeof anbieter.luecke !== 'function') return null;
        const luecke = await anbieter.luecke(this.projektAnfrage(dog));
        if (!luecke) return null;
        if (this.nutzerId) this.markierePersoenlich('projekt:luecke');
        return Object.freeze({ ...luecke });
    }

    private projektAnfrage(dog: { readonly name: string }): ProjektAnfrageAnAnbieter {
        return { dog: dog.name, klasse: (dog as { constructor?: unknown }).constructor };
    }

    private persoenlicheLuecke(luecke: VerbindungsLuecke, art: VerbindungsArt): VerbindungsLuecke {
        if (luecke.grund !== 'anonym') this.markierePersoenlich(`luecke:${art}`);
        return Object.freeze({ ...luecke });
    }

    private markierePersoenlich(grund: string): void {
        const neu = !this.gruende.has(grund);
        this.gruende.add(grund);
        if (neu) this.#optionen.beiPersoenlich?.(grund);
    }
}

/** Die Gruende, die `eigenerLauf()` vom Server annimmt (0.3.9). */
const EIGENER_LAUF_GRUENDE: ReadonlySet<string> = new Set(['fremder_kennel', 'fremde_dogs', 'nicht_bestaetigt', 'nicht_verfuegbar']);

/** Der Kontext eines Dogs: liest den Lauf, fragt je Art hoechstens einmal an. */
class BaseDogLaufKontext implements IBaseDogLaufKontext {
    readonly #anfragen = new Map<VerbindungsArt, Promise<IVerbindung | null>>();
    readonly #kennelAnfragen = new Map<VerbindungsArt, Promise<IVerbindung | null>>();
    readonly #schluesselAnfragen = new Map<string, Promise<ISchluessel | null>>();
    #ablage: Promise<IKennelAblage | null> | null = null;
    #projekt: Promise<IProjektLauf | null> | null = null;
    // Echt privat (#): der Dog haelt diesen Kontext und darf den Lauf dahinter nicht erreichen.
    readonly #lauf: BaseDogLauf;
    readonly #dog: { readonly name: string };

    constructor(lauf: BaseDogLauf, dog: { readonly name: string }) {
        this.#lauf = lauf;
        this.#dog = dog;
    }

    get nutzerId(): string | null {
        return this.#lauf.nutzerId;
    }

    get anonym(): boolean {
        return this.#lauf.nutzerId === null;
    }

    get persoenlich(): boolean {
        return this.#lauf.persoenlich;
    }

    verbindung(art: VerbindungsArt): Promise<IVerbindung | null> {
        let pending = this.#anfragen.get(art);
        if (!pending) {
            pending = this.#lauf.verbindungFuer(this.#dog, art);
            this.#anfragen.set(art, pending);
        }
        return pending;
    }

    /** Je Alias hoechstens eine Anfrage im Lauf; ein Fehler des Anbieters gilt fuer den ganzen Lauf. */
    schluessel(alias: string): Promise<ISchluessel | null> {
        let pending = this.#schluesselAnfragen.get(alias);
        if (!pending) {
            pending = this.#lauf.schluesselFuer(this.#dog, alias);
            this.#schluesselAnfragen.set(alias, pending);
        }
        return pending;
    }

    rohParameter(name: string): string | null {
        return this.#lauf.rohParameter(name);
    }

    freigabe(publicId: string): Promise<LaufFreigabe | null> {
        return this.#lauf.freigabeFuer(this.#dog, publicId);
    }

    driveDateiMelden(driveFileId: string): Promise<void> {
        return this.#lauf.driveDateiFuer(this.#dog, driveFileId);
    }

    /** Hoechstens eine Anfrage je Dog und Lauf. */
    ablage(): Promise<IKennelAblage | null> {
        if (!this.#ablage) this.#ablage = this.#lauf.ablageFuer(this.#dog);
        return this.#ablage;
    }

    /** 0.3.10: hoechstens eine Anfrage je Dog und Lauf. */
    projekt(): Promise<IProjektLauf | null> {
        if (!this.#projekt) this.#projekt = this.#lauf.projektFuer(this.#dog);
        return this.#projekt;
    }

    /** 0.3.10: warum `projekt()` null ist. */
    projektLuecke(): Promise<{ fehler: ProjektFehler; grund?: string } | null> {
        return this.#lauf.projektLueckeFuer(this.#dog);
    }

    /** Teil 5 (0.3.8): hoechstens eine Anfrage je Art und Dog. */
    kennelVerbindung(art: VerbindungsArt): Promise<IVerbindung | null> {
        let pending = this.#kennelAnfragen.get(art);
        if (!pending) {
            pending = this.#lauf.kennelVerbindungFuer(this.#dog, art);
            this.#kennelAnfragen.set(art, pending);
        }
        return pending;
    }

    /** 0.3.8: warum `verbindung(art)` null ist. Fragt erst, wenn der Dog es wissen will — eine Verbindung braucht es nicht. */
    verbindungsLuecke(art: VerbindungsArt): Promise<VerbindungsLuecke | null> {
        return this.#lauf.verbindungsLueckeFuer(this.#dog, art);
    }

    /** 0.3.8: warum `ablage()` null ist. */
    ablageLuecke(): Promise<VerbindungsLuecke | null> {
        return this.#lauf.ablageLueckeFuer(this.#dog);
    }

    /** 0.3.9: gilt der Lauf als eigener des Ausfuehrenden? null = ja, sonst der Grund. */
    eigenerLauf(): Promise<VerbindungsLuecke | null> {
        return Promise.resolve(this.#lauf.eigenerLaufLuecke());
    }

    /** Der Kontext gehoert in keine Ausgabe. */
    toJSON(): string {
        return '[base-dog-lauf]';
    }
}

/**
 * Der Cache eines persoenlichen Base-Dogs: jeder Schluessel bekommt den Namensraum des Laufs vorne dran
 * (`BaseDogLauf.cacheNamensraum`: `nutzer:<id>:` nur mit Freigabe, `ordner:<id>:` mit nur der Kennel-Ordner-Freigabe,
 * sonst `anonym:`). So kann ein Eintrag, den ein
 * Dog mit der Verbindung von A gefuellt hat, nie bei B ankommen — und auch nicht bei A in einem fremden Kennel ohne
 * Freigabe. Jeder Zugriff auf einen Nutzer-Namensraum ruft `beiZugriff` (der Lauf wird persoenlich). Der
 * Tile-Feature-Cache ist ein geteilter Pool ohne Schluessel — den bekommt ein persoenlicher Dog nicht.
 */
export function nutzerCacheHandler(inner: ICacheHandler, scope: string, beiZugriff: () => void = () => undefined): ICacheHandler {
    const persoenlich = scope.startsWith('nutzer:') || scope.startsWith('ordner:');
    const k = (key: string): string => {
        if (persoenlich) beiZugriff();
        return scope + key;
    };
    return {
        get: (key) => inner.get(k(key)),
        set: (key, value, ttlMs) => inner.set(k(key), value, ttlMs),
        has: (key) => inner.has(k(key)),
        getOrFetch: (key, ttlMs, factory) => inner.getOrFetch(k(key), ttlMs, factory),
        invalidate: (key) => inner.invalidate(k(key)),
        invalidateByPrefix: (prefix) => inner.invalidateByPrefix(k(prefix)),
        prune: () => inner.prune(),
        getTileFeatureCache: (): ITileFeatureCache => {
            throw new Error('Persoenliche Base-Dogs bekommen den geteilten Tile-Feature-Cache nicht.');
        },
    };
}
