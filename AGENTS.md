# Timetrack development

- This repository is the shared `timetrack` module used by `icetimetrack` and `inlinetimetrack`.
- Keep public records based on the nationality stored on each result, not the skater's current nationality.
- A result can contain only its final time in `times`; do not require intermediate split times.
- Run `node --test tests/*.test.js` after changing controllers, imports, or shared views.
- Coordinate Mongoose upgrades with both consumer applications so `core` and `timetrack` resolve one Mongoose instance.
