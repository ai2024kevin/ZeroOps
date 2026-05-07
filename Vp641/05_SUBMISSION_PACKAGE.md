# Пакет сдачи

## Основные ссылки

Репозиторий:

https://github.com/ai2024kevin/ZeroOps

README:

https://github.com/ai2024kevin/ZeroOps#readme

Демо-видео 2-4 минуты:

`TODO: добавить ссылку после записи`

Видео защиты 5-7 минут:

`TODO: добавить ссылку после записи`

## Файлы, которые закрывают требования

- `README.md` — инструкция запуска, env, Docker, API, безопасность.
- `.env.example` — пример env без секретов.
- `Dockerfile.web` — frontend/nginx image.
- `Dockerfile.collector` — collector sidecar image.
- `docker-compose.yml` — запуск frontend и collector.
- `tests_data/events.jsonl` — 10 тестовых входов.
- `convex/` — backend, database schema, HTTP API, AI operations, audit.
- `src/` — frontend web panel.
- `src/features/incidents/exportIncident.ts` — экспорт выбранного инцидента в JSON/CSV.
- `collector/` — Docker/systemd collector.
- `Vp641/01_HOMEWORK_REPORT.md` — отчет по шаблону урока.
- `Vp641/02_DEMO_VIDEO_SCRIPT.md` — шаблон демо-видео.
- `Vp641/03_DEFENSE_VIDEO_SCRIPT.md` — шаблон защиты.
- `Vp641/04_PLATFORM_ANSWER_DRAFT.md` — текст для поля ответа на платформе.

## Что надо сделать вручную перед отправкой

1. Записать демо-видео 2-4 минуты по `02_DEMO_VIDEO_SCRIPT.md`.
2. Записать защиту 5-7 минут по `03_DEFENSE_VIDEO_SCRIPT.md`.
3. Загрузить видео в выбранное хранилище.
4. Вставить ссылки на видео в `04_PLATFORM_ANSWER_DRAFT.md`.
5. При необходимости прикрепить report-файлы к ответу.
6. Отправлять на платформу только после явной команды пользователя.

## Проверка безопасности перед отправкой

- Не прикладывать `.env.local`.
- Не показывать в видео OpenAI key.
- Не показывать Convex admin key.
- Не показывать GitHub token.
- Не прикладывать `test-results/`, screenshots с секретами, локальные logs.

## Проверка готовности

- Репозиторий доступен публично.
- README открывается.
- `.env.example` не содержит реальных секретов.
- Docker configuration не содержит hardcoded real keys.
- Тестовые данные присутствуют.
- Отчет заполнен.
- Сценарии видео подготовлены.
