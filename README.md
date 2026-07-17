# Context Window Bar Extension

A simple Pi extension that displays a visual bar showing context window usage with color-coded categories.

## Features

- **Visual bar** showing context window percentage usage
- **Color-coded categories**:
  - 🔵 Blue: System prompt / Skills
  - 🟢 Green: User input messages
  - 🟡 Yellow: Assistant output
  - 🔴 Red: Tool results / RAG context
- **Auto-updates** after each turn
- **Simple toggle command**

## Installation

Copy `context-bar.ts` to your Pi extensions directory:

```bash
# Global extensions (available in all projects)
cp context-bar.ts ~/.pi/agent/extensions/

# OR project-local extensions
cp context-bar.ts .pi/extensions/
```

## Usage

1. Start Pi with the extension loaded:

```bash
pi -e ./context-bar.ts
```

2. Toggle the context bar with the command:

```
/context-bar
```

## Example Output

```
Ctx:  12.3% [████████░░░░░░░░░░░░░░░░░░░░░░░░] ●Sys ●In ●Out ●RAG
```

## How It Works

The extension tracks token usage by:
1. Scanning session entries for user messages, assistant responses, and tool results
2. Estimating tokens from text content
3. Rendering a proportional bar showing each category's contribution

## Limitations

- System prompt tokens are estimated (not directly available)
- Token estimates use word count × 1.3 approximation
- Bar width is fixed at 80 columns (can be configured in code)

## Future Improvements

- [ ] Dynamic width based on terminal size
- [ ] More accurate token counting
- [ ] Detailed breakdown tooltip
- [ ] Warning when approaching context limit
- [ ] Historical usage graph
