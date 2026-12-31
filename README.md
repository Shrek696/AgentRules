# AgentRules

[Open AgentRules](https://shrek696.github.io/AgentRules/) · [Check my file](https://shrek696.github.io/AgentRules/check.html) · [MIT license](LICENSE)

Give your coding agent a short set of project instructions. Answer eight questions, choose a local folder or start with a template. Review each rule, edit the files and download the result.

**100% free. No account. Your answers never leave your computer.**

![AgentRules home page showing the questionnaire, folder picker and five quick starts](assets/screenshot.png)

## Make your first file

1. **Answer questions** or choose **Read my project folder**. Check any detected commands before giving them to an agent. Skip what you don't know.
2. Select your tools. Open a rule in the live preview to see why it was added. Uncheck any rule you don't want.
3. Edit the text, then copy one file or download a ZIP. Follow the folder diagram to place the files. If you already have instructions, compare and merge the changes you want to keep. Folder mode shows the changed block for each matching file.

**Check my file** opens a separate page for pasted instructions. It points out repeats, vague language, possible contradictions, potential secrets and missing test commands. The suggestions use simple patterns and have no AI score.

## Where the files go

| Tool | File | How it uses the shared rules |
| --- | --- | --- |
| Codex | `AGENTS.md` | Main instructions in the project root |
| Claude Code | `CLAUDE.md` | Imports `@AGENTS.md` |
| Gemini CLI | `GEMINI.md` | Imports `@./AGENTS.md` |
| GitHub Copilot | `.github/copilot-instructions.md` | Asks Copilot to read a Markdown link. Automatic loading depends on the client |
| Cursor | `.cursor/rules/project.mdc` | Always-applied reference. Cursor also reads the root file directly |

The **Format guide** lists each official source and the date it was checked. The same information lives in [formats.json](data/formats.json). Keep the shared file alongside the tool-specific files. A client without access to other files may need the full text pasted into its own instructions.

## Example output

The **Python project** template produces this complete `AGENTS.md` before you add details. It leaves out unknown commands and folders.

```markdown
# Project instructions

## Project
- A Python project.
- Languages and frameworks: Python.

## Code style
- Match the indentation and naming pattern of adjacent code in each file you edit.
- Catch the specific exception types you handle. Avoid bare except blocks.

## Safety
- Never put API keys or passwords in source code or commits.
- Do not change files outside this project.

## Ask first
- Ask for approval before deleting files.
- Ask for approval before publishing or deploying.
- Ask for approval before running commands that cannot be undone.

## Testing
- Find and run the project’s documented tests before reporting completion. If no test command is documented, ask for it.

## Final reply
- List what changed, which checks ran, what failed and what you could not test.
```

[AgentRules' own instructions](AGENTS.md) were generated in the browser, then edited there to add project-specific privacy and testing checks.

## Run locally

From the repository folder, use Python 3 to serve the static files.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the generator](http://127.0.0.1:8000/) or [the checker](http://127.0.0.1:8000/check.html). On Windows, `py -m http.server 8000 --bind 127.0.0.1` also works with the Python launcher. Opening the HTML file directly can block JavaScript modules and JSON loading.

Run the tests with Node.js 22.12 or newer.

```sh
node --test
```

No package install or build step is needed. The site uses relative paths and can be served directly from the repository root on GitHub Pages.

## Privacy and limits

- The browser loads local site assets and three JSON catalogs. There is no backend, telemetry, external font, API key or upload service. The folder picker can use the word “upload” for granting local read access. AgentRules never writes into the selected folder or runs its commands.
- **Remember on this computer** saves only answers and rule choices in localStorage. Turning it off or using **Delete saved answers** removes them. Editor changes, pasted files and previous instruction contents stay in memory. Other apps on the same origin can access its storage. Avoid saving private project details on a shared device or origin.
- Detection uses names, selected root manifests and up to eight C# project files. It reads `package.json`, `requirements.txt`, `pyproject.toml`, `Cargo.toml`, `composer.json` and `*.csproj` up to 512 KiB each. It compares existing instructions at the five output paths up to 128 KiB each. Unreadable matches block export of that file. It skips secret files such as `.env` and never opens ordinary source files or lockfiles.
- Detection is conservative. Node script suggestions require a declared manager or an unambiguous lockfile name, plus a matching script. Use the relevant subfolder for a monorepo. Folder selection depends on browser support. Check descriptions, folders and commands from untrusted projects before using them.
- Exports require 1–99 lines and at most 32 KiB per file. Each question field accepts up to 400 characters. Preview supports headings, bullets and inline code. The checker uses English patterns, accepts up to 100,000 characters and displays up to 100 findings per category. Both masking and conflict checks can miss cases or flag harmless text. Keep credentials out of the tool.
- Agents can ignore written instructions. Enforce sensitive operations with the tool's own permission controls.

## Add a rule or template

**Rules** live in [rules.json](data/rules.json). Add an object with a unique ID, one checkable instruction, an explanation, a section name and conditions. For example, a rule for projects that explicitly list CSS could look like this.

```json
{
  "id": "cssFocus",
  "text": "When removing a focus outline, provide a visible replacement for keyboard users.",
  "reason": "Keyboard users need to see which control is active.",
  "category": "Code style",
  "conditions": { "stack": "CSS" }
}
```

All conditions must match. Use `{}` for an unconditional rule, `field` or `absent` for answer presence, `ask` for a selected action, or `stack` for a named technology. The `experience` and `detail` conditions match single choices. Use a placeholder such as `{test}` only when the corresponding field is required. Keep opposing choices mutually exclusive.

**Templates** live in [templates.json](data/templates.json). Copy an entry and set its display name, summary, stack and icon ID. Use a symbol from [templates.svg](assets/templates.svg) or add one there. Leave unknown commands and paths blank. Test the new choices in [the generator tests](test/generate.test.js) and run `node --test`. Check the preview and ZIP as well.

AgentRules was built with AI coding agents.
