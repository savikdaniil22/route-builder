# Route Builder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Пользователь сам выполняет коммиты и push; агент только предлагает команды и проверяет результат.

**Goal:** Реализовать Route Builder на iOS Simulator: выбор остановок, устойчивый локальный черновик, инструкции с фотографиями и создание маршрута.

**Architecture:** Общее состояние маршрута через reducer/context, чистые доменные правила и узкие контракты репозиториев. API, DTO, хранилище и UI разделены; зависимости собираются в app. Экранные модули не вызывают HTTP/AsyncStorage напрямую, третий экран добавляется без переноса правил маршрута.

**Tech Stack:** React Native, TypeScript strict, Expo, Expo Router, AsyncStorage, jest-expo, React Native Testing Library. Эффекты на встроенных средствах React Native, без дополнительной библиотеки анимации. npm и один package-lock.json внутри mobile/. Конкретные совместимые версии фиксируются в Task 1.

**Spec:** `docs/superpowers/specs/2026-12-21-route-builder-design.md` — утверждена пользователем 2026-12-21, включая фотографии.

## Global Constraints

- Приложение располагается в mobile/. server.js не изменяется. Коммиты и push выполняет пользователь.
- Интерфейс английский, LTR, портретный телефон. Проверка — iOS Simulator на Mac; физический iPhone не заявлять.
- Объём: ядро, масштаб/прозрачность карточек, алфавитный индекс, фотографии прошлой доставки и локальный черновик.
- Инструкции: максимум 200 UTF-16 code units без разрыва surrogate pair; пробельная строка недопустима.
- Количество: целое 1…packages_max; неизвестный предел — технический максимум 999.
- Полный справочник: page_size=50, дедупликация id, остановка по короткой/пустой странице, максимум 100 страниц; total/total_pages/has_more не управляют завершением.
- GET: таймаут, максимум два автоматических повтора временных сбоев; Retry-After для 429/503 обязателен. Фото: таймаут 10 секунд, без автоматического повтора, максимум два параллельных запроса.
- POST никогда не повторяется автоматически; неоднозначный исход сохраняется как unknown. Сервер не предоставляет exactly-once.
- До финального ревью скопировать ledger в docs/ai/ и проверить копию. В конце оставить ветку.
- DECISIONS.md и AI_PROCESS.md — максимум по странице; только реальные наблюдения.

## Review Focus

1. Завершение процесса при незавершённой записи/отправке: не затереть сохранённый текст и не отправить повторно (Task 4, Task 6).
2. Поиск A→B и запоздалый A, удалённая карточка с незавершённым фото: старые ответы не меняют новый экран/маршрут (Task 3, Task 7).
3. Emoji у границы 200 и очень длинное имя: нет испорченного текста или перекрытых кнопок (Task 2, Task 8).
4. Повреждённое хранилище/заполненный диск: видимая ошибка, отсутствие молчаливого сброса (Task 4).
5. Ошибка сети после сохранения маршрута сервером: unknown вместо автоматического POST; Retry anyway только после подтверждения (Task 6).

## Файлы и общие интерфейсы

Expo Router использует `mobile/src/app/_layout.tsx`, `index.tsx`, `instructions.tsx`: только композиция и навигационные обёртки. Провайдеры и сборка зависимостей — `mobile/src/bootstrap/providers.tsx`, `mobile/src/bootstrap/dependencies.ts`. Служебные файлы располагаются вне каталога маршрутов.

Типы в `mobile/src/domain/models.ts`:
- `Stop = {id:string; name:string; address:string; phone:string; packagesMax:number|null}`.
- `StopPhoto = {id:string; url:string|null; tag:string}`.
- `DraftStop = {stop:Stop; packages:number; instructions:string}`.
- `RoutePayload = {stops:{stop_id:string; packages:number; instructions:string}[]}`.
- `Submission = {status:'editing'} | {status:'submitting'|'unknown'; payload:RoutePayload} | {status:'error'; message:string} | {status:'created'; routeId:string}`.
- `RouteDraft = {schemaVersion:1; mode:'one'|'multi'; stops:DraftStop[]; submission:Submission}`.
- `CreatedRoute = {id:string; stops:RoutePayload['stops']; status:'draft'}`.

Контракты `mobile/src/domain/repositories.ts`:
- `StopsRepository.listAll(query:string, signal?:AbortSignal):Promise<Stop[]>`.
- `StopsRepository.get(id:string, signal?:AbortSignal):Promise<Stop>` (проверка выбранной остановки при необходимости).
- `PhotosRepository.list(id:string, signal?:AbortSignal):Promise<StopPhoto[]>`.
- `RoutesRepository.create(payload:RoutePayload, signal?:AbortSignal):Promise<CreatedRoute>`.
- `DraftRepository.read():Promise<RouteDraft|null>`, `write(draft:RouteDraft):Promise<void>`, `clear():Promise<void>`.

Конкретные файлы перечислены в задачах ниже. Тесты располагаются рядом с владельцем поведения. Команды задач выполняются из mobile/, если не указан корень. Каждая задача следует red→green: сначала тест и наблюдаемый FAIL по нужной причине, потом реализация и PASS. Не писать тесты ради проверки наличия папок или значений конфигурации.

## До выполнения

- [ ] Прочитать using-git-worktrees и определить нативные возможности Codex перед созданием checkout. Репозитория пока нет: объяснить пользователю нужные `git init`, `.gitignore` и начальный коммит материалов; коммит делает пользователь. Не создавать worktree без исходного коммита, не запускать реализацию до подготовки рабочего места. Не переносить текущую задачу незаметно в другую папку.
- [ ] Создать `.superpowers/sdd/route-builder/progress.md` по исполняющему skill, вести фактические задачи, проверки и ревью. Не считать этот план выполнением.

### Task 1: Запускаемый каркас и зависимости

**Files:** Create `mobile/package.json`, `mobile/package-lock.json`, `mobile/tsconfig.json`, `mobile/app.json`, `mobile/.env.example`, `mobile/.nvmrc`, `mobile/jest.config.js`, `mobile/src/app/{_layout,index,instructions}.tsx`, `mobile/src/bootstrap/providers.tsx`, `mobile/src/bootstrap/dependencies.ts`, `mobile/src/shared/theme/tokens.ts`; Modify `.gitignore`; Create `docs/ai/requirements-original.md` копированием исходного README.

**Interfaces:** Produces маршруты `/` и `/instructions`, корневой провайдер и npm scripts `test`, `typecheck`, `lint`, `ios`. Конфигурация `EXPO_PUBLIC_API_BASE_URL`, default localhost:4000 только для разработки.

- [ ] Проверить доступные Node и совместимость текущего Expo/React Native с Xcode; выбрать поддерживаемый Node LTS и SDK, записать фактические версии в `.nvmrc`/lockfile и AI_PROCESS. Node 18.20.8 не считать автоматически подходящим. Проверить Simulator в доступной среде; при sandbox-ошибке использовать разрешённый доступ или сообщить точную блокировку.
- [ ] Создать `mobile/` через `npx create-expo-app@latest mobile --template default` из корня; до запуска перепроверить актуальную документацию. Убрать демонстрационные страницы, не оставлять лишние tabs/онбординг. Установить AsyncStorage и тестовые зависимости через `npx expo install`, настроить jest-expo. Не писать автотест на scaffolding.
- [ ] Снять из HTML реальные цвета/отступы/шрифты в tokens, подготовить два навигационных экрана и общий provider без бизнес-логики. Если шрифт из HTML недоступен в native-формате, выбрать доступный близкий и записать отличие; не подключать woff2 как native-шрифт без проверки.
- [ ] Выполнить `npm run typecheck`, `npm run lint`, `npx expo-doctor`; ожидается отсутствие ошибок совместимости. Запустить Simulator через `npm run ios`, убедиться, что приложение открывается. Если запуск заблокирован, Task 1 не отмечать полностью проверенной.
- [ ] Предложить пользователю коммит `chore: scaffold Expo iOS app and preserve task brief` с конкретными путями; самому не коммитить.

### Task 2: Модели и правила маршрута

**Files:** Create `mobile/src/domain/{models,repositories,routeRules,routeRules.test}.ts`, `mobile/src/features/route/state/{draftReducer,draftReducer.test}.ts`.

**Interfaces:** Consumes общие типы выше; produces `emptyDraft():RouteDraft`, `instructionText(value:string):string`, `packageLimit(stop:Stop):number`, `validateDraft(draft:RouteDraft):Record<string,string>`, `toPayload(draft:RouteDraft):RoutePayload`, `draftReducer(state:RouteDraft, action:DraftAction):RouteDraft`. `DraftAction` — discriminated union: select(stop), remove(id), setMode(mode), setPackages(id,packages), setInstructions(id,text), clearInstructions(id), reset; слой UI подтверждает разрушительное действие перед dispatch. Select в one заменяет выбор, в multi переключает выбранность. Операции редактирования игнорируются при submitting/created/unknown, пока явное действие координатора не разрешит редактирование.

- [ ] Написать тесты: `oneModeReplacesAndMultiDeduplicates`, `modeSwitchKeepsFirst`, `packagesRespectKnownOr999Limit`, `emptyTrimmedInstructionHasCardError`, `payloadPreservesSelectionOrder`, `clearOnlyTouchesCurrentCard`, `instructionDoesNotSplitEmoji`: `instructionText('a'.repeat(199)+'😀') === 'a'.repeat(199)`, `instructionText('a'.repeat(198)+'😀').length === 200`.
- [ ] Запустить `npm test -- --runInBand routeRules draftReducer`; ожидается FAIL на отсутствующих функциях.
- [ ] Реализовать чистые правила, неизменяемые обновления и типы. Обновление текста ограничивается в одной функции для ввода, восстановления и payload; toPayload удаляет наружные пробелы, validateDraft отклоняет пустой маршрут.
- [ ] Повторить команду и `npm run typecheck`; ожидается PASS.
- [ ] Предложить коммит `feat: add route draft rules and validation`.

### Task 3: Транспорт, нормализация и справочник

**Files:** Create `mobile/src/data/api/{httpClient,apiError,normalizeStop,stopsRepository,routesRepository,photosRepository}.ts`, `mobile/src/data/api/{httpClient,normalizeStop,stopsRepository}.test.ts`, `mobile/src/features/stops/state/{stopsQuery,stopsQuery.test}.ts`.

**Interfaces:** Implements общие repository-контракты; `ApiError` содержит `status:number|null`, `retryAfterMs:number|null`, `outcome:'rejected'|'unknown'`. `createHttpClient({baseUrl,fetchImpl,wait,now})` возвращает `get(path, options):Promise<unknown>` и `post(path,body,options):Promise<unknown>`; options включает signal, timeoutMs, maxRetries. `normalizeStop(raw:unknown):Stop` отклоняет отсутствие обязательных строк/id, предел нормализует в positive integer|null. `createStopsQuery(repository)` предоставляет `search(q):void`, `subscribe(listener):()=>void`, `dispose():void`; состояние loading/error/items/q, debounce 350 мс, поколение запроса защищает от устаревших ответов.

- [ ] Написать тесты `nullItemsIsEmpty`, `numberStringAndNullLimit`, `shortPageIgnoresHasMore`, `duplicatesRemoved`, `pageCapIsVisibleError`, `retryAfterNotBeforeDeadline`, `getRetriesAtMostTwice`, `postIsNeverRetried`, `queryBRemainsAfterLateA`. Ожидания: page_size=50; 429 Retry-After=2 не повторяется раньше 2000 мс; максимум 3 GET-попытки, одна POST-попытка; abort отменяет таймеры и повторы. Тесты управляют часами и fake fetch без реальных задержек.
- [ ] Запустить `npm test -- --runInBand httpClient normalizeStop stopsRepository stopsQuery`; зафиксировать ожидаемый FAIL.
- [ ] Реализовать таймаут GET 10000 мс и POST 15000 мс, GET backoff 500/1000 мс с Retry-After как нижней границей; повторять network/500/502/503/504/429, не 4xx прочие. Не повторять фото (maxRetries=0). Payload/ответ POST проверяются: неизвестный/некорректный успешный ответ означает unknown, 422/429 — rejected, 5xx/обрыв — unknown. Даты не добавлять в доменную модель. Держать stale-справочник при сбое обновления.
- [ ] Повторить тесты и typecheck, ожидается PASS. Проверка реального mock — Task 8; не менять server.js ради удобства теста.
- [ ] Предложить коммит `feat: add resilient API repositories and search`.

### Task 4: Локальный черновик и восстановление

**Files:** Create `mobile/src/data/storage/{draftRepository,draftRepository.test}.ts`, `mobile/src/features/route/state/{draftStore,draftStore.test}.ts`, `mobile/src/features/route/state/RouteDraftProvider.tsx`; Modify `mobile/src/bootstrap/dependencies.ts`, `mobile/src/bootstrap/providers.tsx`.

**Interfaces:** `createDraftRepository(storage:KeyValueStorage):DraftRepository` с ключом `route-builder.draft.v1`; `KeyValueStorage` — getItem/setItem/removeItem async. `createDraftStore(repository)` даёт `hydrate():Promise<void>`, `dispatch(action):Promise<void>`, `snapshot():DraftState`, `subscribe(listener):()=>void`, `flush():Promise<void>`, `setSubmission(value:Submission):Promise<void>`. `DraftState={draft:RouteDraft; hydration:'loading'|'ready'|'error'; persistenceError:string|null; pendingWrites:number}`. Context/hook — тонкая подписка, не второе состояние маршрута.

- [ ] Написать тесты `restoresAllDraftFields`, `doesNotOverwriteBeforeHydration`, `writesFinishInOrder`, `storageFailureIsVisible`, `corruptOrFutureSchemaIsNotOverwritten`, `submittingRestoresAsUnknown`, `createdRestoresWithoutResubmit`. Утверждения: задержка первой записи не позволяет старому тексту затереть новый; повреждённый JSON остаётся в storage до явного подтверждённого сброса; submitting payload сохраняется в unknown.
- [ ] Запустить `npm test -- --runInBand draftRepository draftStore`; ожидается FAIL.
- [ ] Реализовать runtime-валидацию схемы, сериализованную очередь записи без длинного debounce, восстановление до разблокировки UI. После ошибки записи оставить актуальный черновик в памяти, показать предупреждение и возможность Retry save; не писать следующие устаревшие снимки поверх него. Системный background вызывает flush; его ошибка не замалчивается. Полный reset повреждённых данных требует подтверждения. Снимки Stop не обновляются фоновым поиском.
- [ ] Повторить тесты и typecheck, PASS. Интеграционный тест provider: поздний hydrate не стирает restored state, поля недоступны до ready.
- [ ] Предложить коммит `feat: persist and restore route draft safely`.

### Task 5: Stops, поиск, количества и индекс

**Files:** Create `mobile/src/features/stops/{StopsScreen,StopsScreen.test}.tsx`, `mobile/src/features/stops/components/{StopRow,SelectedStopsBar,AlphabetIndex}.tsx`, `mobile/src/features/stops/{sections,sections.test}.ts`, `mobile/src/features/route/components/PackageEditor.tsx`, `mobile/src/features/route/components/PackageEditor.test.tsx`; Modify `mobile/src/app/index.tsx`.

**Interfaces:** Consumes StopsRepository через stopsQuery, RouteDraftProvider через draftStore. `buildSections(stops:Stop[]):{title:string;data:Stop[]}[]` сортирует English locale, # перед A–Z. `PackageEditor({stop,value,onSave,onCancel})` редактирует временное число, onSave только в пределах packageLimit. `StopsScreen` переходит к `/instructions` при непустом валидном выборе, не передаёт черновик в navigation params.

- [ ] Написать tests `sectionsIncludeDigitsAndSortedNames`, `searchUsesApiAfter350ms`, `emptyAndRetryAreVisible`, `selectionSurvivesSearch`, `switchingMultiToOneRequiresConfirmation`, `discardingWrittenStopRequiresConfirmation`, `packageCancelDoesNotChangeDraft`, `continueDisabledWhenEmpty`. Подтверждение Cancel не меняет draft; Save применяется один раз.
- [ ] Запустить `npm test -- --runInBand StopsScreen sections PackageEditor`; ожидается FAIL.
- [ ] Реализовать список секций, initials/name/address/phone, выбор режимов, чипы, Continue (N stops), отдельные loading/empty/error. Индекс отражает текущие секции поиска; корректно обрабатывать scrollToLocation при неотрисованном элементе, без падения. Высота строки допускает длинное имя, touch targets не меньше 44pt. Счётчики вычислять из draft, заголовок макета не использовать как статическую бизнес-метрику.
- [ ] Повторить тесты/typecheck. На Simulator: выбрать 3 остановки, изменить количество, выполнить поиск, очистить поиск — выбор и порядок сохранены, индекс прокручивает к # и букве.
- [ ] Предложить коммит `feat: build stop picker with quantities and alphabet index`.

### Task 6: Instructions и безопасное создание маршрута

**Files:** Create `mobile/src/features/route/{InstructionsScreen,InstructionsScreen.test}.tsx`, `mobile/src/features/route/components/{InstructionCard,SubmissionResult}.tsx`, `mobile/src/features/route/state/{submissionCoordinator,submissionCoordinator.test,reconcileDraft,reconcileDraft.test}.ts`; Modify `mobile/src/app/instructions.tsx`.

**Interfaces:** `createSubmissionCoordinator({store,routesRepository})` даёт `submit():Promise<void>`, `retryUnknown(confirmed:boolean):Promise<void>`, `startNewRoute():Promise<void>`. `reconcileDraft(draft:RouteDraft,fullDirectory:Stop[]):Record<string,string>` помечает отсутствующие id и превышение изменившегося предела, не изменяя snapshots/text. Вызывается только после успешной полной загрузки, никогда по search results. Проверка и исправление блокирующих проблем представлены на карточке. Изменение количества с учётом свежего предела — явное действие пользователя; исчезнувшую остановку можно удалить, не удалять автоматически.

- [ ] Написать tests `eachEmptyCardHasErrorAndFirstGetsFocus`, `clearAllOnlyCurrentText`, `removeLastReturnsToStops`, `doubleTapHasOnePost`, `persistSubmittingBeforePost`, `persistenceFailurePreventsPost`, `timeoutBecomesUnknownAndNeverAutoRetries`, `reloadSubmittingDoesNotPost`, `retryAnywayNeedsConfirmation`, `createdStaysLockedAfterReload`, `editedDraftCannotReuseOldUnknownPayload`, `searchDoesNotMarkDraftStopsMissing`. Утверждения: две синхронные submit дают один вызов API; при failed persist POST=0; Cancel подтверждения retry POST=0; после успеха текст/пакеты ответа совпадают со снимком запроса.
- [ ] Запустить `npm test -- --runInBand InstructionsScreen submissionCoordinator reconcileDraft`; ожидается FAIL.
- [ ] Реализовать карточки, счётчик/лимит 200, Clear all, удаление и повторный PackageEditor; trim-валидацию перед отправкой, переход к первой ошибке. Проверить ограничения актуального полного справочника; при недоступном обновлении не уничтожать сохранённый маршрут, показать состояние проверки и Retry до отправки восстановленного черновика.
- [ ] Реализовать автомат editing→submitting→created/error/unknown, синхронный in-flight guard, сохранение submitting до POST и created до предложения нового маршрута. При ошибке локальной записи после успешного POST держать created в памяти и явно сообщить, что результат не удалось сохранить; не переходить к error с доступной обычной повторной отправкой. Unknown: показать возможный дубль, Retry anyway с подтверждением отправляет исходный снимок; редактирование неизвестного маршрута — отдельный подтверждаемый возврат к editing с сохранением текста и предупреждением. Успех: Route created и id, Start new route. Не писать Driver notified.
- [ ] Повторить tests/typecheck. На Simulator проверить клавиатуру, валидацию карточек, удаление одной остановки, создание, возвращение и перезапуск. Данные не очищаются до Start new route.
- [ ] Предложить коммит `feat: add instruction workflow and guarded route submission`.

### Task 7: Фотографии и фокус карточек

**Files:** Create `mobile/src/features/route/state/{photoCache,photoCache.test,useStopPhotos}.ts`, `mobile/src/features/route/components/{DeliveryPhotos,DeliveryPhotos.test,FocusedInstructionList}.tsx`, `mobile/src/data/api/photosRepository.test.ts`; Modify `InstructionCard.tsx`, `InstructionsScreen.tsx`.

**Interfaces:** `createPhotoCache(repository,{maxConcurrent:2})` предоставляет `load(id:string):Promise<StopPhoto[]>`, `retry(id:string):Promise<StopPhoto[]>`, `peek(id:string):PhotoState|undefined`, `subscribe(listener):()=>void`. PhotoState — loading/ready/error с items и retryAt. Hook подписывает только активную и следующую карточку, компонент не вызывает repository напрямую. `FocusedInstructionList` получает ordered draft stops, activeId, renderCard и onActiveChange; max scale=1, neighbor scale=0.94/opacity=0.55 как начальная настройка, уточнить визуально по HTML.

- [ ] Написать tests `photoNullUrlBecomesPlaceholder`, `emptyPhotosHasMessage`, `thirdRequestWaitsForSlot`, `returningToCardUsesCache`, `photoErrorHasManualRetryOnly`, `retryRespectsRetryAfter`, `latePhotoDoesNotReinsertRemovedStop`, `imageLoadErrorDoesNotReloadApi`, `sendingIsAvailableWhilePhotosLoad`. fake timers подтверждают, что 4500 мс ещё не таймаут, 10000 мс — ошибка.
- [ ] Запустить `npm test -- --runInBand photoCache DeliveryPhotos photosRepository`; ожидается FAIL.
- [ ] Реализовать lazy active+next, кеш success/empty, maxConcurrent=2, таймаут и ручной повтор без бесконечных useEffect-повторов. null/non-HTTP(S)/ошибка image дают Photo unavailable, tag сохраняет подпись; неизвестный tag — Photo. Загрузка изображений не меняет высоту миниатюр. Не хранить фото на диске, не запрашивать разрешения камеры/фотобиблиотеки.
- [ ] Реализовать scale/opacity по позиции активной карточки; активное поле не тускнеет и остаётся над клавиатурой, Reduce Motion упрощает переходы. Изменение состава карточек корректирует activeId. Не использовать opacity для отключения доступности или управления валидацией.
- [ ] Повторить tests/typecheck; на Simulator пройти 0/1/2/3 фото, медленный запрос, сломанное изображение, набор текста и отправку во время загрузки. Сравнить эффект фокуса с HTML, сделать скриншоты фактического результата.
- [ ] Предложить коммит `feat: add delivery photos and focused instruction cards`.

### Task 8: Интеграция, итоговые проверки и сдача

**Files:** Create `mobile/scripts/check-mock.mjs`, `mobile/src/features/route/workflow.test.tsx`, `docs/ai/verification.md`; Modify `README.md`, `DECISIONS.md`, `AI_PROCESS.md`; Create `docs/ai/route-builder-progress.md` копированием ledger до финального ревью.

**Interfaces:** check-mock принимает base URL аргументом, не меняет server.js, сообщает проверки/ошибки и завершается ненулевым кодом при провале. Все новые scripts, команды запуска и Node/SDK версии описаны в README; исходное задание сохранено в docs/ai/requirements-original.md.

- [ ] Добавить workflow test `restoredDraftSurvivesSearchAndSubmit`: hydrate → поиск → выбрать/количество → инструкции → удалить одну → POST → восстановить created; проверить реальные payload и отсутствие лишнего POST. Добавить `longNameAndBoundaryEmojiStayEditable`: длинное имя из RAW и 198 ASCII+emoji, ошибка/очистка только нужной карточки. Запустить тесты до исправлений, затем исправить обнаруженные дефекты и добиться PASS.
- [ ] Запустить неизменённый mock отдельным процессом на свободном порту, дождаться health. `check-mock.mjs` проверяет 24 уникальных записи page_size=50 и эталонный набор id stp_1000…stp_1023, q без результата→items:null, типы packages_max, один валидный POST с текстом до 200. Не бомбардировать API: детерминированные 500/503/429 отдельно покрыты fake transport; проверить несколько реальных ошибок с учётом глобального seq и лимита, записать фактические результаты. Останавливать только свой серверный процесс.
- [ ] Выполнить `npm test -- --runInBand`, `npm run typecheck`, `npm run lint`, `npx expo-doctor`; записать команды, даты и вывод итогов в verification.md. Не отмечать непроведённые проверки как успешные.
- [ ] Выполнить ручную приёмку на Simulator: весь основной поток, индекс, оба режима, отмена разрушительного действия, длинные имена, клавиатура и Reduce Motion, фотографии с ошибками, перезапуск и background, выключенный сервер и восстановление, двойной тап. Проверить неизвестный результат POST контролируемой подменой транспорта в тесте без изменения mock. Проверить запись видео 60–90 секунд одним дублем или дать пользователю точный сценарий, если запись UI недоступна.
- [ ] Обновить README: конкретные версии Node/SDK, `node server.js` из корня, установка/запуск mobile, base URL через `.env.example`, Simulator prerequisites, HTTP debug-настройки, тесты, известные ограничения и ссылка на исходную постановку. Уместить DECISIONS/AI_PROCESS в страницу каждый. Реальные ошибки процесса не заменять придуманными ради числа три; если их меньше, прямо сообщить.
- [ ] До requesting-code-review скопировать `.superpowers/sdd/route-builder/progress.md` в `docs/ai/route-builder-progress.md`, проверить `cmp` и читаемость. После ревью сохранить отдельное дополнение с результатами, не теряя исходную копию. Провести requesting-code-review, исправить замечания, повторить только затронутые проверки.
- [ ] Предложить пользователю коммит `test: verify route workflow and document delivery`. Затем finishing-a-development-branch: оставить ветку, без merge/push, сообщить фактический статус тестов, видео и ограничений.

## Источники выбора инструментов

Документация проверена через Context7 перед составлением плана:
- https://docs.expo.dev/more/create-expo/ — default template с TypeScript/Router.
- https://docs.expo.dev/get-started/create-a-project/ — Node LTS и создание проекта.
- https://docs.expo.dev/develop/unit-testing/ — jest-expo и React Native Testing Library.
- https://docs.expo.dev/versions/latest/sdk/async-storage/ — установка AsyncStorage.

## Самопроверка плана

Покрытие: Stops/режимы/количество/индекс → Task 5; Instructions/валидация/POST → Task 6; фото/фокус → Task 7; API → Task 3; локальный черновик → Task 4; расширяемые границы → Tasks 1–4; приёмка/документы/ledger → Task 8. Review Focus связан с указанными тестами. Интерфейсы используют единые модели и контракты из Task 2. План не разрешает реализацию до подготовки Git/worktree; коммиты остаются ручными.
