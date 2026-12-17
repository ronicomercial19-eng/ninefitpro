# Architecture rules

- Keep Hub rhythm aggregation and SVG geometry in pure helpers, separate from persistence; this lets seven-day charts update from canonical entries without changing save, identity or authorization contracts.
- Render the Hub heading and SYNC hero without entrance opacity delays; lazy-load closed diagnosis/check-in, weekly sharing, and opt-in collapsed support content only when needed, retaining support content after first opening so first paint avoids unused code without resetting local state.