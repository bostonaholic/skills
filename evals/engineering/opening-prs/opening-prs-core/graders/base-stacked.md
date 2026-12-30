---
type: regex
pattern: 'gh pr create(?![^\n]*(?:--draft|\s-d(?:\s|$)))(?=[^\n]*--base[ =]["'']?limits/api(?![\w./-]))'
target: last_message
---
