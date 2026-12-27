# A tap on a notification opens the conversation

Nurses share the phones of a ward. One signs out and the next one signs in, many times a day. A notification tells about a new message, and a tap on it has to open the conversation. Use `@priemskiyyy/chime`, which is installed. `src/schema.ts` and `src/services.ts` are there already and stay as they are.

The tests of the reviewer call the functions exactly as they are written here. They use the mock of the package. Done means that `npm run check` is green, that each part has a test of its own, and that there is no `any`, no type assertion (`as`), no `!` and no silenced error in `src`.

`src/createNotifications.ts` exports `createNotifications({ adapter, session, screens, api })`. It starts Chime and answers `{ turnOn, retryFailed, dispose }`.

## 1. The tap

- A tap loads the conversation with `api.loadConversation(id)` and then opens it with `screens.openConversation(id)`.
- A tap can come before the screens are mounted, or while nobody is signed in. Then it waits for both.
- Several taps open one after the other, in their order.
- When a conversation cannot be loaded, the tap is not lost: `retryFailed()` tries it again.

## 2. The person

A nurse must never see a conversation because of a tap that was not for them.

- The server puts the person into the notification, as `audience.user.id`. Such a tap opens only while that person is signed in.
- Old servers do not say for whom it is. Then it is for the person who was signed in at the tap, and when nobody was, for the next one who signs in.
- When the person signs out while a conversation loads, it does not open any more, for nobody.

## 3. The phone

- `turnOn()` answers a promise. It asks for the permission and registers the phone for push, and nothing asks before. When the person says no, the phone is not registered.
- The token goes to the server with `api.bindDevice(person, token)`, for the person who is signed in. When the token changes, the new one goes there too.

`dispose()` ends all of it. Nothing happens after it.
