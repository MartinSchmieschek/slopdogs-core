# Changelog

## 0.3.4

### Added
- Sign-ins as building blocks (`static anmeldung` on a base dog class, beside `mcpGuidance` and `cacheClass`): `{ art: 'google', rechte, wozu }` or `{ art: 'apiKey', alias, domains, wozu }`. Types `Anmeldung`, `GoogleAnmeldung`, `ApiKeyAnmeldung` and the reader `anmeldungenOf` (checked and frozen; malformed entries are dropped) in the main entry, with `verlangtVon`/`verlangteRechte` helpers.
- Run context for base dogs: a base dog with `setLaufKontext(kontext)` (`ILaufKontextEmpfaenger`) gets, per run, who runs it (`nutzerId`, `anonym`), `verbindung('google')` and whether the run became personal. The connection object (`IVerbindung`) only offers `fetch(url, init)` — it never hands out a token; the server supplies the provider (`IVerbindungsAnbieter`) through `KennelRun.setBaseDogLaufOptionen`. Only classes that declare the kind in `static anmeldung` get a connection; anonymous runs always get `null`.
- A run in which a base dog got a user connection is personal: `KennelRun.persoenlicheNutzungen` and the `beiPersoenlich` callback name the reason (`verbindung:google`) so the server never shares the result. A base dog that declares a Google sign-in caches under the runner (`nutzer:<id>:`) only when the provider grants connections in this run (`IVerbindungsAnbieter.freigegeben()`, asked after the kennel is filled), otherwise under `anonym:`; any use of the user namespace also makes the run personal (`cache:nutzer`). Such a dog does not get the shared tile feature cache.

### Unchanged
- Base dogs without `anmeldung` and without `setLaufKontext` run exactly as before (same cache keys, tile cache, no context). Sandbox dogs (`SerializedDog`) are not touched.
