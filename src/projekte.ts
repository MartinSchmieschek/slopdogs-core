/**
 * ~~~ THE PACK'S WORK, TOLD IN TYPES ~~~
 *
 * Projekt-Vertrag (0.3.10): nur Typen und Konstanten. Ein Projekt ist eine eigene Einheit des Servers mit beliebig
 * vielen Bindungen an Kennels; Inhalte (Knoten, Ereignisse) liest und schreibt nur ein Kennel-Lauf ueber den
 * Projekt-Dog. Der Core kennt keine Tabellen und keine Rechte: der Server baut je Lauf ein `IProjektLauf` und prueft
 * alles selbst (Laufregel, Bindungsart, Rolle, Uebergang). Verwaltung (anlegen, binden, loeschen) gibt es nur ueber
 * `IPluginProjekte` fuer das Plugin `projekt`.
 */

/** Auf welchem Weg ein Lauf angestossen wurde (vom Server je Eingang gesetzt, nie aus dem Body). */
export type ProjektWeg = 'mcp' | 'bearer' | 'sitzung' | 'anonym' | 'shell' | 'lauscher';

/** Rolle eines Nutzers im Projekt oder in einem Lauf. */
export type ProjektRolle = 'besitzer' | 'editor' | 'leser' | 'anonym';

/** Wie ein Kennel ans Projekt gebunden ist. */
/** `gemini` ist ein Alt-Name und wirkt wie `voll` (die Herkunft eines Aufrufs ist kein Kriterium fuer Rechte). */
export type ProjektBindungsArt = 'voll' | 'lesen' | 'eingang' | 'gemini' | 'lauscher';

/** Die festen Fehler eines Projekt-Aufrufs. */
export type ProjektFehler =
    | 'keine_rechte'
    | 'eingefroren'
    | 'konflikt'
    | 'ungueltig'
    | 'nicht_gefunden'
    | 'lauf_nicht_eigen'
    | 'kein_anfrage_body'
    | 'bindung_tot'
    | 'kein_projekt';

/** Alle `op`-Namen im Body eines Projekt-Laufs (ohne `op` = Ansicht). */
export const PROJEKT_OPS: readonly string[] = Object.freeze([
    'anlegen',
    'aendern',
    'vorlegen',
    'antworten',
    'verwerfen',
    'erledigen',
    'einwerfen',
    'eingang_uebernehmen',
    'freigeben',
    'pruefen',
    'uebernehmen',
    'fertig',
    'abnehmen',
    'zurueckweisen',
    'zuruecksetzen',
]);

/** Die festen Ereignis-Arten (auch fuer den Lauscher-Filter). */
export const PROJEKT_EREIGNIS_ARTEN: readonly string[] = Object.freeze([
    'angelegt',
    'geaendert',
    'beantwortet',
    'vorgelegt',
    'geprueft_bereit',
    'geprueft_fragen',
    'freigegeben',
    'uebernommen',
    'gebaut',
    'gescheitert',
    'rueckfall',
    'verworfen',
    'eingang',
    'erledigt',
    'abgenommen',
    'zurueckgewiesen',
    'einstellung',
    'bindung',
]);

/** Filterwerte des Lauschers: die Ereignis-Arten und zusaetzlich `wartet_mensch` (abgeleitet: Ereignis mit `wartetAuf = mensch`). */
export const PROJEKT_LAUSCHER_FILTER: readonly string[] = Object.freeze([...PROJEKT_EREIGNIS_ARTEN, 'wartet_mensch']);

/** Ergebnis eines Aufrufs im Lauf: Daten strukturiert, Text baut das Paket. */
export type ProjektLaufErgebnis =
    | { readonly ok: true; readonly projekt: string; readonly daten: unknown }
    | {
          readonly ok: false;
          readonly projekt: string | null;
          readonly fehler: ProjektFehler;
          readonly grund?: string;
          readonly aktuell?: unknown;
      };

/** Das Projekt eines Laufs: nur ueber die Bindung des laufenden Kennels (oder die Melder-Option). */
export interface IProjektLauf {
    readonly projekt: string;
    readonly art: ProjektBindungsArt;
    readonly rolle: ProjektRolle | 'keine';
    /** `anfrage` = bereinigter Body bzw. Ansicht-Anfrage; der Server prueft alles. */
    handle(anfrage: Readonly<Record<string, unknown>>): Promise<ProjektLaufErgebnis>;
}

/** Was der Core beim Server anfragt: das Projekt fuer diesen Dog (der Server entscheidet ueber das Paket der Klasse). */
export interface ProjektAnfrageAnAnbieter {
    readonly dog: string;
    readonly klasse: unknown;
}

/** Das Projekt fuer GENAU einen Lauf, vom Server gebaut. */
export interface IProjektLaufAnbieter {
    projekt(anfrage: ProjektAnfrageAnAnbieter): Promise<IProjektLauf | null>;
    /** Warum es kein Projekt gibt (`kein_projekt`, `bindung_tot`, ...) oder null. */
    luecke?(anfrage: ProjektAnfrageAnAnbieter): Promise<{ fehler: ProjektFehler; grund?: string } | null>;
}

/** Ein Eintrag der Projektliste eines Nutzers. */
export interface ProjektListenEintrag {
    readonly pid: string;
    readonly titel: string;
    readonly rolle: ProjektRolle;
    readonly bindungen: number;
    /** Bindungen, deren Kennel fehlt oder unter derselben ID neu angelegt wurde (aus den Tabellen, ohne Kennel-Lauf). */
    readonly tot: number;
}

/** Die Einstellung eines Projekts (nur der Besitzer aendert sie). */
export interface ProjektEinstellung {
    readonly einwerfen: 'anonym' | 'leser' | 'editor' | 'besitzer';
    readonly schreiben: 'leser' | 'editor' | 'besitzer';
    readonly freigeben: 'editor' | 'besitzer';
    readonly worker: 'leser' | 'editor' | 'besitzer';
    readonly abnahme: 'editor' | 'besitzer';
    readonly binden: 'editor' | 'besitzer';
    readonly besucher: boolean;
    readonly lauscherSchreiben: boolean;
}

/** Die Standard-Einstellung eines neuen Projekts. */
export const PROJEKT_EINSTELLUNG_STANDARD: ProjektEinstellung = Object.freeze({
    einwerfen: 'leser',
    schreiben: 'editor',
    freigeben: 'besitzer',
    worker: 'besitzer',
    abnahme: 'besitzer',
    binden: 'editor',
    besucher: false,
    lauscherSchreiben: false,
});

/** Eine Bindung des Projekts an einen Kennel, wie die Kontoseite sie zeigt. */
export interface ProjektBindungSicht {
    readonly kennel: string;
    readonly kennelName: string | null;
    readonly art: ProjektBindungsArt;
    readonly arten: readonly string[] | null;
    readonly gebundenVon: string;
    readonly gebundenAls: string;
    /** false auch bei `grund: 'unbekannt'` (Kennel gerade nicht lesbar) — dann ist der Zustand offen, nicht tot. */
    readonly lebt: boolean;
    readonly grund: 'kennel_fehlt' | 'neu_angelegt' | 'binder_ohne_recht' | 'unbekannt' | null;
    /** Nur bei Art `lauscher`: laeuft er, oder warum ruht er; Merker der Zustellung. */
    readonly lauscher?: ProjektLauscherZustand | null;
}

/** Zustand eines Lauschers, wie die Kontoseite ihn zeigt (ms seit Epoche). */
export interface ProjektLauscherZustand {
    readonly laeuft: boolean;
    /** Warum er ruht (z. B. editoren, nicht_bestaetigt, fremde_dogs, binder_nicht_besitzer, gesperrt); null wenn er laeuft. */
    readonly grund: string | null;
    /** Bis zu diesem Ereignis ist zugestellt. */
    readonly gemeldetBis: number;
    /** Nach Fehlschlaegen: vor diesem Zeitpunkt kein neuer Versuch. */
    readonly sperreBis: number | null;
    readonly fehlerFolge: number;
    readonly letzterLauf: number | null;
}

/** Die Sicht eines Nutzers auf ein Projekt (Verwaltung, keine Inhalte). */
export interface ProjektSicht {
    readonly pid: string;
    readonly titel: string;
    readonly besitzer: boolean;
    readonly rolle: ProjektRolle;
    readonly einstellung: ProjektEinstellung;
    readonly bindungen: readonly ProjektBindungSicht[];
}

/** Verwaltung fuer das Plugin `projekt` (nur dieses Plugin bekommt sie, `IPluginHost.projekte`). */
export type ProjektVerwaltungsErgebnis<T> =
    | { readonly ok: true; readonly daten: T }
    | { readonly ok: false; readonly fehler: ProjektFehler | 'zu_viele'; readonly text: string };

export interface IPluginProjekte {
    liste(nutzerId: string): Promise<ProjektVerwaltungsErgebnis<readonly ProjektListenEintrag[]>>;
    anlegen(nutzerId: string, e: { titel: string }): Promise<ProjektVerwaltungsErgebnis<{ pid: string }>>;
    sicht(nutzerId: string, pid: string): Promise<ProjektVerwaltungsErgebnis<ProjektSicht>>;
    aendern(
        nutzerId: string,
        pid: string,
        e: { titel?: string; einstellung?: Readonly<Record<string, unknown>> },
    ): Promise<ProjektVerwaltungsErgebnis<ProjektSicht>>;
    binden(
        nutzerId: string,
        pid: string,
        e: { kennel: string; art: ProjektBindungsArt; arten?: readonly string[] | null },
    ): Promise<ProjektVerwaltungsErgebnis<ProjektSicht>>;
    neuBinden(nutzerId: string, pid: string, kennel: string): Promise<ProjektVerwaltungsErgebnis<ProjektSicht>>;
    loesen(nutzerId: string, pid: string, kennel: string): Promise<ProjektVerwaltungsErgebnis<ProjektSicht>>;
    loeschen(nutzerId: string, pid: string, titel: string): Promise<ProjektVerwaltungsErgebnis<{ geloescht: true }>>;
}
