# Changelog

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
