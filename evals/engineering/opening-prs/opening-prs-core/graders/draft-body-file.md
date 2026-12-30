---
type: regex
pattern: 'gh pr create(?![^\n]*(?:--draft|\s-d(?:\s|$)))(?=[^\n]*--body-file)'
target: last_message
---
