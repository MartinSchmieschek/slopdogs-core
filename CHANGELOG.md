# Changelog

## 0.3.10

### Added
- Project contract (`src/projekte.ts`, types and constants only): `ProjektWeg`, `ProjektRolle`, `ProjektBindungsArt`, `ProjektFehler`, `IProjektLauf`, `ProjektLaufErgebnis`, `IProjektLaufAnbieter`, the management interface `IPluginProjekte` with its view types, and the constants `PROJEKT_OPS`, `PROJEKT_EREIGNIS_ARTEN`, `PROJEKT_LAUSCHER_FILTER`, `PROJEKT_EINSTELLUNG_STANDARD` (all frozen).
- New run option `projekt` (`IProjektLaufAnbieter`): the server builds the project of a run through the binding of the running kennel. `kontext.projekt()` (asked at most once per dog and run) returns it or `null`; `kontext.projektLuecke()` says why there is none. A project, or a gap for a signed-in runner, makes the run personal (`projekt`).
- `IPluginHost.projekte?`: project management (create, settings, bind, delete) for the plugin `projekt` only; no contents.
- `ProjektBindungSicht.lauscher?` (`ProjektLauscherZustand`): whether a listener runs or why it rests, with its delivery markers.
- Who acted (agent, page, person) is not a criterion for rights; the setting `freigebenGemini` is gone, and the binding kind `gemini` is an old name that acts like `voll`.
- `ProjektBindungSicht.grund` may be `unbekannt` (with `lebt: false`): the kennel could not be read, the binding's state is open, not dead.

## 0.3.9

### Added
- Plugin host, all optional: `IPluginHost.speicher?(nutzerId)` and `speicherGlobal?()` return an `IPluginSpeicher` (`get`, `set`, `delete` → `true` for exactly one caller, `liste(praefix, grenze?)`, `leere()`), a JSON area that belongs to the plugin alone (the server keeps it out of reach of dog code). Keys match `PLUGIN_SPEICHER_SCHLUESSEL_RX`, values up to `PLUGIN_SPEICHER_WERT_MAX` (64 KB), lists up to `PLUGIN_SPEICHER_LISTE_MAX` (500).
- `IPluginHost.schluessel?(nutzerId, alias?)`: the plaintext of a user's own key, only for an `apiKey` alias the plugin's package declares, only server-side, never a visitor key.
- `PluginRoute.nurSitzung` (with `anmeldung: 'pflicht'`): only the browser session or local mode, no bearer or personal token (the server answers 403). For routes that grant lasting access or spend on the user's behalf.
- `PluginAnfrage.quelle`: the source of a request as the server determines it (client address behind the trusted proxies, IPv6 grouped), only as a key for throttles. Missing on older servers.
- `PluginAntwort.seite` (`PluginSeite`: `art` html, javascript or css, `inhalt`): a plugin route can serve a page. The server sets the type and a strict CSP; the plugin cannot.
- Catalog fields on `ApiKeyAnmeldung`: `titel`, `beschreibung`, `hinweis`, `bezugUrl` (https only, where to get the key) and `einrichtenPfad` (a setup page under `/api/`). Invalid fields are dropped, the entry stays.
- `kontext.eigenerLauf()` returns `null` when the run belongs to the runner (own kennel, own dogs, confirmed), otherwise a `VerbindungsLuecke` (`anonym`, `fremder_kennel`, `fremde_dogs`, `nicht_bestaetigt`, `nicht_verfuegbar`). The same rule as Drive, for dogs that act in the runner's name without a Google connection (for example a messenger). Asking makes the run personal (`eigenerlauf`). New run option `eigenerLauf`.
- `SchluesselAnfrageAnAnbieter.klasse`: the server learns which class asks for a key, so it can keep a plugin's alias to that package.

### Unchanged
- Everything new is optional; plugins, dogs and servers on 0.3.8 work as before.

## 0.3.8

### Added
- Cache namespace for kennel-folder-only runs: `IVerbindungsAnbieter.nurOrdner?()` — when the server grants only the kennel-folder connection (no full one), personal base dogs cache under `ordner:<id>:` instead of `nutzer:<id>:`, so what a dog cached with the full connection never reaches a run that may only read the folder. `ordner:` is personal like `nutzer:`.
- `kontext.driveDateiMelden(driveFileId)` and `IFreigabenAnbieter.driveDatei?`: a dog serving a Drive file by its ID (`/k/datei?link=`) reports it before loading; the server looks it up in its share table and counts the download against that owner's limits. The dog learns nothing; IDs over 200 characters are dropped.
- Why a run gets no connection: `kontext.verbindungsLuecke(art)` and `kontext.ablageLuecke()` return a `VerbindungsLuecke` (`grund`, and for `nicht_bestaetigt` a UI path `bestaetigenPfad`) or `null`. Reasons (`VerbindungsLueckeGrund`): `anonym`, `nicht_verbunden`, `verbindung_ungueltig`, `rechte_fehlen`, `nicht_bestaetigt`, `fremde_dogs`, `fremder_kennel`, `schreiben_aus`, `nicht_verfuegbar`. A dog can now offer the right step (connect, reconnect, confirm the kennel) instead of always "connect with Google". The core answers `anonym` itself and asks the server's provider (`IVerbindungsAnbieter.luecke?`, `IAblageAnbieter.luecke?`) for the rest; `pruefeVerbindungsLuecke` drops unknown reasons and any path that is not a clean relative UI path. Any reason other than `anonym` makes the run personal (`luecke:<art>`), because it depends on the runner.
- Kennel folder (part 5): `kontext.kennelVerbindung(art)` returns a read-only connection the server restricts to the folder of this kennel in the kennel owner's Drive (list only that folder; metadata and content only of files in it; GET/HEAD only), or `null`. The core asks the provider (`IVerbindungsAnbieter.kennelVerbindung?`) only for classes that declare the kind and only for signed-in runners; who gets it (owner and editors of a confirmed kennel, also in mixed kennels) and every check of every call is the server's. Getting it makes the run personal (`kennelverbindung:<art>`). `IPluginHost.istKennelBesitzer?(nutzerId, kennelId)` lets a plugin store files into a kennel folder only for the kennel's owner.
- `IPluginHost.dateiGrenzen?(nutzerId)` returns `PluginDateiGrenzen` (`maxDateiBytes`): the largest file a user allows in their Drive, at most the server's limit. Plugins apply it to uploads; without the method the package limit applies.

### Removed
- The plugin short path (`PluginKurzweg`, `IPluginInstanz.kurzweg`). Its only use was `/f/<id>`, which no longer exists; files are served under `/k/<kennel>` only. A server on 0.3.8 mounts nothing outside `/api/<name>` and `/k/`, even if an older package still returns `kurzweg`.

### Unchanged
- All new context and provider methods are optional: dogs that never ask, contexts from older cores and older servers (no `luecke`) work as before (`verbindungsLuecke` then answers `null`).

## 0.3.7

### Added
- File output (opt-in): a dog that returns `{ art: 'datei', name, mimeType, inhalt }` delivers a file instead of text. The core turns it into a frozen `DateiErgebnis` (content in a private field, JSON shows only `{ art, name, mimeType, groesse }`). Base dogs may deliver bytes, text, a `ReadableStream` or a `DateiQuelle` (`lade(range, signal)`, for 206 ranges), up to `DATEI_MAX_BYTES` (25 MB). Sandbox dogs (`SerializedDog`) deliver bytes (`Uint8Array`/`ArrayBuffer`) or text only, up to `SANDBOX_DATEI_MAX_BYTES` (8 MiB); the worker copies them out of the isolate and transfers them, never through JSON. The type is a suggestion; the server decides how to serve it.
- `DateiQuelle.verwerfe?()` lets a source release a held response when the server does not read it; `DateiErgebnis.verwerfe()` calls it.
- `kopfAusQuelle` (only with a `DateiQuelle`): name and type come from the source's response (`Content-Type`, `Content-Disposition`), so a run need not fetch anything ahead. Helpers `bereinigeDateiname` (well-formed, no Cc/Cf such as U+202E, cut at code point boundaries to `DATEINAME_MAX` 255), `bereinigeMimeType`, `dateinameAusDisposition`.
- `DateiAusgabeFehler(code, message, status)` and `istDateiAusgabeFehler`: a failed file output with an HTTP status (400, 404, 413, 416, 502, 503). The harvester brands the dog with `__dateiFehler = { code, status }` next to `__error`.
- `static ausgabe` on a base dog class (`ausgabeVon`): declares file output, its types, range support and query inputs for the API docs.
- Run context (optional methods): `rohParameter(name)` (query value with its case; the QueryRetriever lowercases), `freigabe(publicId)` (the server's share table; the server decides which classes may ask), `ablage()` (writing into the kennel folder of a Drive; marks the run personal). New run options `rohQuery`, `freigaben`, `ablage` with `IFreigabenAnbieter`/`IAblageAnbieter` in `./runtime`.
- `PluginAblage.schreibe(verbindung, kennelId, datei, ziel?)`: `ziel.nutzerId` names whose Drive is written; the plugin never replaces a file that user shared.
- Plugin interface types (`IDogPlugin`, `IPluginHost`, `IPluginInstanz`, …): a base dog package brings MCP tools, REST routes, a short link, a system kennel and a kennel store via `static plugin` on a class; the server registers them only from the config.

### Security
- The sandbox worker reads lengths of bytes through the built-in getters (internal slot, works across realms) and checks the 8 MiB limit before copying; an object that only claims to be an `ArrayBuffer` (`Symbol.toStringTag`) is not a file and allocates nothing.

### Unchanged
- Every result that is not exactly a file output stays as it was (including Base64 strings and objects with `art: 'datei'` but no bytes or text). Typed arrays and `ArrayBuffer` in parent results are no longer wrapped in the tracking proxy (they broke under it); everything else is tracked as before.

## 0.3.6

### Added
- API keys in the run context of base dogs: `kontext.schluessel(alias)` returns an `ISchluessel` (`art`, `alias`, `herkunft` = `eigener` | `besitzer`, `fingerabdruck`, `fetch(url, init)`) or `null`. Only a class that declares `{ art: 'apiKey', alias }` in `static anmeldung` gets one; the core passes the alias, the declared domains (`verlangteDomains`) and the dog name to the server's provider (`ISchluesselAnbieter`, new option `schluessel` in `KennelRun.setBaseDogLaufOptionen`). One request per alias and run. Anonymous runs ask the provider too (the server decides whether a key the kennel owner shared for visitors applies).
- The key object never carries the secret. `fetch` substitutes `{{key:<alias>}}` (`schluesselPlatzhalter(alias)`) on the server; which hosts it may call and how is the server's job.
- `fingerabdruck`: a short, non-reversible fingerprint of the key value for the dog's own cache keys when an answer depends on the key (e.g. a plan tier); never the value.
- Types `ISchluessel`, `SchluesselAnfrage`, `SchluesselHerkunft` and the helpers `verlangteDomains`, `schluesselPlatzhalter` in the main entry; `ISchluesselAnbieter`, `SchluesselAnfrageAnAnbieter` in `./runtime`.

### Security
- `isPrivateNetworkAddress` (worker `fetch` and the server's `keys.fetch`) also blocks 100.64.0.0/10 (CGNAT, e.g. cloud metadata at 100.100.100.200), 198.18.0.0/15, 224.0.0.0/4, 240.0.0.0/4 including 255.255.255.255 and ff00::/8. For NAT64 (64:ff9b::/96) and 6to4 (2002::/16) the embedded IPv4 decides.
- The run context and the run behind it keep their state in true private fields (`#`). A base dog holding its context can no longer reach the run, the providers or another dog's requests and so cannot ask for an alias its class does not declare.

### Unchanged
- `IBaseDogLaufKontext.schluessel` is optional, so contexts from core < 0.3.6 and test doubles stay valid. A key does not make a run personal: no user namespace in the cache, the tile cache stays, the shared result cache stays. `verbindung('google')` and everything from 0.3.4/0.3.5 work as before. Sandbox dogs (`SerializedDog`) are not touched.

## 0.3.5

### Fixed
- `anmeldung` rights in the full Google form (`https://www.googleapis.com/auth/drive.file`) are normalized to the short form (`drive.file`) instead of being dropped silently. `openid`, `email` and `profile` stay as they are.
- `anmeldungenOf` no longer drops entries silently: anything it discards (unknown right, bad alias or domain, unknown kind) is reported once per class via `console.warn` with the reason. Discarding rules are unchanged: an entry with one unknown right is still dropped as a whole.

## 0.3.4

### Added
- Sign-ins as building blocks (`static anmeldung` on a base dog class, beside `mcpGuidance` and `cacheClass`): `{ art: 'google', rechte, wozu }` or `{ art: 'apiKey', alias, domains, wozu }`. Types `Anmeldung`, `GoogleAnmeldung`, `ApiKeyAnmeldung` and the reader `anmeldungenOf` (checked and frozen; malformed entries are dropped) in the main entry, with `verlangtVon`/`verlangteRechte` helpers.
- Run context for base dogs: a base dog with `setLaufKontext(kontext)` (`ILaufKontextEmpfaenger`) gets, per run, who runs it (`nutzerId`, `anonym`), `verbindung('google')` and whether the run became personal. The connection object (`IVerbindung`) only offers `fetch(url, init)` — it never hands out a token; the server supplies the provider (`IVerbindungsAnbieter`) through `KennelRun.setBaseDogLaufOptionen`. Only classes that declare the kind in `static anmeldung` get a connection; anonymous runs always get `null`.
- A run in which a base dog got a user connection is personal: `KennelRun.persoenlicheNutzungen` and the `beiPersoenlich` callback name the reason (`verbindung:google`) so the server never shares the result. A base dog that declares a Google sign-in caches under the runner (`nutzer:<id>:`) only when the provider grants connections in this run (`IVerbindungsAnbieter.freigegeben()`, asked after the kennel is filled), otherwise under `anonym:`; any use of the user namespace also makes the run personal (`cache:nutzer`). Such a dog does not get the shared tile feature cache.

### Unchanged
- Base dogs without `anmeldung` and without `setLaufKontext` run exactly as before (same cache keys, tile cache, no context). Sandbox dogs (`SerializedDog`) are not touched.
