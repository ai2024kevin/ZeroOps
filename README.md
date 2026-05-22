# ZeroOps Incident Copilot

ZeroOps Incident Copilot — веб-панель для наблюдения за сервисами, регистрации событий, сборки инцидентов, запуска ИИ-диагностики и аудита действий. Проект сделан как выпускная работа: пользовательский сценарий строится вокруг цепочки `события -> инцидент -> AI-диагноз -> аудит`.

Система не выполняет автоматическое восстановление инфраструктуры. Она собирает факты, помогает сформулировать гипотезу причины сбоя и явно помечает случаи, где нужен ручной review.

## 💼 Ценность для бизнеса

Для команд, управляющих сервисами и инфраструктурой: ZeroOps заменяет хаотичный разбор инцидентов структурированным процессом. События → инцидент → AI-диагноз → аудит. Сокращает время на поиск причины сбоя, документирует каждое действие, снижает риск повторения ошибок. Демонстрация компетенции в построении AI-усиленных операционных панелей.

## Возможности

- Просмотр событий сервисов с фильтрами по уровню и источнику.
- Создание инцидента из двух и более связанных событий.
- Просмотр инцидентов в master-detail интерфейсе.
- Запуск AI-диагностики инцидента с сохранением результата.
- Автоматическое выставление `needs_review`, если данных мало, уверенность низкая или LLM недоступна.
- Просмотр сервисов, найденных collector sidecar через Docker Engine API.
- Аудит пользовательских и системных действий.
- HTTP API для интеграций и проверки задания.
- Docker Compose запуск frontend и collector.

## Архитектура

Приложение состоит из трёх основных частей.

### Frontend

React + Vite + TypeScript. UI реализован как тёмная операционная панель с разделами:

- `События`
- `Инциденты`
- `Сервисы`
- `Аудит`

Frontend подключается к Convex через `VITE_CONVEX_URL`. Для демонстрационного self-hosted окружения можно включить `VITE_DEV_AUTH_BYPASS=true`, чтобы не использовать сломанную локальную авторизацию. Для публичного/production режима bypass должен быть выключен.

### Backend

Backend реализован на Convex:

- database tables для сервисов, событий, инцидентов, диагнозов и аудита;
- queries/mutations/actions для UI;
- HTTP routes для внешнего API;
- OpenAI вызов для диагностики инцидентов;
- audit trail для ключевых операций.

Convex может быть cloud или self-hosted. Репозиторий не содержит реальные deployment URLs, admin keys или OpenAI keys.

### Collector

Collector — Node.js sidecar, который читает Docker Engine API через `/var/run/docker.sock`, нормализует контейнеры в сервисы и отправляет snapshot в Convex HTTP endpoint.

Collector работает read-only относительно Docker: он читает список контейнеров, inspect и опционально tail logs. Он не делает restart, stop, deploy или shell remediation.

## Технологии

- Node.js 22+
- React
- Vite
- TypeScript
- Convex
- Convex Auth
- OpenAI API
- Vitest
- Playwright
- Docker
- nginx

## Переменные окружения

Скопируйте `.env.example` в `.env.local` и заполните значения для своего окружения.

```bash
VITE_CONVEX_URL=https://your-convex-api.example.com
VITE_DEV_AUTH_BYPASS=false
CONVEX_SELF_HOSTED_URL=https://your-convex-api.example.com
CONVEX_SELF_HOSTED_ADMIN_KEY=replace-with-self-hosted-admin-key
COLLECTOR_TARGET_URL=https://your-convex-site.example.com/api/v1/collector/ingest
COLLECTOR_API_KEY=replace-with-random-collector-secret
COLLECTOR_INTERVAL_SECONDS=60
COLLECTOR_INCLUDE_LOGS=false
COLLECTOR_LOG_TAIL=80
```

### Важные правила по секретам

- Не коммитьте `.env`, `.env.local`, `.env.production` и другие реальные env-файлы.
- Не коммитьте `CONVEX_SELF_HOSTED_ADMIN_KEY`.
- Не коммитьте `OPENAI_API_KEY`.
- Не коммитьте реальные collector keys.
- OpenAI key задаётся в окружении Convex deployment, а не в frontend env.
- В публичных примерах используйте только placeholder-значения.

## Настройка Convex

Установите зависимости:

```bash
npm install
```

Для локальной разработки с Convex CLI:

```bash
npm run convex:dev
```

Для одноразовой синхронизации функций:

```bash
npm run convex:once
```

Для self-hosted Convex укажите в локальном env:

```bash
CONVEX_SELF_HOSTED_URL=https://your-convex-api.example.com
CONVEX_SELF_HOSTED_ADMIN_KEY=replace-with-self-hosted-admin-key
```

OpenAI переменные задаются на стороне Convex deployment:

```bash
npx convex env set OPENAI_API_KEY <your-key>
npx convex env set OPENAI_MODEL gpt-4.1-mini
```

Если используется другой OpenAI-compatible gateway, дополнительно задайте `OPENAI_BASE_URL` в окружении Convex.

## Локальный запуск frontend

```bash
npm install
npm run dev
```

После запуска Vite откройте URL, который напечатает dev server.

Для демонстрации без auth можно временно включить:

```bash
VITE_DEV_AUTH_BYPASS=true
```

Не используйте bypass как production-настройку.

## Запуск collector локально

```bash
npm --prefix collector install
npm --prefix collector run build
npm --prefix collector start
```

Перед запуском collector должны быть заданы:

```bash
COLLECTOR_TARGET_URL=https://your-convex-site.example.com/api/v1/collector/ingest
COLLECTOR_API_KEY=replace-with-random-collector-secret
```

На Linux collector ожидает Docker socket по умолчанию:

```bash
/var/run/docker.sock
```

Если socket находится в другом месте, задайте `DOCKER_SOCKET`.

## Docker Compose

Docker Compose поднимает два сервиса:

- `frontend` — production-сборка React-приложения под nginx;
- `collector` — sidecar для чтения Docker-сервисов и отправки snapshot в backend.

Перед сборкой Docker-образа frontend соберите статический bundle локально. Vite подставляет `VITE_*` переменные во время build, поэтому env должен быть задан до `npm run build`.

```bash
npm run build
```

Запуск:

```bash
docker compose up -d --build
```

Остановка:

```bash
docker compose down
```

Просмотр статуса:

```bash
docker compose ps
docker compose logs --tail=100 collector
```

Frontend по умолчанию публикуется на:

```bash
http://localhost:8080
```

Docker Compose читает значения из локального `.env` или окружения shell. Не добавляйте реальные env-файлы в Git.

## HTTP API

Backend публикует HTTP routes через Convex site/actions endpoint.

### Health

```http
GET /api/v1/health
```

Возвращает состояние Convex, auth, collector/docker status и LLM configuration.

### Events

```http
GET /api/v1/events?service=<service>&level=<info|warning|error>
POST /api/v1/events
```

`POST /api/v1/events` принимает ручное событие:

```json
{
  "service": "payment-api",
  "level": "error",
  "message": "Payment timeout spike",
  "ts": "2026-05-07T10:00:00.000Z"
}
```

### Incidents

```http
GET /api/v1/incidents
POST /api/v1/incidents
```

Создание инцидента требует минимум два события:

```json
{
  "title": "Payment degradation",
  "eventIds": ["event-id-1", "event-id-2"]
}
```

### AI Diagnosis

```http
POST /api/v1/ai/diagnose
POST /api/v1/diagnoses/run
```

AI diagnosis возвращает структурированный JSON с гипотезой причины, уровнем confidence, affected services, evidence, next steps, missing data и `needs_review`.

### Collector Ingest

```http
POST /api/v1/collector/ingest
```

Collector отправляет snapshot сервисов. Endpoint должен быть защищён collector key на уровне deployment configuration.

### Audit

```http
GET /api/v1/audit-runs
```

Возвращает последние audit records.

## AI Diagnosis Contract

LLM должна вернуть JSON следующей формы:

```json
{
  "root_cause_hypothesis": "string",
  "confidence": "high | medium | low",
  "affected_services": ["string"],
  "evidence": ["string"],
  "next_steps": ["string"],
  "missing_data": ["string"],
  "needs_review": true,
  "review_reason": "string"
}
```

Если ответ невалидный, данных недостаточно или уверенность низкая, система сохраняет safe fallback с `needs_review=true`.

## Тестовые данные

В репозитории есть JSONL-набор демонстрационных событий. Каждая строка — отдельный JSON object с сервисом, уровнем, сообщением и timestamp. Его можно использовать для ручной проверки сценария создания инцидента.

## Проверка качества

Unit и integration tests:

```bash
npm test
```

Production build frontend:

```bash
npm run build
```

Build collector:

```bash
npm run collector:build
```

Полный локальный набор проверок без browser E2E:

```bash
npm test
npm run build
npm run collector:build
```

Playwright E2E запускается отдельно, когда подняты frontend и backend окружение:

```bash
npm run test:e2e
```

## Безопасность

- Секреты не должны храниться в репозитории.
- Collector key должен быть случайным секретом и ротироваться при утечке.
- Docker socket монтируется read-only в compose.
- Collector не выполняет управляющие Docker операции.
- Frontend получает только public client configuration.
- OpenAI key хранится только в backend/Convex environment.
- Auth bypass предназначен только для локальной демонстрации.
- Реальные deployment URLs и admin keys не должны попадать в README, Dockerfile, compose или тестовые данные.

## Типовой пользовательский сценарий

1. Открыть панель.
2. Перейти в раздел `События`.
3. Выбрать несколько связанных событий.
4. Создать инцидент.
5. Перейти в раздел `Инциденты`.
6. Открыть инцидент и запустить AI-диагностику.
7. Проверить гипотезу причины, evidence и next steps.
8. Проверить audit trail в разделе `Аудит`.

## Статус проекта

Проект является учебным MVP. Он демонстрирует архитектуру incident copilot и безопасный human-in-the-loop подход к AI-диагностике. Для production-использования потребуются полноценная авторизация, rate limiting, проверка collector signature, отдельная observability pipeline и deployment hardening.

## 📄 Лицензия

MIT
