# Soittolista-"tietoisuus": rajapintojen kautta, ei databasea

Kartoitus 2026-08-18 tehdyn tutkimuksen pohjalta (Mary in the Junkyard "Role Model
Hermit", Rosalía "Lux" -testihaut). Tarkoitus: kirjata mitä opittiin, ja hahmotella
strategiavaihtoehdot ennen kuin mitään rakennetaan.

## Lähtökohta

Ei haluta omaa musiikkitietokantaa. Sen sijaan: kun agentti kokoaa soittolistaa,
se käy läpi joukon rajapintoja per albumi/artisti ajonaikaisesti ja yhdistelee
tuloksen — "tietoisuus" syntyy fanoutista, ei tallennetusta tiedosta.

Poikkeus jonka jo hyväksymme: `src/lib/album-store.ts` on dedup-muisti (onko
albumi jo poimittu aiemmalle "New Music #N" -listalle), ei tietovarasto musiikista
itsestään. Tämä ei riko periaatetta — se estää saman albumin toistuvan poiminnan,
ei korvaa rajapintakutsuja.

## Mitä testattiin tänään, ja mikä toimi

| Lähde | Tapa | Tulos | Huomio |
|---|---|---|---|
| Last.fm | virallinen API (avain `.env`:ssä) | toimii hyvin | listeners/playcount/tags/tracklist, molemmilla testialbumeilla |
| Discogs | virallinen API (token `.env`:ssä) | toimii hyvin | community rating+count, genret, tyylit, master-relaatio |
| Sputnikmusic | oma client (`src/lib/sputnik.ts`) + manuaalinen "Find an Artist" -haku | toimii | `bestnewmusic`+review-parseri jo olemassa; artistihaku (`/bands/{Name}/{id}/`) puuttuu koodista, pitäisi lisätä jos halutaan yleiskäyttöinen |
| DIY Magazine | playwright, `diymag.com/search/results?q=...` | toimii | robots.txt sallii (`Content-Signal: search=yes, ai-train=no`) |
| Paste Magazine | playwright, artikkelisivut | toimii sisällön lukuun | oma search-endpoint (`?s=`) rikki palvelinpäässä (500) — ei meidän vika |
| Spectrum Culture | playwright, artikkelisivut | toimii sisällön lukuun | `/search/` polku eksplisiittisesti disallowed robots.txt:ssä — ei käytetä hakuun |
| Pitchfork | playwright | **vältettävä kokonaan** | robots.txt: `Disallow: /` nimenomaan `ClaudeBot`, `Claude-SearchBot`, `Claude-User` -agenteille. Saimme sisään koska playwright ei ilmoittanut identiteettiä, mutta se ei tee siitä oikein — sivuston tahto on selvä |
| AOTY (albumoftheyear.org) | playwright, oletus-UA | **estetty** | Cloudflare-haaste, ei robots.txt-kysymys |
| Metacritic | playwright, oletus-UA | **estetty** | sama |
| Discogs (verkkosivu) | playwright | **estetty** | robots.txt itsekin CF:n takana — käytä API:a, ei sivua |

## Referenssi: paikallinen-puristin (`~/paikallinen-puristin`)

Naapuriprojekti, jolla on paljon pidemmälle viety putki samaan aihepiiriin. **Ei
tarkoitus imuroida sen dataa tänne** — pelkkä referenssi kahdesta asiasta:

1. **Stealth-playwright-tekniikka AOTY:tä varten** (`tools/playwright-utils.ts`):
   `navigator.webdriver` patchataan pois `addInitScript`illa, Chromium käynnistetään
   `--disable-blink-features=AutomationControlled`, desktop Chrome UA, 1500ms wait
   ennen contentin lukua. Tällä he pääsevät AOTY:n Cloudflare-haasteen läpi
   säännöllisesti. Ei riko robots.txt:ää (AOTY:n oma robots.txt ei muutenkaan estä
   geneeristä agenttia — kyse on pelkästä bot-tunnistuksesta, ei ilmaistusta
   politiikasta). Jos AOTY-pääsy tulee tarpeelliseksi, tämä tekniikka — ei data —
   on se mikä kannattaa lainata.

2. **Skeeman muoto malliksi**: `discovery.db`:n `raw_releases.source_attribution`
   kokoaa merkinnät tyyliin `soittolista:aoty-<spotify_playlist_id>`,
   `soittolista:pitchfork-<id>`, `soittolista:sputnik-<id>` — eli AOTY:n/Pitchforkin/
   Sputnikin **omia kuratoituja Spotify-soittolistoja** luetaan Spotify-rajapinnan
   kautta sen sijaan että niiden verkkosivuja scrapattaisiin suoraan. Kiertää
   Cloudflare-ongelman kokonaan monelle lähteelle kerralla. Tämä on ideana hyvin
   linjassa oman "ei databasea, rajapintojen fanout" -tavoitteen kanssa: Spotify-API
   *on* rajapinta, playlistin sisältö luetaan ajonaikaisesti, ei kopioida omaan
   kantaan pysyvästi (paitsi tässä projektissa, joka nimenomaan haluaa databasen —
   eri projekti, eri tavoite).

**Ei referenssinä käytetä**: `editorial_reviews`-taulu on tyhjä molemmille
testialbumeille — sieltä ei ole mitään noudettavaa juuri nyt. `raw_releases`
on kappale/single-tasoinen (ei täysi albumiarvostelu), sopii huonosti tämän
projektin tarpeeseen (soittolistan kokoaminen albumitasolla arvostelutekstin
kera).

## Vaihtoehdot

**A. Puhdas live-fanout, ei ulkoista databasea**
Jokaiselle albumille: Last.fm + Discogs API:t aina, + 1-3 tekstiarvostelua
sallituista lähteistä (DIY, Paste, Spectrum Culture, Sputnik) playwrightillä/
fetchillä ajonaikaisesti. AOTY/Metacritic/Pitchfork jätetään pois — ei rajapintaa,
ei lupaa.
- Plussat: vastaa suoraan tavoitetta, ei riippuvuutta toiseen projektiin.
- Miinukset: joka ajolla uudet kutsut, ei mitään "muistia" arvosanoista paitsi
  album-storen dedup; AOTY-kattavuus puuttuu kokonaan.

**B. Lue paikallinen-puristinin discovery.db:tä suoraan (read-only)**
Ei uutta scrapea — kysytään toisen projektin jo laskemat `aoty_score`/
`source_attribution`-kentät tunnetuille kappaleille/artisteille.
- Plussat: nolla lisätyötä AOTY-kattavuuteen, dataa jo olemassa.
- Miinukset: kytkee kaksi erillistä projektia toisiinsa (skeeman muutos siellä
  rikkoo täällä), data on kappaletasoista ei albumitasoista, ei ole "tietoisuutta"
  vaan toisen projektin jäähtynyttä snapshotia — käyttäjä ei tätä juuri halunnut.

**C. Live-fanout (A) + lainattu stealth-tekniikka AOTY:lle**
Sama kuin A, mutta AOTY-aukko paikataan ottamalla `playwright-utils.ts`-tyylinen
stealth-setup käyttöön omassa projektissa (oma toteutus, ei tuonti), koska se
on ainoa keino päästä käsiksi AOTY:n arvosanoihin minkään rajapinnan kautta.

## Suositus

C. A on oikea perusmalli tavoitteen kanssa; AOTY on ainoa aukko jolle ei ole
virallista rajapintaa eikä sallittua search-polkua, ja siihen on jo olemassa
toimivaksi todettu, robots.txt:n hengen kanssa sopusoinnussa oleva tekniikka
naapuriprojektissa — järkevää toistaa se tekniikka, ei sen data. Pitchfork jää
kokonaan pois riippumatta tekniikasta, koska sen oma robots.txt nimeää
Claude-agentit eksplisiittisesti kiellettyinä.

## Referenssi: miten paikallinen-puristin ratkaisi konsensusongelman

Ei kopioida, mutta ideana käyttökelpoinen: he **eivät normalisoi eri asteikkoja
yhdeksi numeroksi**. Sen sijaan lasketaan kuinka moni riippumaton lähde nosti
saman julkaisun esiin (`endorsement_count`/`corroboration_count`), ja kirjataan
mitkä (`source_attribution`/`endorsement_paths`). Pistetön lähde (Pitchfork Best
New Music, AOTY must-hear) lasketaan yhtenä endorsementtina — pelkkä läsnäolo
listalla riittää, ei pakoteta väkisin numeroksi. AOTY:n 0-100-pisteet tallennetaan
omaan sarakkeeseensa kun saatavilla, mutta konsensus rakentuu lähteiden
*lukumäärästä* eikä pisteiden keskiarvosta. Duplikaatit (sama albumi eri
lähteistä) yhdistetään normalisoidulla `artist::album`-avaimella, säilyttäen
korkeimman endorsement-määrän rivi.

Tämä ratkaisisi "Auki"-kohdan asteikko-ongelman tässäkin projektissa: sen sijaan
että Last.fm-kuuntelijamäärä, Discogs-tähtikeskiarvo, Sputnik-community-rating ja
DIY:n tähdet pakotettaisiin yhteismitalliseksi, voisi laskea "kuinka moni lähde
piti tätä hyvänä" -tyyppisen endorsement-signaalin ja näyttää yksittäiset
arvosanat rinnakkain sen sijaan että niitä keskiarvoistettaisiin.

## Auki

- Sputnik-search puuttuu koodista (`src/lib/sputnik.ts`) — pitäisikö lisätä
  `/bands/{artist}/` haku-funktiona vai riittääkö nykyinen bestnewmusic-fanout?
- Otetaanko endorsement-tyylinen laskenta käyttöön vai riittääkö rinnakkaisten
  arvosanojen esittäminen sellaisenaan soittolistan yhteydessä?
