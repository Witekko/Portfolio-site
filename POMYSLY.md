# Pomysły na później

Pomysły do portfolio, odłożone na później. Prototyp, którego dotyczą: [prototype/immersive/](prototype/immersive/).

## Zrobione

- Podpis „Witold K.” pisany cząsteczkami → głowa 3D (Depth Anything V2) → obrót głowy pod kursorem → kliknięcie otwiera „O mnie”.
- Ramię robota podaje karty projektów z magazynka. Cząsteczkowe formacje projektów zostają w tle.
- Kliknięcie w kartę: ramię wysuwa ją do kamery, kamera podjeżdża, pod spodem są linki.
- Na końcu ramię bierze pióro z kubka i podpisuje się tymi samymi pociągnięciami co w intro.
- Nowe opisy projektów, nowa kolejność i magisterka (G2 Esports) jako projekt 02.
- Przewijany widok: tytuł i jedno zdanie. Przybliżenie karty: kontekst, pełny opis, tagi, linki (demo, PDF, GitHub). Przewinięcie zamyka przybliżenie.
- Zakończenie (pióro i podpis) leci na czasie, niezależnie od przewijania.
- PDF magisterki zanonimizowany (nowa strona tytułowa bez numeru albumu i promotora). Oryginał jest w `.gitignore`.
- Linki do repozytoriów: IKEchecker, AgeOfWar, Dancegame, Portfolio-site. Głowa reaguje na kursor w całym pierwszym ekranie.
- GIF-y zamienione na MP4 z plakatami (62 MB → 5,8 MB), w `assets/video/`.

## Do uzupełnienia

- [ ] IKE Tracker: nowy filmik albo zrzut ekranu, bo obecne nagranie ma długie ciemne fragmenty.
- [ ] Tic-Tac-Toe i Line Follower nie mają podpiętego repozytorium (PAMSI3 jest puste, PROJEKT3 nie zwraca plików). Jeśli kod jest gdzieś indziej, dodaj `data-repo` w sekcji.
- [ ] `lol-draft-predictor` (puste repo): kandydat na przyszłą kartę ML.
- [ ] Polska wersja opisów projektów (teraz są po angielsku, jak reszta strony).
- [ ] Własny podpis (SVG ze ścieżkami), jeśli ma zastąpić czcionkę Hershey Script.

## Następne etapy

1. ~~**Nowa karta „O mnie”**~~: zrobiona jako jazda line followerem po mózgu-planecie (szczegóły w KLIMAT.md i niżej).
2. **Grywalne mini-demo z manipulatorem:** ~~Tic-Tac-Toe~~ zrobione: „Play against the robot” przy projekcie, ramię odkłada kartę, bierze pióro, rysuje planszę na szybie i gra minimaksem (najlepszy wynik to remis). Line Follower też zrobiony: „Draw me a track”, rysujesz trasę na szkle (pióro ramienia idzie za ręką), robocik z 5 czujnikami i regulatorem PD jedzie po linii, na zbyt ostrych zakrętach ją gubi. Wykres IKE odpada (jest pełna wersja na żywo), Dance Game z żyroskopem też (za dużo).

## Następny etap: robocik i ramię bez „AI slopu” (plan, 19.12.2026)

Problem: ramię robota na stronie głównej (`src/robot.js`) i robocik line follower w About (`src/journey.js`, `src/lf.js`) są złożone z gołych prostopadłościanów i walców w jednym błyszczącym materiale, ze świeceniem wszędzie. Nie wzorują się na niczym prawdziwym, więc wyglądają jak wygenerowane.

Kierunek: każdy element ma prawdziwy pierwowzór z mojej historii, a nie „ogólny robot”.

1. **Zdjęcia referencyjne.** Prawdziwy line follower z kartonu ze studiów (jest wspomniany w About) i ramię przemysłowe, na którym pracowałem na PWr (proporcje 6-osiowego robota, bez logo producenta).
2. ~~**Robocik = mój karton.**~~ Zrobione (19.12.2026, z prymitywów Three.js), potem zmienione na pół wyścigowy line follower, pół bolid F1 (pasuje do startu ze światłami F1): listwa czujników jako przednie skrzydło, dwa koła z tyłu, ślizg pod nosem, halo, kask, sidepody, zawieszenie, tylne skrzydło z „wk_”, migające światło. Pierwszy pomysł: Podwozie z tekturą (matowy, ciepły kolor, krawędzie z widoczną falą), listwa z 5 czujnikami z przodu (to samo 5 co w demo PD), dwa koła z oponami i kółko podporowe, płytka z mikrokontrolerem i kilka przewodów. Świeci tylko dioda.
3. ~~**Ramię = przemysłowy manipulator.**~~ Zrobione (19.12.2026): model „Mechanical Robotic Arm” (zaina, CC BY 4.0, autor podany w Contact) rozcięty na człony w `assets/models/robot-arm.glb`, przekolorowany na granat i pomarańcz, pełne 6 osi i żywe kable w `src/arm.js`. Pierwszy opis: Prawdziwe proporcje członów, osłony przegubów, wiązka przewodów wzdłuż ramienia, podstawa przykręcona śrubami do płyty, chwytak z dwoma palcami. Kolory strony: granatowy korpus, pomarańczowe tylko osłony przegubów (jak oznaczenia bezpieczeństwa), mniej połysku.
4. **Jak zbudować.** Zalecam: model low-poly w Blenderze → GLB (kompresja Draco, cel poniżej 300 KB na model), z wypalonym cieniowaniem (AO). Alternatywa: zostać przy prymitywach Three.js, ale dodać detale i różne materiały. Kinematyka ramienia (IK) zostaje, podmieniamy tylko bryły na członach.
5. **Sprawdzić.** Wydajność na telefonie (liczba trójkątów, czas ładowania), czy karty projektów nadal trafiają w chwytak, czy podpis piórem w kontakcie wygląda tak samo.

## Jazda po mózgu („O mnie”): plan poprawek

Z przeglądu animacji (skill improve-animations, Emil Kowalski) i uwag po przejeździe.

**Zrobione w tej rundzie:**

- [x] **Przyspieszenie jak bug:** pola przyspieszenia schowane. Kółko i gładzik ustawiają teraz „gaz”, a prędkość dochodzi do niego płynnie (~0,3 s w górę, ~0,5 s w dół). Jedno duże zdarzenie albo bezwładność gładzika nie szarpie robotem.
- [x] **Za długo, hobby za późno:** mniejsza planeta (okrążenie ~28 zamiast ~33), bez pit stopu na końcu, meta zaraz po ML. Hobby (bolid F1, pad, kostka, gitara) unoszą się nad linią jak myśli, z podpisami, w przerwach między etapami. Podpis F1 pokazuje twój czas reakcji.
- [x] **Światła F1** tylko przy pierwszym wejściu w sesji, potem od razu jazda.
- [x] **Opis etapu wychodzi z etapu:** pomarańczowa linia od karty do stacji rysuje się, a na stacji ląduje kropka. Tekst jest od razu ułożony (blady), linijki wchodzą od lewej w tempie jazdy i ostatnia jest przed dojazdem do stacji. Karta ma pełne tło i większy tekst.
- [x] **Pomijanie sekcji:** pierwsze przewinięcie w dół z hero wjeżdża w głowę (raz na wizytę). Przycisk „Skip to projects →” jest stale w rogu, a „Projects” w menu też pomija. Po jeździe, pominięciu albo skoku linkiem strona przewija się normalnie.
- [x] **Projekty odsyłają do jazdy:** przy projekcie „built with” i lista umiejętności. Zebrane w jeździe są pomarańczowe, brakujące przerywane, plus link „collect them in my head →”.

**Schowane na później** (kod jest, przełączniki `SHOW` w `src/journey.js`). Dodamy tam, gdzie na trasie zrobi się pusto:

- [ ] Łuki synaps nad linią (błyskają przy przejeździe).
- [ ] Wspomnienia projektów przy linii (line follower, kółko i krzyżyk, gra taneczna, Age of Sigma).
- [ ] Pola przyspieszenia (jeśli wrócą: widoczne z daleka i z łagodnym rozpędem).

**Pomysły na dalej:**

- [ ] Hasła namalowane na drodze, np. „11.84 s”, „50 respondents”, „FIFO”: krótkie, czytane w przejeździe.
- [ ] Zapowiedź jazdy w hero: kawałek linii i robot czekający pod bramą START.
- [ ] Jedna linijka „O mnie w 10 sekund” pod hero dla tych, którzy nie pojadą.
- [x] Kostka i gitara w jeździe (decyzja po przeglądzie skillem find-animation-opportunities: bez zabawek do obsługi, tylko chwila przy przejeździe). Kostka zjeżdża obok robota, układa się w 5 ruchach, chwilę leci z nim i rozsypuje się. Gitara: drgające struny, cichy akord a-moll, nutki z cząstek.
- [ ] Sprawdzić na prawdziwym gładziku i telefonie, czy gaz jest dobrze wyważony.

## Zamknięcie projektu (25.11.2026)

- [x] **Koniec strony:** wizytówka zamiast podpisu. Przez projekty stoi tyłem (samo „wk_”), w Contact ramię ją bierze, odwraca i podaje dużą. LinkedIn i GitHub na karcie są klikalne. Kto nie był w „O mnie”, dostaje zaproszenie, reszta „Replay”. Karta jest w `src/card.js`: portret z kropek (tony w `assets/card-portrait.webp`), pomarańczowa folia z błyskiem zależnym od obrotu, trasa Robotics → Data → Machine learning, malowana krawędź i podstawka z rowkiem.
- [x] **Kursor, który zapowiada akcję** (`src/cursor.js`): „meet me”, „look closer”, „close” obok przybliżonej karty, „open ↗” na wizytówce, celownik i kółko w grach.
- [x] **Karta odchyla się za kursorem,** gdy ramię ją trzyma.
- [x] **Ciasteczka i Google Tag Manager** z trybem zgody (`src/consent.js`).
- [x] **Dalekie skoki** (menu, pasek): ramię bierze od razu właściwą kartę.

## Pomysły na kliknięcie w kartę

To alternatywa dla obecnego przybliżenia albo rozwinięcie go.

1. **Czytnik kartridży.** Ramię wkłada kartę do „konsoli” albo terminala obok magazynka. Ekran się włącza, z krótkim efektem CRT, i odpala filmik na dużym ekranie z opisem. Pasuje szczególnie do gier (Age of Sigma, Dance Game).
2. **Projektor.** Ramię podnosi kartę pod projektor, wiązka światła wyświetla filmik na całym tle, a strona przygasa jak w kinie.
3. **Karta rozsypuje się w cząsteczki,** które układają się w duży ekran. Wokół krążą etykiety technologii.
4. **Odwrócenie karty** jak karty kolekcjonerskiej. Na tyle: stack, moja rola, czas, największe wyzwanie, linki.
5. **Grywalne mini-demo dla wybranych projektów:**
   - Tic-Tac-Toe: zagraj z robotem, który fizycznie stawia swoje znaki (minimax).
   - Line Follower: narysuj linię kursorem, a mały robot z cząsteczek po niej jedzie.
   - IKE Tracker: interaktywny wykres zamiast filmiku.

## Alternatywny układ: ramię i tytuły projektów jako główny element

Zamiast przewijania po kolei: magazynek z tytułami projektów na „zakładkach” kart. Kliknięcie w tytuł → ramię wyciąga kartę → jedna z reakcji powyżej (najlepiej czytnik kartridży albo mini-demo). Przewijanie mogłoby wtedy przewijać zakładki, a nie całe sceny.

## Inne pomysły

- **Umiejętności jako magazynek narzędzi:** ramię wymienia końcówki z etykietami Python, SQL, C#, JS, jak robot w fabryce z wymiennikiem narzędzi.
- **Hobby: kostka Rubika z cząsteczek,** która po kliknięciu układa się w dokładnie 11,84 s (rekord).
- **Ekran ładowania „kalibracja robota”** zamiast pustej strony, zanim wczyta się zdjęcie i model.
- **Ciche dźwięki serw** przy ruchach ramienia, domyślnie wyłączone, z przełącznikiem.
- **Publikacja:** podmiana starej strony na prototyp i wdrożenie na GitHub Pages albo Vercel.
