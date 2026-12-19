/**
 * ~~~ A PACK THAT BRINGS ITS OWN TOOLS ~~~
 *
 * Plugin-Schnittstelle (0.3.7, Teil 7): ein Base-Dog-Paket bringt ausser seinen Dogs auch MCP-Werkzeuge, REST-Routen,
 * einen System-Kennel und eine Ablage fuer Kennel-Laeufe mit. Den Kurzweg (0.3.7) gibt es seit 0.3.8 nicht mehr: ein
 * Server haengt keine Pfade ausserhalb von `/api/<name>` und `/k/` mehr ein, auch wenn ein aelteres Paket ihn liefert. Es haengt als `static plugin`
 * an einer Base-Dog-Klasse — der Server registriert ein Plugin nur, wenn diese Klasse in den Base-Dogs der geladenen
 * Config steht und aus einem npm-Paket kommt. Ohne den Dog in der Config gibt es nichts davon.
 *
 * Der Server bleibt allgemein: er stellt Anmeldung, Verbindungen, die Freigabe-Tabelle, Same-Origin-Schutz, Rohkoerper
 * fuer Uploads und die Datei-Ausgabe bereit (`IPluginHost`). Alles Dienst-Eigene (Drive-Regeln, Ordner, Tokens,
 * Fehlertexte) lebt im Paket.
 *
 * Nur Typen und Konstanten (Vertrag, Haupteinstieg). Pakete gegen aeltere core-Versionen bauen die Typen strukturell nach.
 */

import type { IVerbindung, VerbindungsArt } from './anmeldung';
import type { IPluginProjekte } from './projekte';

/** Version der Schnittstelle; der Server nimmt nur Plugins mit genau dieser Version. */
export const DOG_PLUGIN_VERSION = 1;

/** Name eines Plugins: zugleich `funktionen.<name>` in `/api/health` (UI) und der Textmarker `<!-- <name> -->`. */
export const DOG_PLUGIN_NAME_RX = /^[a-z][a-z0-9]{1,31}$/;

/** Name eines Werkzeugs (MCP und Actions). */
export const DOG_PLUGIN_WERKZEUG_RX = /^[a-z][a-z0-9_]{2,63}$/;

/** An der Base-Dog-Klasse: `static plugin: IDogPlugin`. */
export interface IDogPlugin {
    readonly version: 1;
    readonly name: string;
    /** Einmal beim Start, mit den Diensten des Servers. */
    erzeuge(host: IPluginHost): IPluginInstanz;
}

/** Eine Zeile der Freigabe-Tabelle (allgemeine Ablage: oeffentliche ID → Datei eines Besitzers). */
export interface PluginFreigabeZeile {
    publicId: string;
    ownerId: string;
    driveFileId: string;
    name: string;
    mimeType: string;
    size: number;
    etag: string | null;
    driveOeffentlich: boolean;
    kontoMail: string | null;
    createdAt: Date;
}

export interface PluginFreigabeDaten {
    name: string;
    mimeType: string;
    size: number;
    etag: string | null;
}

/** Die Freigabe-Tabelle des Servers (DateiFreigaben). */
export interface IPluginFreigaben {
    finde(publicId: string): Promise<PluginFreigabeZeile | null>;
    vonBesitzer(ownerId: string, driveFileIds?: readonly string[]): Promise<Map<string, PluginFreigabeZeile>>;
    freigeben(
        ownerId: string,
        driveFileId: string,
        daten: PluginFreigabeDaten & { driveOeffentlich?: boolean; kontoMail?: string | null },
    ): Promise<PluginFreigabeZeile>;
    aktualisiere(ownerId: string, driveFileId: string, daten: PluginFreigabeDaten): Promise<void>;
    entziehe(ownerId: string, driveFileId: string): Promise<string | null>;
    vermerkeDriveOeffentlich(ownerId: string, driveFileId: string): Promise<boolean>;
    hatZeile(ownerId: string, driveFileId: string): Promise<boolean>;
    /** Zeilen ohne `driveOeffentlich` (Altbestand), fuer die Heilung beim Start. */
    ohneOeffentlich(limit: number): Promise<PluginFreigabeZeile[]>;
    vergissNutzer(ownerId: string): Promise<number>;
    vergiss(publicId: string): Promise<void>;
}

/** Status einer Verbindung, wie der Server ihn kennt — nie ein Token. */
export interface PluginVerbindungsStatus {
    readonly kontoMail: string | null;
    readonly verbundenSeit: string | null;
    readonly laeuftVoraussichtlichAb: string | null;
    /** Ablauf in weniger als 24 h. */
    readonly hinweisFaellig: boolean;
    readonly ungueltig: boolean;
}

/**
 * Fehler des Hosts, wenn keine Verbindung geht (`keine_verbindung`, `verbindung_abgelaufen`, `rechte_fehlen`, …).
 * Erkannt an `name === 'VerbindungsFehler'`; `verbinden` = der Nutzer muss (neu) verbinden.
 */
export interface PluginVerbindungsFehler extends Error {
    readonly name: 'VerbindungsFehler';
    readonly code: string;
    readonly status?: number;
}

/**
 * Ein Speicher, der nur einem Plugin gehoert (0.3.9): JSON-Werte unter festen Schluesseln, serverseitig in der Ablage des
 * Servers unter `user:<id>:plugin:<name>:` (`speicher(nutzerId)`) bzw. `plugin:<name>:` (`speicherGlobal()`). Dog-Code
 * (`jsonStore`) erreicht diese Schluessel nie. Kein Lesen-Aendern-Schreiben als Einheit: wer gleichzeitig schreibt, legt je
 * Eintrag einen eigenen Schluessel an. Klartext: Zugangswerte gehoeren nicht hierher, sondern in den Key-Store.
 */
export interface IPluginSpeicher {
    /** Der Wert oder `undefined`. */
    get(schluessel: string): Promise<unknown>;
    /** Wirft bei ungueltigem Schluessel oder einem Wert ueber `PLUGIN_SPEICHER_WERT_MAX` Bytes (JSON). */
    set(schluessel: string, wert: unknown): Promise<void>;
    /** true, wenn es den Schluessel gab — von gleichzeitigen Aufrufen bekommt genau einer true (Einmal-Codes). */
    delete(schluessel: string): Promise<boolean>;
    /** Schluessel mit diesem Praefix, aufsteigend sortiert, hoechstens `grenze` (Standard und Hoechstwert `PLUGIN_SPEICHER_LISTE_MAX`). */
    liste(praefix: string, grenze?: number): Promise<string[]>;
    /** Loescht alles in diesem Speicher; liefert die Anzahl. */
    leere(): Promise<number>;
}

/** Ein Schluessel im Plugin-Speicher (0.3.9). */
export const PLUGIN_SPEICHER_SCHLUESSEL_RX = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,199}$/;
/** Groesster Wert im Plugin-Speicher in Bytes (JSON, 0.3.9). */
export const PLUGIN_SPEICHER_WERT_MAX = 64 * 1024;
/** Hoechstens so viele Schluessel liefert `liste` (0.3.9). */
export const PLUGIN_SPEICHER_LISTE_MAX = 500;

/** Was der Server einem Plugin gibt. */
export interface IPluginHost {
    /** `https://host` (ohne `/`), wie fuer Links nach aussen. */
    basis(): string;
    /** Pfad der Verbinden-Seite (an `basis()` haengen). */
    readonly verbindenPfad: string;
    /**
     * Die eigene, schreibfaehige Verbindung des angemeldeten Nutzers (fuer Werkzeuge und Routen, nie fuer andere). Wirft
     * einen `PluginVerbindungsFehler`, wenn sie fehlt, abgelaufen ist oder ein Recht fehlt.
     */
    verbindung(nutzerId: string, art: VerbindungsArt, rechte: readonly string[]): Promise<IVerbindung>;
    verbindungsStatus(nutzerId: string, art: VerbindungsArt): Promise<PluginVerbindungsStatus | null>;
    readonly freigaben: IPluginFreigaben;
    /** `fetch` nach aussen ohne Cookies (in Tests ersetzbar) — fuer oeffentliche Wege ohne Verbindung. */
    readonly fetch: typeof fetch;
    log(stufe: 'info' | 'warn', text: string): void;
    now(): number;
    /**
     * Die Grenzen, die ein Nutzer fuer Dateien in seinem Konto eingestellt hat (0.3.8) — z. B. die groesste Datei, die in
     * sein Drive hochgeladen werden darf. Hoechstens die Grenze des Servers. Optional: fehlt die Methode (aelterer
     * Server), gilt die Grenze des Pakets.
     */
    dateiGrenzen?(nutzerId: string): Promise<PluginDateiGrenzen>;
    /**
     * Teil 5 (0.3.8): ist dieser Nutzer Besitzer des Kennels (Lineage-ID)? Fuer das Ablegen in den Kennel-Ordner — nur der
     * Besitzer legt dort ab. Optional: fehlt die Methode, gibt es kein Ablegen in Kennel-Ordner.
     */
    istKennelBesitzer?(nutzerId: string, kennelId: string): Promise<boolean>;
    /**
     * 0.3.9: der eigene Speicher dieses Plugins fuer einen Nutzer (`user:<id>:plugin:<name>:`). Wirft fuer eine ungueltige
     * Nutzer-ID. Optional: fehlt die Methode (aelterer Server), hat das Plugin keinen Speicher.
     */
    speicher?(nutzerId: string): IPluginSpeicher;
    /** 0.3.9: der Speicher dieses Plugins ohne Nutzer (`plugin:<name>:`), z. B. fuer Zuordnungen wie hookId → Nutzer. */
    speicherGlobal?(): IPluginSpeicher;
    /**
     * 0.3.9: der Klartext des eigenen Schluessels dieses Nutzers unter einem Alias, den ein Base-Dog aus dem Paket dieses
     * Plugins in `static anmeldung` deklariert (ohne `alias`: der einzige solche Alias) — nur serverseitig, nur fuer
     * Routen und Werkzeuge des Plugins. Nie ein Schluessel eines anderen Nutzers, nie ein Besucher-Schluessel. null, wenn
     * es keinen gibt, der Key-Store aus ist oder der Alias nicht diesem Plugin gehoert. Der Wert gehoert in keine Antwort,
     * kein Log und keinen Speicher. Optional (aelterer Server).
     */
    schluessel?(nutzerId: string, alias?: string): Promise<string | null>;
    /**
     * 0.3.10: die Projekt-Verwaltung (anlegen, einstellen, binden, loeschen) — nur das Plugin `projekt` bekommt sie, nie ein
     * anderes. Verwaltung, keine Inhalte: Knoten und Ereignisse liest und schreibt nur ein Kennel-Lauf. Optional (aelterer
     * Server).
     */
    readonly projekte?: IPluginProjekte;
}

/** Die Datei-Grenzen eines Nutzers (0.3.8). */
export interface PluginDateiGrenzen {
    /** Groesste Datei in Bytes, die in sein Drive geschrieben (und von dort ausgeliefert) wird. */
    readonly maxDateiBytes: number;
}

/** Eine Anfrage an eine Plugin-Route. */
export interface PluginAnfrage {
    readonly params: Readonly<Record<string, string>>;
    readonly query: Readonly<Record<string, string>>;
    /** JSON-Koerper (nicht bei `roh`). */
    readonly body: unknown;
    /** Angemeldeter Nutzer (Sitzung, OAuth oder Token); null bei `anmeldung: 'frei'` ohne Anmeldung. */
    readonly nutzerId: string | null;
    /** Der rohe Koerper (nur bei `roh: true`), einmal lesbar. */
    readonly roh: AsyncIterable<Uint8Array> | null;
    kopf(name: string): string | undefined;
    readonly signal: AbortSignal;
    /**
     * 0.3.9: die Quelle der Anfrage, wie der Server sie bestimmt (Client-Adresse hinter den vertrauten Proxys, IPv6
     * zusammengefasst) — nur als Schluessel fuer Drosseln, nie anzeigen oder speichern. Fehlt bei aelteren Servern.
     */
    readonly quelle?: string;
}

export interface PluginAntwort {
    readonly status: number;
    readonly json: unknown;
    readonly kopf?: Readonly<Record<string, string>>;
    /**
     * 0.3.9: statt JSON eine Seite oder ein Skript des Plugins (z. B. eine Einrichtungsseite). Typ und eine strenge CSP setzt
     * der Server (nur eigene Skripte, Styles und Verbindungen vom selben Origin; keine fremden Inhalte, kein Einbetten);
     * `json` wird dann nicht gesendet. Inline-Skripte laufen unter dieser CSP nicht — Skripte kommen ueber eine eigene Route.
     */
    readonly seite?: PluginSeite;
}

/** Eine Seite oder ein Skript eines Plugins (0.3.9), hoechstens 256 KB. */
export interface PluginSeite {
    readonly art: 'html' | 'javascript' | 'css';
    readonly inhalt: string;
}

export interface PluginRoute {
    readonly methode: 'GET' | 'POST' | 'PUT' | 'DELETE';
    /** Unter `/api/<plugin.name>`: `''`, `/:id/freigabe`, … (Express-Muster, nur `:param`). */
    readonly pfad: string;
    /** `pflicht`: ohne angemeldeten Nutzer 401 (der Server prueft); `frei`: das Plugin prueft selbst (z. B. Upload-Token). */
    readonly anmeldung: 'pflicht' | 'frei';
    /** Rohkoerper statt JSON (Upload); der Server parst ihn nicht und leert ihn, wenn die Antwort vorher kommt. */
    readonly roh?: boolean;
    /**
     * 0.3.9, nur mit `pflicht`: nur die Browser-Sitzung (oder der lokale Modus), kein Bearer- oder Personal-Token — fuer Routen,
     * die dauerhaften Zugang schaffen (Chat binden) oder auf Kosten des Nutzers praegen (Kurzzeit-Tokens). Sonst 403.
     */
    readonly nurSitzung?: boolean;
    behandle(anfrage: PluginAnfrage): Promise<PluginAntwort>;
}

export type PluginWerkzeugErgebnis = { readonly ok: true; readonly daten: unknown } | { readonly ok: false; readonly fehler: string };

/** Ein MCP-Werkzeug (auch in `/actions/openapi.json`). */
export interface PluginWerkzeug {
    readonly name: string;
    readonly description: string;
    /** JSON Schema (object). */
    readonly inputSchema: Readonly<Record<string, unknown>>;
    /** `nutzerId` null = nicht angemeldet; das Werkzeug antwortet dann selbst mit einem Fehler. */
    behandle(args: Readonly<Record<string, unknown>>, aufrufer: { readonly nutzerId: string | null }): Promise<PluginWerkzeugErgebnis>;
}

/**
 * @deprecated Seit 0.3.8 ohne Wirkung: Der Server montiert keine Kurzwege mehr (`/f/` entfaellt). Bleibt nur als Typ,
 * damit 0.3.x keine Export-Flaeche verliert; wird mit dem naechsten Major-Sprung entfernt.
 */
export interface PluginKurzweg {
    readonly praefix: string;
    readonly idMuster: RegExp;
    ziel(id: string): string;
}

/** Ein Kennel, den der Server beim Start ohne Besitzer anlegt (system_owned), wenn er fehlt. */
export interface PluginSystemKennel {
    readonly id: string;
    readonly name: string;
    readonly beschreibung: string;
    /** Base-Dogs (`base:<Klasse>`), der erste ist der Lead. */
    readonly dogIds: readonly string[];
}

/** Eine Datei, die ein Kennel-Lauf ablegt. */
export interface AblageDatei {
    readonly name: string;
    readonly mimeType: string;
    readonly inhalt: Uint8Array;
}

/** In wessen Drive eine Ablage schreibt (0.3.7). */
export interface AblageZiel {
    readonly nutzerId: string;
}

export interface AblageErgebnis {
    readonly name: string;
    readonly groesse: number;
    /** Eine Datei gleichen Namens im Kennel-Ordner wurde ueberschrieben. */
    readonly ueberschrieben: boolean;
}

/**
 * Die Ablage fuer Kennel-Laeufe: der Server prueft Stufe, Freigabe, Tageslimit und Groesse und protokolliert; das
 * Plugin schreibt mit der gegebenen Verbindung in den Unterordner des Kennels — nur Neu-Anlegen und Ueberschreiben
 * eigener Dateien dieses Ordners, nie Loeschen, nie Freigeben.
 */
export interface PluginAblage {
    readonly art: VerbindungsArt;
    readonly rechte: readonly string[];
    /**
     * `ziel.nutzerId` = in wessen Drive geschrieben wird; das Plugin ueberschreibt nie eine Datei, die dieser Nutzer
     * freigegeben hat (Freigabe-Tabelle), auch wenn ein Marker fehlt. Ohne `ziel` ueberschreibt es nichts.
     */
    schreibe(verbindung: IVerbindung, kennelId: string, datei: AblageDatei, ziel?: AblageZiel): Promise<AblageErgebnis>;
}

/** Was ein Plugin dem Server gibt. Alles optional. */
export interface IPluginInstanz {
    readonly werkzeuge?: readonly PluginWerkzeug[];
    readonly routen?: readonly PluginRoute[];
    readonly systemKennel?: PluginSystemKennel;
    readonly ablage?: PluginAblage;
    /** Nach dem Start (z. B. Heilung von Altbestand); Fehler werden nur protokolliert. */
    start?(): Promise<void>;
    /** Konto geloescht. */
    vergissNutzer?(nutzerId: string): Promise<void>;
}
