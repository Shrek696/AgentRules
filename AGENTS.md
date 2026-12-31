# Project instructions

## Project
- AgentRules generates and checks coding-agent instructions locally. Keep user input in the browser. Use relative URLs so GitHub Pages works under a subpath.
- Languages and frameworks: HTML, CSS, JavaScript (ES modules, no dependencies or build step).

## Folders
- js/ for browser logic, data/ for rules, formats and templates, assets/ for graphics, test/ for Node tests

## Commands
- Start: `python -m http.server 8000 --bind 127.0.0.1`

## Code style
- Match the indentation and naming pattern of adjacent code in each file you edit.
- Use a native button for actions and an anchor with an href for navigation.

## Safety
- Render user input with textContent. Do not parse it as HTML or send it over the network.
- Never put API keys or passwords in source code or commits.
- Do not change files outside this project.

## Ask first
- Ask for approval before installing packages.
- Ask for approval before deleting files.
- Ask for approval before publishing or deploying.
- Ask for approval before running commands that cannot be undone.

## Testing
- When changing a template, check the generated file for empty sections, guessed commands and the 99-line limit.
- Run `node --test` before reporting the task complete.

## Final reply
- List what changed, which checks ran, what failed and what you could not test.
