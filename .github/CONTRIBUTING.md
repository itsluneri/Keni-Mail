# Contributing

Thanks for having a look! Small fixes are always welcome. For anything bigger, please [open an issue](https://github.com/itsluneri/Keni-Mail/issues/new/choose) first, so you don’t build something that won’t fit.

## Getting started

You need Node 22.18 or newer and pnpm.

```bash
pnpm install
pnpm demo
```

`pnpm demo` starts the app with made-up mail on local servers, so you don’t need an account. `pnpm design` opens only the page in a browser. The rest is in the [guide](../docs/guide.md#run-it).

## Before you send a pull request

```bash
pnpm typecheck
pnpm test
pnpm lint
```

- Keep it to one thing, and say what changes for the people who use the app.
- If you can see the change, add a picture of before and after.
- Only use made-up mail in tests and pictures. Never add real addresses, passwords or keys.

## License

What you send in is licensed like the rest: under the [GPL-3.0](../LICENSE) with the [additional term](../ADDITIONAL-TERMS.md). Please only send what you’re allowed to share.
