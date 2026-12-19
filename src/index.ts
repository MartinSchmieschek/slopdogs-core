/**
 * ~~~ THE MANIFEST OF ALL SOULS ABOARD ~~~
 *
 * Der Haupteinstieg von `@martinschmieschek/slopdogs-core` ist der **Vertrag** der Dog-Pakete
 * (PLAN-DOG-PAKETE P2.3): die 22 Exporte, die Dog-Pakete importieren, aus 14 Dateien ohne
 * Node-Builtins, dazu der Typ DogEnvVar (P2.7, Env-Metadaten der Pakete). Was nur der Server braucht — Sandbox, Gate, Kennel-Lauf, Plattform-Dogs, Lobby —
 * steht im zweiten Einstieg `@martinschmieschek/slopdogs-core/runtime` (`./runtime.ts`).
 *
 * Regel: Diese Datei laedt keine Laufzeit-Datei, auch nicht indirekt. Die Laufzeit-Singletons
 * (`DogWorkerGate.shared`, die Capability-Registry in `dogs/SerializedDog.ts`) entstehen damit nur
 * im runtime-Einstieg; beide Einstiege teilen dieselben Moduldateien unter `dist/`, also dieselbe
 * Klasse `Dog` (Parent-Matching per `instanceof`, F1). Was hier steht, prueft `dist/surface.json`
 * (P2.6): entfernen, umbenennen oder einen Pact-Typ aendern heisst Major-Sprung.
 *
 * To cosmic forms from tangent planes, we end as we began.
 */

// The pacts every hound must honour, and the skeleton they wear
export { IHuntingDog } from './core/entities/IHuntingDog';
export { Dog } from './core/entities/abstractHuntingDog';
export { IHuntingSeason } from './core/entities/IHuntingSeason';

// Eldritch contracts between hounds
export { createPact } from './dogs/createPact';

// Env-Variablen als Metadaten: Dog-Pakete liefern sie unter <paket>/env (P2.7)
export type { DogEnvVar } from './envVars';

// Anmeldung als Baustein (0.3.4): was ein Base-Dog an seiner Klasse verlangt (`static anmeldung`), sein
// Lauf-Kontext (wer fuehrt aus, Verbindungen) und die Verbindung, die nie ein Token herausgibt;
// 0.3.6: der API-Schluessel im Lauf-Kontext (`schluessel(alias)`), der nie den Klartext herausgibt;
// 0.3.8: warum ein Lauf keine Verbindung oder Ablage bekommt (`verbindungsLuecke`, `ablageLuecke`)
export {
    type Anmeldung,
    type AnmeldungsArt,
    type GoogleAnmeldung,
    type ApiKeyAnmeldung,
    type VerbindungsArt,
    type VerbindungsAnfrage,
    type IVerbindung,
    type ISchluessel,
    type SchluesselAnfrage,
    type SchluesselHerkunft,
    type IBaseDogLaufKontext,
    type ILaufKontextEmpfaenger,
    type LaufFreigabe,
    type SchreibStufe,
    type IKennelAblage,
    type VerbindungsLuecke,
    type VerbindungsLueckeGrund,
    VERBINDUNGS_LUECKE_GRUENDE,
    pruefeVerbindungsLuecke,
    isLaufKontextEmpfaenger,
    anmeldungenOf,
    verlangtVerbindung,
    verlangteRechte,
    verlangteDomains,
    schluesselPlatzhalter,
} from './anmeldung';

// Projekt-Vertrag (0.3.10): Typen und Konstanten fuer Projekte (Bindungen, Rollen, Einstellung, Lauf, Verwaltung)
export {
    PROJEKT_OPS,
    PROJEKT_EREIGNIS_ARTEN,
    PROJEKT_LAUSCHER_FILTER,
    PROJEKT_EINSTELLUNG_STANDARD,
    type ProjektWeg,
    type ProjektRolle,
    type ProjektBindungsArt,
    type ProjektFehler,
    type ProjektLaufErgebnis,
    type IProjektLauf,
    type ProjektAnfrageAnAnbieter,
    type IProjektLaufAnbieter,
    type ProjektVerwaltungsErgebnis,
    type IPluginProjekte,
    type ProjektListenEintrag,
    type ProjektEinstellung,
    type ProjektBindungSicht,
    type ProjektLauscherZustand,
    type ProjektSicht,
} from './projekte';

// Ausgabetyp Datei (0.3.7): ein Dog liefert `{ art: 'datei', name, mimeType, inhalt }`; der Server liefert aus
export {
    DATEI_MAX_BYTES,
    SANDBOX_DATEI_MAX_BYTES,
    DATEI_FEHLER_STATUS,
    DateiAusgabeFehler,
    DateiErgebnis,
    istDateiAusgabe,
    istDateiAusgabeFehler,
    ausgabeVon,
    bereinigeDateiname,
    bereinigeMimeType,
    dateinameAusDisposition,
    DATEINAME_MAX,
    type DateiAusgabe,
    type DateiAusgabeDeklaration,
    type DateiEingabe,
    type DateiHerkunft,
    type DateiInhalt,
    type DateiQuelle,
    type DateiSicht,
} from './dateiAusgabe';

// Plugin-Schnittstelle (0.3.7): Werkzeuge, Routen, System-Kennel und Ablage eines Dog-Pakets (Kurzweg entfallen in 0.3.8)
export {
    DOG_PLUGIN_VERSION,
    DOG_PLUGIN_NAME_RX,
    DOG_PLUGIN_WERKZEUG_RX,
    type IDogPlugin,
    type IPluginHost,
    type IPluginInstanz,
    type IPluginFreigaben,
    type PluginFreigabeZeile,
    type PluginFreigabeDaten,
    type PluginVerbindungsStatus,
    type PluginVerbindungsFehler,
    type PluginAnfrage,
    type PluginAntwort,
    type PluginRoute,
    type PluginWerkzeug,
    type PluginWerkzeugErgebnis,
    type PluginDateiGrenzen,
    type PluginKurzweg,
    type PluginSystemKennel,
    type PluginAblage,
    type AblageDatei,
    type AblageErgebnis,
    type AblageZiel,
    type IPluginSpeicher,
    type PluginSeite,
    PLUGIN_SPEICHER_SCHLUESSEL_RX,
    PLUGIN_SPEICHER_WERT_MAX,
    PLUGIN_SPEICHER_LISTE_MAX,
} from './dogPlugin';

// The far-sailing dog
export { FetchBaseDog } from './platform/FetchBaseDog';

// The cache pacts -- memory across voyages, tile-based geo caching
export { ICacheHandler } from './cache/ICacheHandler';
export { ICacheable } from './cache/ICacheable';
export { geoBucketKey, geoBucketCenter } from './cache/geoBucket';
export { GEO_CACHE_TTL_OSM_MS, GEO_CACHE_TTL_WEATHER_MS, GEO_CACHE_TTL_AIR_QUALITY_MS } from './cache/geoCacheTtl';
export {
    pickZoomForRadius,
    tileBBox,
    tilesTouching,
    tileKeyString,
    featureInRadius,
    type TileKey,
    type ITileFeatureCache,
    type ITileCacheable,
    type StoredGeoFeature,
    type FeatureUpsert,
} from './cache/tiling';
