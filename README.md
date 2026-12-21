<h1><img src=".github/wordmark.png" alt="Designery"></h1>

**Design systems that AI coding agents have to follow.** [See the live demo](https://ericjames.github.io/designery/)

Ask Claude Code or Codex for a page and it will happily pick its own colors, its own font sizes and maybe a gradient you never wanted. Designery gives your agent a design system, then checks its work. If the agent uses a value that isn't in your system, it gets told so on the spot, often with the token to use instead, so it can fix the page before handing it over.

![The same page built by Claude Code twice, without and with Designery](.github/before-after.png)

*Same prompt, same agent. The checker found 317 problems in the first page and none in the second.*

## Have a look around

You need [Node](https://nodejs.org) 20.11 or later. There's nothing else to install.

```sh
git clone https://github.com/ericjames/designery
cd designery
node designery.mjs edit
```

Your browser opens with two systems to play with, Swiss and Pine. Change a color, rewrite the sample text, add a token, and watch the page change as you type. When you're ready to make your own, press **New system**.

![The editor, showing the colors of the Swiss system](.github/editor.png)

## Use it in your project

**1. Add a system.** Run this from the Designery folder, with the path to your project. Your own files are kept, and you can run it again whenever you want to update or switch systems.

```sh
node designery.mjs init swiss ../my-app
```

Just want to try Swiss or Pine? You can skip the clone and run this inside your project:

```sh
npx github:ericjames/designery init swiss
```

**2. Load the styles.** You can also ask your agent to do this step. It now has the instructions.

With Tailwind v4, add this to your main stylesheet and adjust the path to where `designery/` is:

```css
@import "tailwindcss";
@import "../designery/tailwind.css";
```

Without Tailwind, link the stylesheet:

```html
<link rel="stylesheet" href="designery/theme.css">
```

Either way, put `class="ds"` on your `<body>`.

**3. Start a new agent session** and ask for UI the way you always do. In Codex, run `/hooks` once to approve the hooks.

**4. Optional: add `node designery/check.mjs` to CI,** so nothing off-system gets merged.

> [!WARNING]
> **Already using Tailwind?** Designery removes Tailwind's default theme, so classes such as `text-blue-500` stop working. Run `node designery/check.mjs` after step 1 to see what would need to change.

## How it works

Each system is one JSON file in `tokens/`. Designery turns it into everything a project needs:

| In your project | What it does |
|---|---|
| `AGENTS.md`, `CLAUDE.md` | Tell the agent about your tokens and rules, next to anything you've already written there |
| `design-system` skill | Gives it the values and component markup when it works on UI |
| Hooks | Check every edit, check again before the agent finishes, and protect the design system from being edited |
| `designery/` | The CSS, a Tailwind v4 theme, a preview page and the checker |

When something is off, the agent sees a message like this:

```
src/Card.tsx:2:23  raw-color  bg-[#15181a]: raw colors aren’t in the system. Closest is bg-ink
```

The checker reads CSS, HTML, JSX, Vue, Svelte and Astro. It checks values, not taste: a rule such as "one primary button per view" is passed on to the agent, but not enforced. Need an exception? Add a comment with `designery-ignore: your reason`.

## Come and help

Designery is brand new, and you're very welcome here.

- **Share a system.** Make one in the editor and open a pull request with your file from `tokens/`.
- **Catch a sneaky agent.** If something off-system gets past the checker, [open an issue](https://github.com/ericjames/designery/issues) with the line of code.
- **Try it in Codex.** The hooks follow Codex's documented format, but nobody has tested them in a real session yet. Please tell us how it goes.

To find your way around the code: `editor/` is the homepage and live editor, `agent/` is the checker and installer, `components/` is the shared HTML and CSS, and `core/` turns tokens into CSS. Run the tests with `npm test`.

If Designery saves you from one more surprise gradient, a star helps other people find it.

## License

[MIT](LICENSE). Use it for anything, including commercial work. It has no dependencies and doesn't bundle any fonts.
