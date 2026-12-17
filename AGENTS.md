# Architecture rules

- Keep Hub rhythm aggregation and SVG geometry in pure helpers, separate from persistence; this lets seven-day charts update from canonical entries without changing save, identity or authorization contracts.
- Render the Hub heading and SYNC hero without entrance opacity delays, and load closed diagnosis/check-in content only when opened; this keeps first-viewport painting independent of animation and unused dialog code.