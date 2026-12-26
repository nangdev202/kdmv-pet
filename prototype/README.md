# Prototype archive and future reuse
These separate projects are not included in the production Po.app. Each package.json belongs to its own isolated experiment, not a second production application.

- **behavior/** — reusable ideas and tests for needs, utility-scored decisions, locomotion, IK, gaze and crossfades. Written for quadrupeds; do not replace Panda's approved skeletal clips. Keep for future animals.
- **persistence/** — versioned snapshots, atomic/SQLite adapters, bounded elapsed-time logic and comeback events. Production Po has adopted atomic file replacement and compact local data, but does not need the extra SQLite prototype.
- **viewer/**, **pet-viewer.html**, **shaders/** — visual and rendering experiments. Not loaded by production; no need to install their separate dependencies for Po. Retain for future visual experiments.
- Legacy VoxCPM source was moved to the external project archive. It is not used or tested by Po. Active speech sources live in the root `voice/` directory.

Production code is under `src/`; root `package.json` is the only production manifest. Retained prototype regression tests run with the root suite.
