# Hotel Booking API

![Node.js](https://img.shields.io/badge/Node.js-24_LTS-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)

REST API для системы бронирования гостиничных номеров. Курсовая работа по ПМ4 «Разработка браузерных приложений», специальность 06130100 «Программное обеспечение (по видам)».

Приложение позволяет просматривать номера и типы номеров, регистрироваться, входить в систему и бронировать номера на даты. Администратор управляет номерами, типами номеров и ролями пользователей. Данные хранятся в PostgreSQL, доступ к ним идёт через Prisma ORM.

## Содержание

1. [Стек технологий](#стек-технологий)
2. [ER-диаграмма](#er-диаграмма)
3. [Архитектура и структура проекта](#архитектура-и-структура-проекта)
4. [Установка и запуск](#установка-и-запуск)
5. [Переменные окружения](#переменные-окружения)
6. [Команды npm](#команды-npm)
7. [Тесты](#тесты)
8. [Тестовые учётные записи](#тестовые-учётные-записи)
9. [Аутентификация: как получить JWT](#аутентификация-как-получить-jwt)
10. [Как проверить права: 401, 403, успех](#как-проверить-права-401-403-успех)
11. [Матрица прав](#матрица-прав)
12. [Общие правила API](#общие-правила-api)
13. [Справочник эндпоинтов](#справочник-эндпоинтов)
14. [Безопасность](#безопасность)
15. [Готовые запросы для проверки](#готовые-запросы-для-проверки)

## Стек технологий

| Назначение      | Технология                              |
| --------------- | --------------------------------------- |
| Платформа       | Node.js 24 LTS (JavaScript, ES Modules) |
| Веб-фреймворк   | Express 5                               |
| ORM             | Prisma 7 + адаптер `@prisma/adapter-pg` |
| База данных     | PostgreSQL                              |
| Валидация       | zod                                     |
| Пароли          | argon2 (Argon2id)                       |
| Токены          | jsonwebtoken (JWT, алгоритм HS256)      |
| Защита          | helmet, cors, express-rate-limit        |
| Конфигурация    | dotenv                                  |
| Качество кода   | ESLint (flat config), Prettier          |
| Тесты           | node:test, supertest                    |
| Контроль версий | Git, GitHub                             |

## ER-диаграмма

Диаграмма в виде картинки: [docs/er-diagram.png](docs/er-diagram.png).

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : "оформляет"
    ROOM_TYPES ||--o{ ROOMS : "классифицирует"
    ROOMS ||--o{ BOOKINGS : "бронируется в"

    USERS {
        int id PK
        string email UK
        string name
        string passwordHash
        Role role "USER или ADMIN"
        datetime createdAt
    }

    ROOM_TYPES {
        int id PK
        string name UK
        string description "может быть пустым"
    }

    ROOMS {
        int id PK
        string number UK
        int floor
        int capacity
        decimal pricePerNight "Decimal(10,2)"
        boolean isActive
        int roomTypeId FK
    }

    BOOKINGS {
        int id PK
        int userId FK
        int roomId FK
        date checkIn
        date checkOut
        int guestsCount
        decimal totalPrice "Decimal(10,2)"
        BookingStatus status "PENDING, CONFIRMED, CANCELLED, COMPLETED"
        datetime createdAt
    }
```

Обозначения: `PK` — первичный ключ, `FK` — внешний ключ, `UK` — уникальное значение. `||--o{` означает связь «один ко многим»: у одного пользователя может быть много броней (или ни одной), у одного типа — много номеров, в одном номере — много броней.

### Таблицы

| Таблица      | Модель Prisma | Назначение                             |
| ------------ | ------------- | -------------------------------------- |
| `users`      | `User`        | Пользователи и администраторы          |
| `room_types` | `RoomType`    | Типы номеров (Standard, Deluxe, Suite) |
| `rooms`      | `Room`        | Номера гостиницы                       |
| `bookings`   | `Booking`     | Бронирования номеров пользователями    |

### Перечисления (enum)

| Enum            | Значения                                         | Где используется                           |
| --------------- | ------------------------------------------------ | ------------------------------------------ |
| `Role`          | `USER`, `ADMIN`                                  | `users.role` (по умолчанию `USER`)         |
| `BookingStatus` | `PENDING`, `CONFIRMED`, `CANCELLED`, `COMPLETED` | `bookings.status` (по умолчанию `PENDING`) |

### Правила целостности

- Внешние ключи `bookings.userId`, `bookings.roomId` и `rooms.roomTypeId` работают в режиме `onDelete: Restrict`. Нельзя удалить пользователя, номер или тип номера, на которые есть ссылки. API в этих случаях отвечает `409`.
- Индексы на `bookings`: `(roomId, checkIn, checkOut)` для быстрой проверки пересечений дат и `(userId)` для выборки броней пользователя.
- Поля `checkIn` и `checkOut` хранятся как даты без времени (`@db.Date`), деньги как `Decimal(10,2)`.

## Архитектура и структура проекта

Запрос проходит по слоям:

```
HTTP-запрос → Route → Middleware → Controller → Service → Prisma → PostgreSQL
```

| Слой       | Каталог                                        | Ответственность                                                  |
| ---------- | ---------------------------------------------- | ---------------------------------------------------------------- |
| Route      | `src/routes`                                   | Адреса и порядок middleware (`requireAuth`, `validate`)          |
| Middleware | `src/middleware`                               | Аутентификация, роли, валидация, лимиты, обработка ошибок        |
| Controller | `src/controllers`                              | Принимает запрос, вызывает сервис, отправляет ответ (без логики) |
| Service    | `src/services`                                 | Вся бизнес-логика и обращения к базе                             |
| Prisma     | `src/config/prisma.js`, `prisma/schema.prisma` | Доступ к PostgreSQL                                              |

```
hotel-booking-api/
├── docs/
│   └── requests.http            готовые запросы (расширение REST Client)
├── prisma/
│   ├── migrations/              миграции базы данных
│   ├── schema.prisma            описание моделей
│   └── seed.js                  тестовые данные
├── src/
│   ├── config/                  env.js (проверка .env), prisma.js (клиент БД)
│   ├── controllers/             auth, booking, room, roomType, user
│   ├── middleware/              adminOnly, authRateLimiter, errorHandler,
│   │                            notFound, requireAuth, requireRole, validate
│   ├── routes/                  auth, booking, room, roomType, user, index
│   ├── services/                auth, booking, room, roomType, user
│   ├── utils/                   AppError, formatZodIssues, pagination, publicUser
│   ├── validators/              схемы zod (auth, booking, common, room, roomType, user)
│   ├── app.js                   сборка приложения Express (без listen)
│   └── server.js                запуск сервера и корректное завершение
├── tests/                       автотесты (node:test + supertest)
├── .env.example                 пример переменных окружения
├── .env.test.example            пример переменных для тестов
├── eslint.config.js
├── package.json
└── prisma.config.ts             настройки Prisma CLI
```

Каталог `src/generated/` создаётся командой `npm run db:generate` (клиент Prisma) и в репозиторий не попадает.

## Установка и запуск

Docker в проекте не используется: PostgreSQL устанавливается локально.

### 1. Что нужно установить

1. **Node.js 24 LTS** (минимум 22.18) с [nodejs.org](https://nodejs.org). Проверка: `node -v`.
2. **Git** с [git-scm.com](https://git-scm.com). Проверка: `git --version`.
3. **PostgreSQL** с [postgresql.org](https://www.postgresql.org/download/). Установщик для Windows включает pgAdmin 4. При установке запомните пароль пользователя `postgres`. Порт оставьте по умолчанию (5432).

### 2. Создать базу данных

В pgAdmin 4: `Servers` → `PostgreSQL` → правый клик на `Databases` → `Create` → `Database…`, имя `hotel_booking`. Таблицы создаются миграцией, вручную их создавать не нужно.

То же командой (если `psql` доступен в терминале):

```bash
psql -U postgres -c "CREATE DATABASE hotel_booking;"
```

### 3. Скачать проект и установить зависимости

```bash
git clone https://github.com/harvkirii/hotel-booking-api.git
cd hotel-booking-api
npm install
```

### 4. Настроить `.env`

```bash
# macOS / Linux / Git Bash
cp .env.example .env
```

```powershell
# Windows PowerShell
copy .env.example .env
```

Откройте `.env` и замените значения-заглушки:

- `your_db_password` в `DATABASE_URL` — пароль пользователя `postgres`;
- `JWT_SECRET` — длинная случайная строка (не короче 32 символов). Получить её можно командой:

  ```bash
  node -p "require('node:crypto').randomBytes(48).toString('hex')"
  ```

- `SEED_ADMIN_EMAIL` и `SEED_ADMIN_PASSWORD` — email и пароль администратора, которого создаст seed (пароль не короче 8 символов).

Файл `.env` находится в `.gitignore` и в репозиторий не попадает.

### 5. Подготовить базу

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

| Команда               | Что делает                                     | Ожидаемый результат                                           |
| --------------------- | ---------------------------------------------- | ------------------------------------------------------------- |
| `npm run db:generate` | Создаёт клиент Prisma в `src/generated/prisma` | `Generated Prisma Client`                                     |
| `npm run db:migrate`  | Применяет миграции и создаёт таблицы           | `Your database is now in sync with your schema`               |
| `npm run db:seed`     | Заполняет базу тестовыми данными               | `Seed completed: 3 users, 3 room types, 10 rooms, 5 bookings` |

Seed можно запускать повторно: дубликаты не создаются.

### 6. Запустить API

```bash
npm run dev
```

В терминале появится `Server is running on http://localhost:3000`. Проверка в другом терминале:

```bash
curl http://localhost:3000/api/health
```

Ответ: `{"status":"ok"}`.

Режим `npm run dev` перезапускает сервер при изменении файлов. Обычный запуск: `npm start`.

## Переменные окружения

| Переменная            | Обязательна | Описание                                         | Пример                                                                    |
| --------------------- | ----------- | ------------------------------------------------ | ------------------------------------------------------------------------- |
| `DATABASE_URL`        | да          | Строка подключения к PostgreSQL                  | `postgresql://postgres:пароль@localhost:5432/hotel_booking?schema=public` |
| `PORT`                | нет (3000)  | Порт сервера                                     | `3000`                                                                    |
| `JWT_SECRET`          | да          | Секрет подписи JWT, минимум 32 символа           | случайная строка                                                          |
| `JWT_EXPIRES_IN`      | нет (`1h`)  | Срок жизни токена                                | `1h`                                                                      |
| `CORS_ORIGIN`         | да          | Разрешённый адрес фронтенда                      | `http://localhost:5173`                                                   |
| `SEED_ADMIN_EMAIL`    | для seed    | Email администратора                             | `admin@example.com`                                                       |
| `SEED_ADMIN_PASSWORD` | для seed    | Пароль администратора, минимум 8 символов        | ваш пароль                                                                |
| `AUTH_RATE_LIMIT_MAX` | нет (10)    | Лимит запросов на регистрацию и вход за 15 минут | `10`                                                                      |

Если `JWT_SECRET` короче 32 символов или нет `DATABASE_URL`, приложение не запускается и выводит `Invalid environment variables`.

## Команды npm

| Команда               | Назначение                                                           |
| --------------------- | -------------------------------------------------------------------- |
| `npm run dev`         | Запуск с автоперезапуском                                            |
| `npm start`           | Обычный запуск                                                       |
| `npm run lint`        | Проверка кода ESLint                                                 |
| `npm run format`      | Форматирование Prettier                                              |
| `npm test`            | Автотесты (на отдельной тестовой базе)                               |
| `npm run db:generate` | Генерация клиента Prisma                                             |
| `npm run db:migrate`  | Создание и применение миграций                                       |
| `npm run db:seed`     | Тестовые данные                                                      |
| `npm run db:reset`    | Полное пересоздание базы и повторное заполнение (удаляет все данные) |

## Тесты

Тесты работают на **отдельной базе** `hotel_booking_test`, чтобы не трогать рабочие данные.

1. Создайте пустую базу `hotel_booking_test` (в pgAdmin или через `psql`).
2. Скопируйте `.env.test.example` в `.env.test` и замените `your_db_password` на пароль PostgreSQL:

   ```bash
   cp .env.test.example .env.test
   ```

3. Запустите:

   ```bash
   npm test
   ```

Перед тестами база сама пересоздаётся (`prisma migrate reset`) и заполняется seed. Скрипт откажется работать, если имя базы не оканчивается на `_test`, поэтому рабочая база защищена от случайного сброса.

Что проверяют тесты: регистрацию (201, дубликат 409, игнорирование `role`, невалидные данные 400), вход (200, 401), доступ без токена (401), доступ обычного пользователя к админским маршрутам (403), создание номера администратором, полный CRUD бронирований, пересечение дат (409), доступ к чужим броням (403), фильтры и `include roomType` в `GET /api/rooms`, ответы 404, отсутствие `passwordHash` в ответах, валидацию (общий слой).

В конце вывода должно быть `fail 0`.

## Тестовые учётные записи

Создаются командой `npm run db:seed` (только демо-данные для локальной базы; не запускайте seed на рабочем сервере).

| Роль  | Email                                        | Пароль                                          |
| ----- | -------------------------------------------- | ----------------------------------------------- |
| ADMIN | значение `SEED_ADMIN_EMAIL` из вашего `.env` | значение `SEED_ADMIN_PASSWORD` из вашего `.env` |
| USER  | `anna@example.com`                           | `User12345`                                     |
| USER  | `boris@example.com`                          | `User12345`                                     |

Seed создаёт также 3 типа номеров (Standard, Deluxe, Suite), 10 номеров (101–104, 201–204, 301–302) и 5 броней в разных статусах.

Пароль администратора хранится только в вашем `.env`.

## Аутентификация: как получить JWT

1. Зарегистрируйтесь (по желанию) или возьмите учётную запись из seed.
2. Выполните вход: `POST /api/auth/login`. В ответе придёт `accessToken`.
3. Передавайте токен в заголовке `Authorization: Bearer <accessToken>` в каждом защищённом запросе.

Токен действует `JWT_EXPIRES_IN` (по умолчанию 1 час). Когда он истечёт, сервер ответит `401`, и нужно войти заново. Роль пользователя при каждом запросе читается из базы, поэтому смена роли действует сразу.

**PowerShell:**

```powershell
$login = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/auth/login `
  -ContentType 'application/json' `
  -Body '{"email":"anna@example.com","password":"User12345"}'
$token = $login.accessToken

# защищённый маршрут: профиль
Invoke-RestMethod -Uri http://localhost:3000/api/auth/me -Headers @{ Authorization = "Bearer $token" }
```

**curl (macOS / Linux / Git Bash):**

```bash
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"anna@example.com","password":"User12345"}'

curl -s http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer <accessToken>"
```

Вместо `<accessToken>` подставьте токен из ответа на вход. В Windows PowerShell команду `curl` лучше не использовать (там она означает другое), применяйте `Invoke-RestMethod` или `curl.exe`.

## Как проверить права: 401, 403, успех

Все три случая показываются на одном маршруте `POST /api/rooms` (создание номера доступно только администратору). Сначала получите токены `$userToken` (обычный пользователь, например `anna@example.com`) и `$adminToken` (администратор из `.env`) способом из предыдущего раздела.

```powershell
$room = '{"number":"105","floor":1,"capacity":2,"pricePerNight":15500,"roomTypeId":1}'

# 1. Гость, без токена: 401
Invoke-WebRequest -Method Post -Uri http://localhost:3000/api/rooms -ContentType 'application/json' -Body $room -SkipHttpErrorCheck | Select-Object StatusCode, Content

# 2. Обычный пользователь: 403
Invoke-WebRequest -Method Post -Uri http://localhost:3000/api/rooms -ContentType 'application/json' -Body $room -Headers @{ Authorization = "Bearer $userToken" } -SkipHttpErrorCheck | Select-Object StatusCode, Content

# 3. Администратор: 201
Invoke-WebRequest -Method Post -Uri http://localhost:3000/api/rooms -ContentType 'application/json' -Body $room -Headers @{ Authorization = "Bearer $adminToken" } -SkipHttpErrorCheck | Select-Object StatusCode, Content
```

Ожидаемые результаты:

| Кто                  | Код | `error.code`                    |
| -------------------- | --- | ------------------------------- |
| Гость                | 401 | `UNAUTHORIZED`                  |
| Обычный пользователь | 403 | `FORBIDDEN`                     |
| Администратор        | 201 | (создан номер, в ответе `data`) |

Аналогично проверяется доступ к чужой брони: пользователь получает `403` на `GET /api/bookings/:id` чужой брони, администратор получает `200`.

## Матрица прав

| Действие                                              |   Гость   |                        USER                         | ADMIN |
| ----------------------------------------------------- | :-------: | :-------------------------------------------------: | :---: |
| Проверка работы (`GET /api/health`)                   |    да     |                         да                          |  да   |
| Регистрация и вход                                    |    да     |                         да                          |  да   |
| Свой профиль (`GET /api/auth/me`)                     | нет (401) |                         да                          |  да   |
| Просмотр типов номеров и номеров                      |    да     |                         да                          |  да   |
| Создание, изменение, удаление типов номеров и номеров | нет (401) |                      нет (403)                      |  да   |
| Создание брони                                        | нет (401) |                         да                          |  да   |
| Список броней                                         | нет (401) |                     только свои                     |  все  |
| Просмотр брони по `id`                                | нет (401) |                    только своей                     | любой |
| Изменение брони: даты, число гостей, отмена           | нет (401) | только своей, пока статус `PENDING` или `CONFIRMED` | любой |
| Изменение брони: любой другой статус                  | нет (401) |                      нет (403)                      |  да   |
| Удаление брони                                        | нет (401) |                    только своей                     | любой |
| Список пользователей                                  | нет (401) |                      нет (403)                      |  да   |
| Смена роли пользователя                               | нет (401) |                      нет (403)                      |  да   |

## Общие правила API

- Базовый адрес: `http://localhost:3000/api`. Все запросы и ответы в формате JSON (`Content-Type: application/json`).
- Защищённые маршруты требуют заголовок `Authorization: Bearer <accessToken>`.
- Тело запроса не более 10 КБ. Неизвестные поля в теле и параметрах отбрасываются.
- Даты передаются в формате `YYYY-MM-DD` (например, `2027-05-10`). В ответах даты приходят в формате ISO (`2027-05-10T00:00:00.000Z`).
- Денежные значения (`pricePerNight`, `totalPrice`) приходят строками (`"15000"`), чтобы не терять точность.
- Для маршрутов, где `id` в адресе, значение должно быть положительным целым числом, иначе `400`.

### Формат ответов

Один объект и список типов номеров: `{ "data": ... }`. Список с пагинацией: `{ "data": [...], "meta": {...} }`. Удаление: `{ "message": "..." }`. Исключение — вход: `{ accessToken, tokenType, user }`.

### Пагинация

Параметры query: `page` (от 1, по умолчанию 1) и `limit` (от 1 до 50, по умолчанию 10). Ответ содержит:

```json
"meta": { "page": 1, "limit": 10, "total": 10, "totalPages": 1 }
```

### Формат ошибок

Все ошибки приходят в одном формате:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [{ "field": "email", "message": "Invalid email address" }]
  }
}
```

`details` содержит список ошибок полей для `VALIDATION_ERROR` и `null` для остальных ошибок.

| HTTP | `error.code`        | Когда возникает                                                     |
| ---- | ------------------- | ------------------------------------------------------------------- |
| 400  | `VALIDATION_ERROR`  | Неверные поля, типы, значения, правила дат                          |
| 400  | `BAD_REQUEST`       | Невалидный JSON, слишком большое тело                               |
| 401  | `UNAUTHORIZED`      | Нет токена, токен неверный или просрочен, неверный email или пароль |
| 403  | `FORBIDDEN`         | Недостаточно прав                                                   |
| 404  | `NOT_FOUND`         | Объект или маршрут не найден                                        |
| 409  | `CONFLICT`          | Дубликат, пересечение дат, удаление связанных данных                |
| 429  | `TOO_MANY_REQUESTS` | Превышен лимит запросов на регистрацию и вход (10 за 15 минут)      |
| 500  | `INTERNAL_ERROR`    | Внутренняя ошибка сервера (детали клиенту не раскрываются)          |

Ответы `401`, `403` и `404` на маршруты с `id` и защитой одинаковы для всех эндпоинтов ниже, поэтому в таблицах ошибок приведены только характерные для эндпоинта случаи, а общий пример для каждого кода дан здесь:

```json
{ "error": { "code": "UNAUTHORIZED", "message": "Authentication required", "details": null } }
{ "error": { "code": "FORBIDDEN", "message": "Access denied", "details": null } }
{ "error": { "code": "NOT_FOUND", "message": "Route GET /api/unknown not found", "details": null } }
```

## Справочник эндпоинтов

Всего реализовано 21 эндпоинт.

| Группа         | Эндпоинты                                                                                                                           |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Служебные      | `GET /api/health`                                                                                                                   |
| Аутентификация | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`                                                               |
| Типы номеров   | `GET /api/room-types`, `GET /api/room-types/:id`, `POST /api/room-types`, `PATCH /api/room-types/:id`, `DELETE /api/room-types/:id` |
| Номера         | `GET /api/rooms`, `GET /api/rooms/:id`, `POST /api/rooms`, `PATCH /api/rooms/:id`, `DELETE /api/rooms/:id`                          |
| Бронирования   | `GET /api/bookings`, `GET /api/bookings/:id`, `POST /api/bookings`, `PATCH /api/bookings/:id`, `DELETE /api/bookings/:id`           |
| Пользователи   | `GET /api/users`, `PATCH /api/users/:id/role`                                                                                       |

### Служебные

#### GET /api/health

|            |                               |
| ---------- | ----------------------------- |
| Назначение | Проверка, что сервер работает |
| Доступ     | Все (гость)                   |
| Заголовки  | нет                           |
| Параметры  | нет                           |
| Успех      | `200 OK`                      |

Response Body:

```json
{ "status": "ok" }
```

### Аутентификация

#### POST /api/auth/register

|            |                                                                                      |
| ---------- | ------------------------------------------------------------------------------------ |
| Назначение | Регистрация нового пользователя. Роль всегда `USER`: поле `role` в теле игнорируется |
| Доступ     | Все (гость). Лимит: 10 запросов за 15 минут                                          |
| Заголовки  | `Content-Type: application/json`                                                     |
| Параметры  | нет                                                                                  |
| Успех      | `201 Created`                                                                        |

Поля тела: `email` (корректный email, приводится к нижнему регистру), `name` (2–50 символов), `password` (8–72 символа).

Request Body:

```json
{
  "email": "student@example.com",
  "name": "Student",
  "password": "Password123"
}
```

Response Body:

```json
{
  "data": {
    "id": 4,
    "email": "student@example.com",
    "name": "Student",
    "role": "USER",
    "createdAt": "2026-12-06T10:00:00.000Z"
  }
}
```

Ошибки:

| Код | Когда                     | Пример `message`                                                   |
| --- | ------------------------- | ------------------------------------------------------------------ |
| 400 | Неверные данные           | `Validation failed` (в `details` поля `email`, `name`, `password`) |
| 409 | Email уже зарегистрирован | `Resource already exists`                                          |
| 429 | Превышен лимит запросов   | `Too many requests, please try again later`                        |

#### POST /api/auth/login

|            |                                             |
| ---------- | ------------------------------------------- |
| Назначение | Вход и получение JWT (HS256)                |
| Доступ     | Все (гость). Лимит: 10 запросов за 15 минут |
| Заголовки  | `Content-Type: application/json`            |
| Параметры  | нет                                         |
| Успех      | `200 OK`                                    |

Request Body:

```json
{
  "email": "anna@example.com",
  "password": "User12345"
}
```

Response Body:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.<payload>.<signature>",
  "tokenType": "Bearer",
  "user": {
    "id": 2,
    "email": "anna@example.com",
    "name": "Anna",
    "role": "USER",
    "createdAt": "2026-12-01T09:00:00.000Z"
  }
}
```

Ошибки:

| Код | Когда                                                        | Пример `message`                            |
| --- | ------------------------------------------------------------ | ------------------------------------------- |
| 400 | Неверный формат данных                                       | `Validation failed`                         |
| 401 | Неверный email или пароль (ответ одинаковый в обоих случаях) | `Invalid email or password`                 |
| 429 | Превышен лимит запросов                                      | `Too many requests, please try again later` |

#### GET /api/auth/me

|            |                                       |
| ---------- | ------------------------------------- |
| Назначение | Профиль текущего пользователя         |
| Доступ     | USER, ADMIN                           |
| Заголовки  | `Authorization: Bearer <accessToken>` |
| Параметры  | нет                                   |
| Успех      | `200 OK`                              |

Response Body:

```json
{
  "data": {
    "id": 2,
    "email": "anna@example.com",
    "name": "Anna",
    "role": "USER",
    "createdAt": "2026-12-01T09:00:00.000Z"
  }
}
```

Ошибки:

| Код | Когда                        | Пример `message`           |
| --- | ---------------------------- | -------------------------- |
| 401 | Нет токена                   | `Authentication required`  |
| 401 | Токен неверный или просрочен | `Invalid or expired token` |

### Типы номеров

#### GET /api/room-types

|            |                           |
| ---------- | ------------------------- |
| Назначение | Список всех типов номеров |
| Доступ     | Все (гость)               |
| Заголовки  | нет                       |
| Параметры  | нет                       |
| Успех      | `200 OK`                  |

Response Body:

```json
{
  "data": [
    { "id": 1, "name": "Standard", "description": "Comfortable room with all essential amenities" },
    { "id": 2, "name": "Deluxe", "description": "Spacious room with a city view and a work area" },
    { "id": 3, "name": "Suite", "description": "Large suite with a separate living room" }
  ]
}
```

#### GET /api/room-types/:id

|                |                            |
| -------------- | -------------------------- |
| Назначение     | Тип номера по `id`         |
| Доступ         | Все (гость)                |
| Заголовки      | нет                        |
| Параметры пути | `id` — положительное целое |
| Успех          | `200 OK`                   |

Response Body:

```json
{
  "data": {
    "id": 1,
    "name": "Standard",
    "description": "Comfortable room with all essential amenities"
  }
}
```

Ошибки:

| Код | Когда         | Пример `message`                  |
| --- | ------------- | --------------------------------- |
| 400 | `id` не число | `Validation failed`               |
| 404 | Тип не найден | `Room type with id 999 not found` |

#### POST /api/room-types

|            |                                                                         |
| ---------- | ----------------------------------------------------------------------- |
| Назначение | Создание типа номера                                                    |
| Доступ     | ADMIN                                                                   |
| Заголовки  | `Authorization: Bearer <accessToken>`, `Content-Type: application/json` |
| Параметры  | нет                                                                     |
| Успех      | `201 Created`                                                           |

Поля тела: `name` (2–50 символов, уникально), `description` (необязательно, 1–500 символов или `null`).

Request Body:

```json
{ "name": "Family", "description": "Room for families with children" }
```

Response Body:

```json
{
  "data": { "id": 4, "name": "Family", "description": "Room for families with children" }
}
```

Ошибки:

| Код | Когда                   | Пример `message`          |
| --- | ----------------------- | ------------------------- |
| 400 | Неверные данные         | `Validation failed`       |
| 401 | Нет токена              | `Authentication required` |
| 403 | Не администратор        | `Access denied`           |
| 409 | Название уже существует | `Resource already exists` |

#### PATCH /api/room-types/:id

|                |                                                                         |
| -------------- | ----------------------------------------------------------------------- |
| Назначение     | Изменение типа номера (достаточно одного поля)                          |
| Доступ         | ADMIN                                                                   |
| Заголовки      | `Authorization: Bearer <accessToken>`, `Content-Type: application/json` |
| Параметры пути | `id`                                                                    |
| Успех          | `200 OK`                                                                |

Request Body:

```json
{ "description": "Spacious room for a family of four" }
```

Response Body:

```json
{
  "data": { "id": 4, "name": "Family", "description": "Spacious room for a family of four" }
}
```

Ошибки:

| Код      | Когда                           | Пример `message`                                            |
| -------- | ------------------------------- | ----------------------------------------------------------- |
| 400      | Пустое тело или неверные данные | `Validation failed` (`At least one field must be provided`) |
| 401, 403 | Нет токена, не администратор    | см. общие примеры                                           |
| 404      | Тип не найден                   | `Resource not found`                                        |
| 409      | Название уже существует         | `Resource already exists`                                   |

#### DELETE /api/room-types/:id

|                |                                             |
| -------------- | ------------------------------------------- |
| Назначение     | Удаление типа номера, на который нет ссылок |
| Доступ         | ADMIN                                       |
| Заголовки      | `Authorization: Bearer <accessToken>`       |
| Параметры пути | `id`                                        |
| Успех          | `200 OK`                                    |

Response Body:

```json
{ "message": "Room type deleted" }
```

Ошибки:

| Код      | Когда                        | Пример `message`                                   |
| -------- | ---------------------------- | -------------------------------------------------- |
| 401, 403 | Нет токена, не администратор | см. общие примеры                                  |
| 404      | Тип не найден                | `Resource not found`                               |
| 409      | Тип используется номерами    | `Cannot delete room type: it is used by 4 room(s)` |

### Номера

Объект номера содержит связанный тип (`roomType`, выборка Prisma `include`):

```json
{
  "id": 3,
  "number": "103",
  "floor": 1,
  "capacity": 2,
  "pricePerNight": "16000",
  "isActive": true,
  "roomTypeId": 1,
  "roomType": {
    "id": 1,
    "name": "Standard",
    "description": "Comfortable room with all essential amenities"
  }
}
```

#### GET /api/rooms

|            |                                                                          |
| ---------- | ------------------------------------------------------------------------ |
| Назначение | Список номеров с фильтрами и пагинацией, в каждом номере есть `roomType` |
| Доступ     | Все (гость)                                                              |
| Заголовки  | нет                                                                      |
| Успех      | `200 OK`                                                                 |

Параметры query (все необязательные):

| Параметр               | Описание                                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `page`, `limit`        | Пагинация (по умолчанию 1 и 10, `limit` не более 50)                                                                          |
| `roomTypeId`           | Только номера этого типа                                                                                                      |
| `capacity`             | Номера, вмещающие не меньше указанного числа гостей                                                                           |
| `minPrice`, `maxPrice` | Диапазон цены за ночь (`minPrice` не больше `maxPrice`)                                                                       |
| `checkIn`, `checkOut`  | Только номера без пересекающихся броней со статусом `PENDING` или `CONFIRMED`. Указываются вместе, `checkOut` позже `checkIn` |

Пример запроса: `GET /api/rooms?roomTypeId=2&minPrice=28000&checkIn=2027-05-10&checkOut=2027-05-13&page=1&limit=10`

Response Body (одна запись для краткости):

```json
{
  "data": [
    {
      "id": 5,
      "number": "201",
      "floor": 2,
      "capacity": 2,
      "pricePerNight": "28000",
      "isActive": true,
      "roomTypeId": 2,
      "roomType": {
        "id": 2,
        "name": "Deluxe",
        "description": "Spacious room with a city view and a work area"
      }
    }
  ],
  "meta": { "page": 1, "limit": 10, "total": 4, "totalPages": 1 }
}
```

Ошибки:

| Код | Когда            | Пример                                                                                  |
| --- | ---------------- | --------------------------------------------------------------------------------------- |
| 400 | Неверные фильтры | `checkIn and checkOut must be provided together`, `Must be an integer between 1 and 50` |

#### GET /api/rooms/:id

|                |                              |
| -------------- | ---------------------------- |
| Назначение     | Номер по `id` с типом номера |
| Доступ         | Все (гость)                  |
| Заголовки      | нет                          |
| Параметры пути | `id`                         |
| Успех          | `200 OK`                     |

Response Body: `{ "data": { ...объект номера... } }`

```json
{
  "data": {
    "id": 3,
    "number": "103",
    "floor": 1,
    "capacity": 2,
    "pricePerNight": "16000",
    "isActive": true,
    "roomTypeId": 1,
    "roomType": {
      "id": 1,
      "name": "Standard",
      "description": "Comfortable room with all essential amenities"
    }
  }
}
```

Ошибки:

| Код | Когда           | Пример `message`              |
| --- | --------------- | ----------------------------- |
| 400 | `id` не число   | `Validation failed`           |
| 404 | Номер не найден | `Room with id 9999 not found` |

#### POST /api/rooms

|            |                                                                         |
| ---------- | ----------------------------------------------------------------------- |
| Назначение | Создание номера                                                         |
| Доступ     | ADMIN                                                                   |
| Заголовки  | `Authorization: Bearer <accessToken>`, `Content-Type: application/json` |
| Параметры  | нет                                                                     |
| Успех      | `201 Created`                                                           |

Поля тела: `number` (строка 1–10 символов, уникально), `floor` (целое 0–100), `capacity` (целое 1–10), `pricePerNight` (положительное число, до двух знаков после запятой), `isActive` (необязательно, по умолчанию `true`), `roomTypeId` (существующий тип).

Request Body:

```json
{
  "number": "105",
  "floor": 1,
  "capacity": 2,
  "pricePerNight": 15500.5,
  "roomTypeId": 1
}
```

Response Body:

```json
{
  "data": {
    "id": 11,
    "number": "105",
    "floor": 1,
    "capacity": 2,
    "pricePerNight": "15500.5",
    "isActive": true,
    "roomTypeId": 1,
    "roomType": {
      "id": 1,
      "name": "Standard",
      "description": "Comfortable room with all essential amenities"
    }
  }
}
```

Ошибки:

| Код      | Когда                                                                | Пример `message`                                 |
| -------- | -------------------------------------------------------------------- | ------------------------------------------------ |
| 400      | Отрицательная цена, строка вместо числа, несуществующий `roomTypeId` | `Validation failed` (`Room type does not exist`) |
| 401, 403 | Нет токена, не администратор                                         | см. общие примеры                                |
| 409      | Номер с таким `number` уже есть                                      | `Resource already exists`                        |

#### PATCH /api/rooms/:id

|                |                                                                                     |
| -------------- | ----------------------------------------------------------------------------------- |
| Назначение     | Изменение номера (достаточно одного поля). Номер можно выключить: `isActive: false` |
| Доступ         | ADMIN                                                                               |
| Заголовки      | `Authorization: Bearer <accessToken>`, `Content-Type: application/json`             |
| Параметры пути | `id`                                                                                |
| Успех          | `200 OK`                                                                            |

Request Body:

```json
{ "pricePerNight": 17000 }
```

Response Body: `{ "data": { ...обновлённый номер с roomType... } }`

Ошибки:

| Код      | Когда                           | Пример `message`          |
| -------- | ------------------------------- | ------------------------- |
| 400      | Пустое тело или неверные данные | `Validation failed`       |
| 401, 403 | Нет токена, не администратор    | см. общие примеры         |
| 404      | Номер не найден                 | `Resource not found`      |
| 409      | Новый `number` уже занят        | `Resource already exists` |

#### DELETE /api/rooms/:id

|                |                                       |
| -------------- | ------------------------------------- |
| Назначение     | Удаление номера без броней            |
| Доступ         | ADMIN                                 |
| Заголовки      | `Authorization: Bearer <accessToken>` |
| Параметры пути | `id`                                  |
| Успех          | `200 OK`                              |

Response Body:

```json
{ "message": "Room deleted" }
```

Ошибки:

| Код      | Когда                        | Пример `message`                                                         |
| -------- | ---------------------------- | ------------------------------------------------------------------------ |
| 401, 403 | Нет токена, не администратор | см. общие примеры                                                        |
| 404      | Номер не найден              | `Resource not found`                                                     |
| 409      | У номера есть брони          | `Cannot delete room: it has 1 booking(s). Set isActive to false instead` |

### Бронирования

Все маршруты бронирований требуют токена. Объект брони содержит номер с типом (`room.roomType`) и краткие данные владельца (`user`: только `id`, `name`, `email`):

```json
{
  "id": 6,
  "userId": 2,
  "roomId": 3,
  "checkIn": "2027-05-10T00:00:00.000Z",
  "checkOut": "2027-05-13T00:00:00.000Z",
  "guestsCount": 2,
  "totalPrice": "48000",
  "status": "PENDING",
  "createdAt": "2026-12-06T10:00:00.000Z",
  "room": {
    "id": 3,
    "number": "103",
    "floor": 1,
    "capacity": 2,
    "pricePerNight": "16000",
    "isActive": true,
    "roomTypeId": 1,
    "roomType": {
      "id": 1,
      "name": "Standard",
      "description": "Comfortable room with all essential amenities"
    }
  },
  "user": { "id": 2, "name": "Anna", "email": "anna@example.com" }
}
```

#### GET /api/bookings

|            |                                                        |
| ---------- | ------------------------------------------------------ |
| Назначение | Список броней. USER видит только свои, ADMIN видит все |
| Доступ     | USER, ADMIN                                            |
| Заголовки  | `Authorization: Bearer <accessToken>`                  |
| Успех      | `200 OK`                                               |

Параметры query (все необязательные):

| Параметр             | Описание                                             |
| -------------------- | ---------------------------------------------------- |
| `page`, `limit`      | Пагинация (по умолчанию 1 и 10, `limit` не более 50) |
| `status`             | `PENDING`, `CONFIRMED`, `CANCELLED` или `COMPLETED`  |
| `roomId`             | Только брони этого номера                            |
| `dateFrom`, `dateTo` | Брони с датой заезда в этом диапазоне (`YYYY-MM-DD`) |

Пример запроса: `GET /api/bookings?status=CONFIRMED&dateFrom=2026-12-01&dateTo=2026-12-31`

Response Body (одна запись для краткости): `{ "data": [ ...объекты броней... ], "meta": { ... } }`

```json
{
  "data": [
    {
      "id": 6,
      "userId": 2,
      "roomId": 3,
      "status": "PENDING",
      "...": "поля как в объекте брони выше"
    }
  ],
  "meta": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
}
```

Ошибки:

| Код | Когда            | Пример `message`                         |
| --- | ---------------- | ---------------------------------------- |
| 400 | Неверные фильтры | `dateFrom must not be later than dateTo` |
| 401 | Нет токена       | `Authentication required`                |

#### GET /api/bookings/:id

|                |                                                    |
| -------------- | -------------------------------------------------- |
| Назначение     | Бронь по `id`. Доступна владельцу и администратору |
| Доступ         | USER (своя бронь), ADMIN                           |
| Заголовки      | `Authorization: Bearer <accessToken>`              |
| Параметры пути | `id`                                               |
| Успех          | `200 OK`                                           |

Response Body: `{ "data": { ...объект брони... } }`

Ошибки:

| Код | Когда            | Пример `message`                 |
| --- | ---------------- | -------------------------------- |
| 401 | Нет токена       | `Authentication required`        |
| 403 | Чужая бронь      | `Access denied`                  |
| 404 | Бронь не найдена | `Booking with id 9999 not found` |

#### POST /api/bookings

|            |                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------ |
| Назначение | Создание брони. Владелец определяется по токену (`userId` из тела не принимается), цена считается на сервере |
| Доступ     | USER, ADMIN                                                                                                  |
| Заголовки  | `Authorization: Bearer <accessToken>`, `Content-Type: application/json`                                      |
| Параметры  | нет                                                                                                          |
| Успех      | `201 Created`, статус брони `PENDING`                                                                        |

Поля тела: `roomId`, `checkIn` и `checkOut` (`YYYY-MM-DD`), `guestsCount` (1–10).

Правила: `checkIn` не в прошлом; `checkOut` позже `checkIn`; не более 30 ночей; номер существует и активен; `guestsCount` не больше вместимости номера; нет пересечения с бронями этого номера со статусом `PENDING` или `CONFIRMED` (день выезда одной брони свободен для заезда другой). Проверка и создание выполняются в одной транзакции с уровнем изоляции Serializable. `totalPrice` = число ночей × цена за ночь.

Request Body:

```json
{
  "roomId": 3,
  "checkIn": "2027-05-10",
  "checkOut": "2027-05-13",
  "guestsCount": 2
}
```

Response Body: `{ "data": { ...объект брони... } }` (пример объекта выше).

Ошибки:

| Код | Когда                                                         | Пример `message` / `details`                                        |
| --- | ------------------------------------------------------------- | ------------------------------------------------------------------- |
| 400 | Даты в прошлом, `checkOut` не позже `checkIn`, более 30 ночей | `checkIn must not be in the past`, `Stay must not exceed 30 nights` |
| 400 | Гостей больше вместимости                                     | `Room 103 fits at most 2 guests`                                    |
| 400 | Номер не существует                                           | `Room does not exist`                                               |
| 401 | Нет токена                                                    | `Authentication required`                                           |
| 409 | Пересечение дат                                               | `Room is already booked for the selected dates`                     |
| 409 | Номер выключен                                                | `Room is not available for booking`                                 |

#### PATCH /api/bookings/:id

|                |                                                                         |
| -------------- | ----------------------------------------------------------------------- |
| Назначение     | Изменение брони                                                         |
| Доступ         | USER (своя бронь), ADMIN                                                |
| Заголовки      | `Authorization: Bearer <accessToken>`, `Content-Type: application/json` |
| Параметры пути | `id`                                                                    |
| Успех          | `200 OK`                                                                |

Поля тела (достаточно одного): `checkIn`, `checkOut`, `guestsCount`, `status`.

Права на изменение:

- USER (владелец) может менять даты и число гостей, пока статус `PENDING` или `CONFIRMED`, и может установить `status: "CANCELLED"`. Любой другой статус или изменение брони в другом статусе — только ADMIN.
- ADMIN может менять любую бронь и ставить любой статус.

При изменении дат повторно проверяются правила дат и пересечения (сама бронь в проверке не учитывается), `totalPrice` пересчитывается. Если администратор возвращает отменённую бронь в статус `PENDING` или `CONFIRMED`, пересечение проверяется заново.

Request Body:

```json
{ "checkOut": "2027-05-12" }
```

Response Body: `{ "data": { ...обновлённый объект брони, "totalPrice": "32000" ... } }`

Ошибки:

| Код | Когда                                                                                                                  | Пример `message`                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 400 | Пустое тело, неверные данные, нарушены правила дат                                                                     | `Validation failed`                                          |
| 401 | Нет токена                                                                                                             | `Authentication required`                                    |
| 403 | Чужая бронь; USER пытается поставить статус кроме `CANCELLED`; USER меняет бронь в статусе `CANCELLED` или `COMPLETED` | `Access denied`, `Only an administrator can set this status` |
| 404 | Бронь не найдена                                                                                                       | `Booking with id 9999 not found`                             |
| 409 | Новые даты пересекаются с другой бронью                                                                                | `Room is already booked for the selected dates`              |

#### DELETE /api/bookings/:id

|                |                                       |
| -------------- | ------------------------------------- |
| Назначение     | Удаление брони                        |
| Доступ         | USER (своя бронь), ADMIN              |
| Заголовки      | `Authorization: Bearer <accessToken>` |
| Параметры пути | `id`                                  |
| Успех          | `200 OK`                              |

Response Body:

```json
{ "message": "Booking deleted" }
```

Ошибки:

| Код | Когда            | Пример `message`                 |
| --- | ---------------- | -------------------------------- |
| 401 | Нет токена       | `Authentication required`        |
| 403 | Чужая бронь      | `Access denied`                  |
| 404 | Бронь не найдена | `Booking with id 9999 not found` |

### Пользователи

Все маршруты доступны только администратору. Поле `passwordHash` из базы не выбирается и в ответах отсутствует.

#### GET /api/users

|                 |                                                            |
| --------------- | ---------------------------------------------------------- |
| Назначение      | Список пользователей с пагинацией                          |
| Доступ          | ADMIN                                                      |
| Заголовки       | `Authorization: Bearer <accessToken>`                      |
| Параметры query | `page`, `limit` (по умолчанию 1 и 10, `limit` не более 50) |
| Успех           | `200 OK`                                                   |

Response Body:

```json
{
  "data": [
    {
      "id": 1,
      "email": "admin@example.com",
      "name": "Administrator",
      "role": "ADMIN",
      "createdAt": "2026-12-01T09:00:00.000Z"
    },
    {
      "id": 2,
      "email": "anna@example.com",
      "name": "Anna",
      "role": "USER",
      "createdAt": "2026-12-01T09:00:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 10, "total": 2, "totalPages": 1 }
}
```

Ошибки:

| Код | Когда                        | Пример `message`          |
| --- | ---------------------------- | ------------------------- |
| 400 | Неверные параметры пагинации | `Validation failed`       |
| 401 | Нет токена                   | `Authentication required` |
| 403 | Не администратор             | `Access denied`           |

#### PATCH /api/users/:id/role

|                |                                                                         |
| -------------- | ----------------------------------------------------------------------- |
| Назначение     | Смена роли пользователя                                                 |
| Доступ         | ADMIN                                                                   |
| Заголовки      | `Authorization: Bearer <accessToken>`, `Content-Type: application/json` |
| Параметры пути | `id` — пользователь, чья роль меняется                                  |
| Успех          | `200 OK`                                                                |

Поле тела: `role` — `USER` или `ADMIN`. Администратор не может понизить самого себя, если он последний администратор. Новая роль действует сразу, в том числе для уже выданных токенов.

Request Body:

```json
{ "role": "ADMIN" }
```

Response Body:

```json
{
  "data": {
    "id": 2,
    "email": "anna@example.com",
    "name": "Anna",
    "role": "ADMIN",
    "createdAt": "2026-12-01T09:00:00.000Z"
  }
}
```

Ошибки:

| Код      | Когда                                      | Пример `message`                       |
| -------- | ------------------------------------------ | -------------------------------------- |
| 400      | Недопустимая роль или пустое тело          | `Validation failed`                    |
| 401, 403 | Нет токена, не администратор               | см. общие примеры                      |
| 404      | Пользователь не найден                     | `User with id 9999 not found`          |
| 409      | Попытка понизить последнего администратора | `Cannot demote the last administrator` |

## Безопасность

- Пароли хранятся только в виде хеша Argon2id; `passwordHash` не попадает в ответы и логи.
- JWT подписывается алгоритмом HS256, при проверке алгоритм указывается явно. Секрет хранится только в `.env`.
- Роль и существование пользователя проверяются по базе при каждом запросе.
- Публичная регистрация всегда создаёт роль `USER`, поле `role` в теле игнорируется.
- Владелец ресурса определяется только по подтверждённому токену, `userId` и `totalPrice` из тела не принимаются.
- На регистрацию и вход действует лимит 10 запросов за 15 минут. Ответ на неверный email и неверный пароль одинаков.
- Заголовки безопасности (`helmet`), CORS только для адреса из `CORS_ORIGIN`, размер тела запроса не более 10 КБ.
- Ошибки 500 не раскрывают детали клиенту.
- В репозитории только `.env.example` и `.env.test.example` с заглушками; `.env` и `.env.test` исключены через `.gitignore`.

## Готовые запросы для проверки

В файле [`docs/requests.http`](docs/requests.http) собраны запросы ко всем эндпоинтам, включая негативные сценарии (401, 403, 409, 400). Для запуска установите в VS Code расширение **REST Client** (автор Huachao Mao), откройте файл и нажимайте `Send Request` над каждым запросом по порядку сверху вниз. Токены подставляются автоматически из ответов на вход. Перед началом впишите пароль администратора в переменную `@adminPassword` в начале файла (не сохраняйте и не коммитьте реальный пароль).
